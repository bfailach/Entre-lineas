import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

type Exec = Pick<typeof db, "execute">;

/** What a reader bought of this edition (most recent paid order), for the "verified purchase" badge. */
export async function purchaseOf(userId: string, editionId: string, exec: Exec = db): Promise<{ condition: string } | null> {
  const [r] = await exec.execute<{ condition: string }>(sql`
    SELECT CASE WHEN l.condition = 'new' THEN 'new' ELSE 'used' END AS condition
    FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
    JOIN listings l ON l.id = oi.listing_id
    WHERE o.user_id = ${userId} AND l.edition_id = ${editionId} AND o.status IN ('paid', 'partially_shipped', 'shipped', 'delivered')
    ORDER BY o.placed_at DESC LIMIT 1`);
  return r ?? null;
}

export type OwnReview = { rating: number; title: string | null; body: string | null; verifiedPurchase: boolean };

export async function ownReview(userId: string, editionId: string): Promise<OwnReview | null> {
  const [r] = await db.execute<{ rating: number; title: string | null; body: string | null; verified_purchase: boolean }>(sql`
    SELECT rating, title, body, verified_purchase FROM reviews WHERE user_id = ${userId} AND edition_id = ${editionId}`);
  return r ? { rating: r.rating, title: r.title, body: r.body, verifiedPurchase: r.verified_purchase } : null;
}

/** Reviews with links or contact details wait for a moderator, and so does editing one that was taken down. The rest publish at once. */
export function needsModeration(text: string): boolean {
  return /(https?:\/\/|www\.|\b[\w.+-]+@[\w-]+\.\w{2,}|\+?\d[\d\s-]{8,}\d)/i.test(text);
}

export async function saveReview(userId: string, editionId: string, input: { rating: number; title: string; body: string; language: "en" | "es" }): Promise<"published" | "pending"> {
  return db.transaction(async (tx) => {
    const bought = await purchaseOf(userId, editionId, tx);
    const [prev] = await tx.execute<{ rating: number; status: string }>(sql`
      SELECT rating, status::text AS status FROM reviews WHERE user_id = ${userId} AND edition_id = ${editionId} FOR UPDATE`);
    // Editing a review a moderator took down doesn't put it back up by itself.
    const wasHidden = prev?.status === "hidden";
    const status = wasHidden || needsModeration(`${input.title} ${input.body}`) ? "pending" : "published";
    const [row] = await tx.execute<{ id: string }>(sql`
      INSERT INTO reviews (user_id, edition_id, rating, title, body, language, verified_purchase, bought_condition, status)
      VALUES (${userId}, ${editionId}, ${input.rating}, ${input.title || null}, ${input.body || null}, ${input.language}, ${Boolean(bought)}, ${bought?.condition ?? null}, ${status})
      ON CONFLICT (user_id, edition_id) DO UPDATE SET rating = EXCLUDED.rating, title = EXCLUDED.title, body = EXCLUDED.body,
        language = EXCLUDED.language, title_translated = NULL, body_translated = NULL,
        verified_purchase = EXCLUDED.verified_purchase, bought_condition = EXCLUDED.bought_condition, status = EXCLUDED.status, updated_at = now()
      RETURNING id`);
    if (status === "pending") {
      await tx.execute(sql`INSERT INTO moderation_cases (subject_type, subject_id, reason) VALUES ('review', ${row.id}, ${wasHidden ? "edited_after_hidden" : "contains_link_or_contact"})`);
    }
    const was = prev?.status === "published" ? prev.rating : null;
    await adjustRating(tx, editionId, was, status === "published" ? input.rating : null);
    return status;
  });
}

/**
 * Moves the edition's average by one rating instead of recomputing it, so
 * ratings imported with the catalog (which have no review rows) are kept.
 */
export async function adjustRating(exec: Exec, editionId: string, removed: number | null, added: number | null) {
  if (removed === added) return;
  const rem = removed ?? 0;
  const add = added ?? 0;
  const dn = (added === null ? 0 : 1) - (removed === null ? 0 : 1);
  await exec.execute(sql`
    UPDATE editions SET
      rating_avg = CASE WHEN rating_count + ${dn} <= 0 THEN 0
        ELSE round(((rating_avg * rating_count - ${rem} + ${add}) / (rating_count + ${dn}))::numeric, 2) END,
      rating_count = GREATEST(0, rating_count + ${dn})
    WHERE id = ${editionId}`);
}

/** One helpful vote per reader; voting on your own review does nothing. */
export async function voteHelpful(userId: string, reviewId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const inserted = await tx.execute<{ review_id: string }>(sql`
      INSERT INTO review_votes (review_id, user_id)
      SELECT id, ${userId} FROM reviews WHERE id = ${reviewId} AND user_id <> ${userId} AND status = 'published'
      ON CONFLICT DO NOTHING RETURNING review_id`);
    if (inserted.length === 0) return false;
    await tx.execute(sql`UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ${reviewId}`);
    return true;
  });
}

export async function reportReview(userId: string, reviewId: string) {
  await db.execute(sql`
    INSERT INTO moderation_cases (subject_type, subject_id, reason)
    SELECT 'review', id::text, 'reported_by:' || ${userId} FROM reviews WHERE id = ${reviewId}
      AND NOT EXISTS (SELECT 1 FROM moderation_cases WHERE subject_type = 'review' AND subject_id = ${reviewId} AND reason = 'reported_by:' || ${userId})`);
}

export async function editionSlug(editionId: string): Promise<string | null> {
  const [r] = await db.execute<{ slug: string }>(sql`SELECT slug FROM editions WHERE id = ${editionId}`);
  return r?.slug ?? null;
}
