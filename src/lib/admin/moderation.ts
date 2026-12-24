import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { adjustRating } from "@/lib/reader/reviews";
import { awardStamps } from "@/lib/reader/stamps";

/** One queue entry per subject: several reports on the same review are one decision. */
export type QueueItem = {
  subjectType: "review" | "margin_note";
  subjectId: string;
  reasons: { kind: "contains_link_or_contact" | "reported" | "edited_after_hidden"; count: number }[];
  firstAt: string;
  text: string;
  title: string | null;
  rating: number | null;
  page: number | null;
  status: string;
  authorName: string | null;
  bookTitle: string;
  bookSlug: string;
};

export async function moderationQueue(): Promise<QueueItem[]> {
  const rows = await db.execute<{
    subject_type: "review" | "margin_note"; subject_id: string; link_cases: number; edits: number; reports: number; first_at: string;
    text: string | null; title: string | null; rating: number | null; page: number | null; status: string; author: string | null; book_title: string; book_slug: string;
  }>(sql`
    WITH open AS (
      SELECT subject_type, subject_id,
        count(*) FILTER (WHERE reason = 'contains_link_or_contact')::int AS link_cases,
        count(*) FILTER (WHERE reason = 'edited_after_hidden')::int AS edits,
        count(*) FILTER (WHERE reason LIKE 'reported_by:%')::int AS reports,
        min(created_at)::text AS first_at
      FROM moderation_cases WHERE status IN ('open', 'in_review') GROUP BY subject_type, subject_id
    )
    SELECT o.*, r.body AS text, r.title, r.rating, NULL::int AS page, r.status::text AS status, u.name AS author, e.title AS book_title, e.slug AS book_slug
    FROM open o JOIN reviews r ON o.subject_type = 'review' AND r.id::text = o.subject_id
    JOIN users u ON u.id = r.user_id JOIN editions e ON e.id = r.edition_id
    UNION ALL
    SELECT o.*, mn.body, NULL, NULL, mn.page, mn.moderation_status::text, 'Reader ' || mn.reader_seq, e.title, e.slug
    FROM open o JOIN margin_notes mn ON o.subject_type = 'margin_note' AND mn.id::text = o.subject_id
    JOIN copies c ON c.id = mn.copy_id JOIN listings l ON l.id = c.listing_id JOIN editions e ON e.id = l.edition_id
    ORDER BY first_at`);
  return rows.map((r) => ({
    subjectType: r.subject_type,
    subjectId: r.subject_id,
    reasons: [
      ...(r.link_cases ? [{ kind: "contains_link_or_contact" as const, count: r.link_cases }] : []),
      ...(r.edits ? [{ kind: "edited_after_hidden" as const, count: r.edits }] : []),
      ...(r.reports ? [{ kind: "reported" as const, count: r.reports }] : []),
    ],
    firstAt: r.first_at,
    text: r.text ?? "",
    title: r.title,
    rating: r.rating,
    page: r.page,
    status: r.status,
    authorName: r.author,
    bookTitle: r.book_title,
    bookSlug: r.book_slug,
  }));
}

export type Decision = "publish" | "hide" | "dismiss";

/**
 * Decides every open case on one subject.
 *  publish  shows it (pending → published; a reported review stays up)
 *  hide     takes it down (review hidden, note rejected)
 *  dismiss  closes the reports and changes nothing
 * Returns the book slug whose page changed, if any.
 */
export async function decide(adminId: string, subjectType: "review" | "margin_note", subjectId: string, decision: Decision, note: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const cases = await tx.execute<{ id: string }>(sql`
      SELECT id FROM moderation_cases WHERE subject_type = ${subjectType} AND subject_id = ${subjectId} AND status IN ('open', 'in_review') FOR UPDATE`);
    if (cases.length === 0) return null;
    let slug: string | null = null;

    if (subjectType === "review") {
      const [r] = await tx.execute<{ id: string; user_id: string; edition_id: string; rating: number; status: string; slug: string }>(sql`
        SELECT r.id, r.user_id, r.edition_id, r.rating, r.status::text AS status, e.slug FROM reviews r JOIN editions e ON e.id = r.edition_id
        WHERE r.id::text = ${subjectId} FOR UPDATE OF r`);
      if (r) {
        const next = decision === "publish" ? "published" : decision === "hide" ? "hidden" : r.status;
        if (next !== r.status) {
          await tx.execute(sql`UPDATE reviews SET status = ${next}, updated_at = now() WHERE id = ${r.id}`);
          await adjustRating(tx, r.edition_id, r.status === "published" ? r.rating : null, next === "published" ? r.rating : null);
          slug = r.slug;
          if (next === "published") await awardStamps(tx, r.user_id);
        }
      }
    } else {
      const [n] = await tx.execute<{ id: string; writer: string | null; status: string; slug: string }>(sql`
        SELECT mn.id, mn.writer_user_id AS writer, mn.moderation_status::text AS status, e.slug
        FROM margin_notes mn JOIN copies c ON c.id = mn.copy_id JOIN listings l ON l.id = c.listing_id JOIN editions e ON e.id = l.edition_id
        WHERE mn.id::text = ${subjectId} FOR UPDATE OF mn`);
      if (n) {
        const next = decision === "publish" ? "approved" : decision === "hide" ? "rejected" : n.status;
        if (next !== n.status) {
          await tx.execute(sql`UPDATE margin_notes SET moderation_status = ${next} WHERE id = ${n.id}`);
          slug = n.slug;
          if (next === "approved" && n.writer) await awardStamps(tx, n.writer);
        }
      }
    }

    const status = decision === "dismiss" ? "dismissed" : "resolved";
    const resolution = [decision, note.trim()].filter(Boolean).join(": ").slice(0, 500);
    await tx.execute(sql`UPDATE moderation_cases SET status = ${status}, assigned_to = ${adminId}, resolution = ${resolution}, updated_at = now()
      WHERE id IN (${sql.join(cases.map((c) => sql`${c.id}::uuid`), sql`, `)})`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', ${`moderation.${decision}`}, ${subjectType}, ${subjectId}, ${JSON.stringify({ cases: cases.length, note: note.trim() || undefined })}::jsonb)`);
    return slug;
  });
}
