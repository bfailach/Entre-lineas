import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { currentOccasion, occasionStart } from "@/lib/admin/special-days";
import { specialDays, type SpecialDay } from "@/lib/admin/promotions";

export const MAX_PICKS = 24;

export type OccasionDay = SpecialDay & {
  next: string;
  /** First day the home page may show it. */
  from: string;
  picks: number;
  live: boolean;
};

/** Upcoming special days with how many books are picked for each, and which one the home page shows now. */
export async function listOccasions(): Promise<OccasionDay[]> {
  const [days, counts] = await Promise.all([
    specialDays(),
    db.execute<{ id: string; picks: number; for_sale: number }>(sql`
      SELECT op.special_day_id AS id, count(*)::int AS picks,
        (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM listings l JOIN sellers s ON s.id = l.seller_id
          WHERE l.edition_id = op.edition_id AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified')))::int AS for_sale
      FROM occasion_picks op GROUP BY 1`),
  ]);
  const byDay = new Map(counts.map((c) => [c.id, c]));
  const live = currentOccasion(days.filter((d) => (byDay.get(d.id)?.for_sale ?? 0) > 0), new Date());
  return days.flatMap((d) => (d.next ? [{ ...d, next: d.next, from: occasionStart(d.next), picks: byDay.get(d.id)?.picks ?? 0, live: d.id === live?.id }] : []));
}

export type Pick = { editionId: string; slug: string; title: string; titleEs: string | null; isbn13: string; forSale: boolean };

export async function getOccasionPicks(dayId: string): Promise<Pick[]> {
  const rows = await db.execute<{ id: string; slug: string; title: string; title_es: string | null; isbn13: string; for_sale: boolean }>(sql`
    SELECT e.id, e.slug, e.title, e.title_es, e.isbn13,
      EXISTS (SELECT 1 FROM listings l JOIN sellers s ON s.id = l.seller_id
        WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified') AS for_sale
    FROM occasion_picks op JOIN editions e ON e.id = op.edition_id
    WHERE op.special_day_id = ${dayId} ORDER BY op.position, e.title`);
  return rows.map((r) => ({ editionId: r.id, slug: r.slug, title: r.title, titleEs: r.title_es, isbn13: r.isbn13, forSale: r.for_sale }));
}

/** Titles offered as you type in the "add a book" box: the most rated ones not picked yet. */
export async function bookSuggestions(dayId: string): Promise<{ isbn13: string; title: string; titleEs: string | null }[]> {
  const rows = await db.execute<{ isbn13: string; title: string; title_es: string | null }>(sql`
    SELECT e.isbn13, e.title, e.title_es FROM editions e
    WHERE NOT EXISTS (SELECT 1 FROM occasion_picks op WHERE op.special_day_id = ${dayId} AND op.edition_id = e.id)
    ORDER BY e.rating_count DESC LIMIT 300`);
  return rows.map((r) => ({ isbn13: r.isbn13, title: r.title, titleEs: r.title_es }));
}

export const pickInput = z.object({
  day: z.uuid(),
  book: z.string().trim().min(1).max(200),
});
export const pickChange = z.object({ day: z.uuid(), edition: z.uuid(), change: z.enum(["up", "remove"]) });

export type AddPickResult = "added" | "notFound" | "already" | "full";

/** Adds a book, found by ISBN or by its exact title in either language, at the end of the day's list. */
export async function addPick(adminId: string, dayId: string, book: string): Promise<AddPickResult> {
  const isbn = book.replace(/[\s-]/g, "").match(/\d{13}/)?.[0] ?? "";
  return db.transaction(async (tx) => {
    const [day] = await tx.execute(sql`SELECT 1 FROM special_days WHERE id = ${dayId} FOR UPDATE`); // one change at a time
    const [e] = await tx.execute<{ id: string }>(sql`
      SELECT id FROM editions WHERE isbn13 = ${isbn} OR lower(title) = lower(${book}) OR lower(title_es) = lower(${book})
      ORDER BY (isbn13 = ${isbn}) DESC, rating_count DESC LIMIT 1`);
    if (!day || !e) return "notFound";
    const picks = await tx.execute<{ edition_id: string }>(sql`SELECT edition_id FROM occasion_picks WHERE special_day_id = ${dayId}`);
    if (picks.some((p) => p.edition_id === e.id)) return "already";
    if (picks.length >= MAX_PICKS) return "full";
    await tx.execute(sql`INSERT INTO occasion_picks (special_day_id, edition_id, position)
      SELECT ${dayId}, ${e.id}, COALESCE(max(position) + 1, 0) FROM occasion_picks WHERE special_day_id = ${dayId}`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'occasion.add', 'special_day', ${dayId}, ${JSON.stringify({ editionId: e.id })}::jsonb)`);
    return "added";
  });
}

export async function changePick(adminId: string, { day, edition, change }: z.infer<typeof pickChange>) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT 1 FROM special_days WHERE id = ${day} FOR UPDATE`);
    const rows = await tx.execute<{ edition_id: string }>(sql`
      SELECT op.edition_id FROM occasion_picks op JOIN editions e ON e.id = op.edition_id WHERE op.special_day_id = ${day} ORDER BY op.position, e.title`);
    const ids = rows.map((r) => r.edition_id);
    const i = ids.indexOf(edition);
    if (i < 0 || (change === "up" && i === 0)) return;
    ids.splice(i, 1);
    if (change === "up") ids.splice(i - 1, 0, edition);
    else await tx.execute(sql`DELETE FROM occasion_picks WHERE special_day_id = ${day} AND edition_id = ${edition}`);
    for (const [position, id] of ids.entries()) {
      await tx.execute(sql`UPDATE occasion_picks SET position = ${position} WHERE special_day_id = ${day} AND edition_id = ${id}`);
    }
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', ${`occasion.${change}`}, 'special_day', ${day}, ${JSON.stringify({ editionId: edition })}::jsonb)`);
  });
}
