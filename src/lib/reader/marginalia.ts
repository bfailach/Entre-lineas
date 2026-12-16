import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { CoverStyle } from "@/components/book/palette";
import { needsModeration } from "./reviews";

export type OwnedCopy = { copyId: string; slug: string; title: string; coverStyle: CoverStyle; coverFrontUrl: string | null; readers: number; notes: number; mine: number; since: string };

/** Used copies this reader owns. Each one carries the notes of everyone who had it before. */
export async function ownedCopies(userId: string): Promise<OwnedCopy[]> {
  const rows = await db.execute<{ copy_id: string; slug: string; title: string; cover_style: CoverStyle; cover_front_url: string | null; readers: number; notes: number; mine: number; since: string }>(sql`
    SELECT c.id AS copy_id, e.slug, e.title, e.cover_style, e.cover_front_url,
      COUNT(DISTINCT mn.reader_seq) FILTER (WHERE mn.moderation_status = 'approved')::int AS readers,
      COUNT(mn.id) FILTER (WHERE mn.moderation_status = 'approved')::int AS notes,
      COUNT(mn.id) FILTER (WHERE mn.writer_user_id = ${userId})::int AS mine,
      COALESCE(max(o.placed_at), c.created_at)::text AS since
    FROM copies c
    JOIN listings l ON l.id = c.listing_id JOIN editions e ON e.id = l.edition_id
    LEFT JOIN margin_notes mn ON mn.copy_id = c.id
    LEFT JOIN order_items oi ON oi.copy_id = c.id
    LEFT JOIN order_packages op ON op.id = oi.package_id
    LEFT JOIN orders o ON o.id = op.order_id AND o.user_id = ${userId}
    WHERE c.owner_user_id = ${userId}
    GROUP BY c.id, e.id ORDER BY since DESC`);
  return rows.map((r) => ({ copyId: r.copy_id, slug: r.slug, title: r.title, coverStyle: r.cover_style, coverFrontUrl: r.cover_front_url, readers: r.readers, notes: r.notes, mine: r.mine, since: r.since }));
}

export type CopyNote = { id: string; page: number | null; readerSeq: number; body: string; language: string | null; bodyTranslated: string | null; writtenYear: number | null; mine: boolean; status: string };

/** Every note in a copy, for its owner. Writers stay anonymous ("Reader 2"); the owner's own pending notes are included. */
export async function copyNotes(userId: string, copyId: string): Promise<{ title: string; slug: string; notes: CopyNote[]; nextSeq: number } | null> {
  const [copy] = await db.execute<{ title: string; slug: string }>(sql`
    SELECT e.title, e.slug FROM copies c JOIN listings l ON l.id = c.listing_id JOIN editions e ON e.id = l.edition_id
    WHERE c.id = ${copyId} AND c.owner_user_id = ${userId}`);
  if (!copy) return null;
  const rows = await db.execute<{ id: string; page: number | null; reader_seq: number; body: string; language: string | null; body_translated: string | null; written_year: number | null; mine: boolean; status: string }>(sql`
    SELECT id, page, reader_seq, body, language, body_translated, written_year, writer_user_id = ${userId} AS mine, moderation_status::text AS status
    FROM margin_notes WHERE copy_id = ${copyId}
      AND (moderation_status = 'approved' AND visibility = 'public' OR writer_user_id = ${userId})
    ORDER BY page NULLS LAST, reader_seq, created_at`);
  return {
    title: copy.title,
    slug: copy.slug,
    notes: rows.map((r) => ({ id: r.id, page: r.page, readerSeq: r.reader_seq, body: r.body, language: r.language, bodyTranslated: r.body_translated, writtenYear: r.written_year, mine: r.mine, status: r.status })),
    nextSeq: await readerSeqFor(userId, copyId),
  };
}

async function readerSeqFor(userId: string, copyId: string): Promise<number> {
  const [r] = await db.execute<{ mine: number | null; top: number | null }>(sql`
    SELECT max(reader_seq) FILTER (WHERE writer_user_id = ${userId}) AS mine, max(reader_seq) AS top FROM margin_notes WHERE copy_id = ${copyId}`);
  return r.mine ?? (r.top ?? 0) + 1;
}

/**
 * The owner writes in the margin. Notes with links or contact details wait
 * for a moderator; the rest are visible at once to whoever owns the copy next.
 */
export async function addNote(userId: string, copyId: string, input: { page: number | null; body: string; language: "en" | "es" }): Promise<"approved" | "pending" | "denied" | "limit"> {
  return db.transaction(async (tx) => {
    const [own] = await tx.execute<{ id: string }>(sql`SELECT id FROM copies WHERE id = ${copyId} AND owner_user_id = ${userId} FOR UPDATE`);
    if (!own) return "denied";
    const [{ n }] = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM margin_notes WHERE copy_id = ${copyId} AND writer_user_id = ${userId}`);
    if (n >= 200) return "limit";
    const seq = await readerSeqFor(userId, copyId);
    const status = needsModeration(input.body) ? "pending" : "approved";
    const [row] = await tx.execute<{ id: string }>(sql`
      INSERT INTO margin_notes (copy_id, writer_user_id, reader_seq, page, body, language, written_year, moderation_status)
      VALUES (${copyId}, ${userId}, ${seq}, ${input.page}, ${input.body}, ${input.language}, extract(year from now())::int, ${status})
      RETURNING id`);
    if (status === "pending") await tx.execute(sql`INSERT INTO moderation_cases (subject_type, subject_id, reason) VALUES ('margin_note', ${row.id}, 'contains_link_or_contact')`);
    return status;
  });
}

export async function deleteOwnNote(userId: string, noteId: string) {
  await db.execute(sql`DELETE FROM margin_notes WHERE id = ${noteId} AND writer_user_id = ${userId}
    AND copy_id IN (SELECT id FROM copies WHERE owner_user_id = ${userId})`);
}
