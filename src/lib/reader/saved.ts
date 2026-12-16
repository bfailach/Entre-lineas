import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { CoverStyle } from "@/components/book/palette";

/** Every reader has one default list, "Saved", created on first use. */
export async function defaultListId(userId: string): Promise<string> {
  const find = async () => (await db.execute<{ id: string }>(sql`SELECT id FROM saved_lists WHERE user_id = ${userId} AND is_default LIMIT 1`))[0];
  const existing = await find();
  if (existing) return existing.id;
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO saved_lists (user_id, name, is_default) VALUES (${userId}, 'Saved', true)
    ON CONFLICT (user_id) WHERE is_default DO NOTHING RETURNING id`);
  return row?.id ?? (await find())!.id; // another request created it first
}

export async function isSaved(userId: string, editionId: string): Promise<boolean> {
  const [r] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM saved_items si JOIN saved_lists sl ON sl.id = si.list_id
    WHERE sl.user_id = ${userId} AND si.edition_id = ${editionId}`);
  return r.n > 0;
}

/** Saves to the default list, or removes from every list when already saved. */
export async function toggleSaved(userId: string, editionId: string): Promise<boolean> {
  if (await isSaved(userId, editionId)) {
    await db.execute(sql`DELETE FROM saved_items si USING saved_lists sl WHERE sl.id = si.list_id AND sl.user_id = ${userId} AND si.edition_id = ${editionId}`);
    return false;
  }
  const listId = await defaultListId(userId);
  await db.execute(sql`INSERT INTO saved_items (list_id, edition_id) VALUES (${listId}, ${editionId}) ON CONFLICT DO NOTHING`);
  return true;
}

export type SavedList = { id: string; name: string; isDefault: boolean; isPublic: boolean; count: number; shareId: string };

export async function listsFor(userId: string): Promise<SavedList[]> {
  await defaultListId(userId);
  const rows = await db.execute<{ id: string; name: string; is_default: boolean; is_public: boolean; count: number }>(sql`
    SELECT sl.id, sl.name, sl.is_default, sl.is_public, count(si.edition_id)::int AS count
    FROM saved_lists sl LEFT JOIN saved_items si ON si.list_id = sl.id
    WHERE sl.user_id = ${userId} GROUP BY sl.id ORDER BY sl.is_default DESC, sl.created_at`);
  return rows.map((r) => ({ id: r.id, name: r.name, isDefault: r.is_default, isPublic: r.is_public, count: r.count, shareId: r.id }));
}

export async function createList(userId: string, name: string): Promise<string | null> {
  const [{ n }] = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM saved_lists WHERE user_id = ${userId}`);
  if (n >= 20) return null;
  const [row] = await db.execute<{ id: string }>(sql`INSERT INTO saved_lists (user_id, name) VALUES (${userId}, ${name}) RETURNING id`);
  return row.id;
}

export async function setListPublic(userId: string, listId: string, isPublic: boolean) {
  await db.execute(sql`UPDATE saved_lists SET is_public = ${isPublic} WHERE id = ${listId} AND user_id = ${userId}`);
}

export async function deleteList(userId: string, listId: string) {
  await db.execute(sql`DELETE FROM saved_lists WHERE id = ${listId} AND user_id = ${userId} AND NOT is_default`);
}

export async function moveItem(userId: string, editionId: string, fromListId: string, toListId: string) {
  await db.transaction(async (tx) => {
    const own = await tx.execute<{ id: string }>(sql`SELECT id FROM saved_lists WHERE user_id = ${userId} AND id IN (${fromListId}, ${toListId})`);
    if (own.length !== (fromListId === toListId ? 1 : 2)) return;
    await tx.execute(sql`DELETE FROM saved_items WHERE list_id = ${fromListId} AND edition_id = ${editionId}`);
    await tx.execute(sql`INSERT INTO saved_items (list_id, edition_id) VALUES (${toListId}, ${editionId}) ON CONFLICT DO NOTHING`);
  });
}

export async function removeItem(userId: string, listId: string, editionId: string) {
  await db.execute(sql`DELETE FROM saved_items si USING saved_lists sl WHERE sl.id = si.list_id AND sl.user_id = ${userId} AND si.list_id = ${listId} AND si.edition_id = ${editionId}`);
}

export type SavedBook = {
  editionId: string;
  slug: string;
  title: string;
  titleEs: string | null;
  author: string | null;
  coverStyle: CoverStyle;
  coverFrontUrl: string | null;
  minNewMinor: number | null;
  minUsedMinor: number | null;
  withNotes: boolean;
  addedAt: string;
};

/** Books in one list, with today's cheapest new and used prices. `ownerId` null means a public view. */
export async function listItems(listId: string, ownerId: string | null): Promise<{ name: string; ownerName: string; items: SavedBook[] } | null> {
  const [list] = await db.execute<{ name: string; owner_name: string }>(sql`
    SELECT sl.name, split_part(u.name, ' ', 1) AS owner_name FROM saved_lists sl JOIN users u ON u.id = sl.user_id
    WHERE sl.id = ${listId} AND (${ownerId}::text IS NULL AND sl.is_public OR sl.user_id = ${ownerId})`);
  if (!list) return null;
  const rows = await db.execute<{ edition_id: string; slug: string; title: string; title_es: string | null; cover_front_url: string | null; author: string | null; cover_style: CoverStyle; min_new: number | null; min_used: number | null; with_notes: boolean; added_at: string }>(sql`
    SELECT e.id AS edition_id, e.slug, e.title, e.title_es, e.cover_front_url, e.cover_style,
      (SELECT a.name FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = e.work_id AND wa.role = 'author' ORDER BY wa.position LIMIT 1) AS author,
      (SELECT min(price_minor)::float8 FROM listings WHERE edition_id = e.id AND status = 'active' AND stock > 0 AND condition = 'new') AS min_new,
      (SELECT min(price_minor)::float8 FROM listings WHERE edition_id = e.id AND status = 'active' AND stock > 0 AND condition <> 'new') AS min_used,
      EXISTS (SELECT 1 FROM listings l JOIN copies c ON c.listing_id = l.id JOIN margin_notes mn ON mn.copy_id = c.id
        WHERE l.edition_id = e.id AND l.status = 'active' AND mn.moderation_status = 'approved') AS with_notes,
      si.created_at::text AS added_at
    FROM saved_items si JOIN editions e ON e.id = si.edition_id
    WHERE si.list_id = ${listId} ORDER BY si.created_at DESC`);
  return {
    name: list.name,
    ownerName: list.owner_name,
    items: rows.map((r) => ({
      editionId: r.edition_id,
      slug: r.slug,
      title: r.title,
      titleEs: r.title_es,
      author: r.author,
      coverStyle: r.cover_style,
      coverFrontUrl: r.cover_front_url,
      minNewMinor: r.min_new === null ? null : Number(r.min_new),
      minUsedMinor: r.min_used === null ? null : Number(r.min_used),
      withNotes: r.with_notes,
      addedAt: r.added_at,
    })),
  };
}
