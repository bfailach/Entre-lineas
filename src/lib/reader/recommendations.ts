import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { editionCards, type EditionCard } from "@/lib/catalog/book";

/**
 * Picks for one reader from what they bought and saved:
 *   bought_together  other readers who bought the same books also bought these
 *   same_author      more by authors they bought or saved
 *   similar          the categories they read most
 *   has_marginalia   used copies with notes, for readers who bought one before
 * Only works with something for sale today, never ones they already bought.
 */
export async function computeRecommendations(userId: string): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`DELETE FROM recommendations WHERE user_id = ${userId}`);
    const rows = await tx.execute<{ n: number }>(sql`
      WITH mine AS (
        SELECT DISTINCT e.work_id, 3.0 AS weight FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
          JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id
          WHERE o.user_id = ${userId} AND o.status IN ('paid', 'partially_shipped', 'shipped', 'delivered')
        UNION ALL
        SELECT DISTINCT e.work_id, 1.0 FROM saved_items si JOIN saved_lists sl ON sl.id = si.list_id JOIN editions e ON e.id = si.edition_id
          WHERE sl.user_id = ${userId}
      ),
      bought AS (
        SELECT DISTINCT e.work_id FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
          JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id
          WHERE o.user_id = ${userId} AND o.status NOT IN ('cancelled')
      ),
      seeds AS (SELECT work_id, max(weight) AS weight FROM mine GROUP BY work_id),
      together AS (
        SELECT e2.work_id, count(DISTINCT o2.user_id) * 2.0 AS score, 'bought_together'::recommendation_reason AS reason
        FROM seeds s
        JOIN editions e1 ON e1.work_id = s.work_id JOIN listings l1 ON l1.edition_id = e1.id
        JOIN order_items oi1 ON oi1.listing_id = l1.id JOIN order_packages op1 ON op1.id = oi1.package_id JOIN orders o1 ON o1.id = op1.order_id
        JOIN orders o2 ON o2.user_id = o1.user_id AND o2.user_id <> ${userId} AND o2.status IN ('paid', 'partially_shipped', 'shipped', 'delivered')
        JOIN order_packages op2 ON op2.order_id = o2.id JOIN order_items oi2 ON oi2.package_id = op2.id
        JOIN listings l2 ON l2.id = oi2.listing_id JOIN editions e2 ON e2.id = l2.edition_id
        WHERE o1.status IN ('paid', 'partially_shipped', 'shipped', 'delivered')
        GROUP BY e2.work_id
      ),
      author AS (
        SELECT wa2.work_id, sum(s.weight) * 1.5 AS score, 'same_author'::recommendation_reason AS reason
        FROM seeds s JOIN work_authors wa1 ON wa1.work_id = s.work_id AND wa1.role = 'author'
        JOIN work_authors wa2 ON wa2.author_id = wa1.author_id AND wa2.work_id <> s.work_id
        GROUP BY wa2.work_id
      ),
      shelves AS (
        SELECT wc2.work_id, sum(s.weight) * 0.5 AS score, 'similar'::recommendation_reason AS reason
        FROM seeds s JOIN work_categories wc1 ON wc1.work_id = s.work_id
        JOIN work_categories wc2 ON wc2.category_id = wc1.category_id AND wc2.work_id <> s.work_id
        GROUP BY wc2.work_id
      ),
      notes AS (
        SELECT DISTINCT e.work_id, 1.0 AS score, 'has_marginalia'::recommendation_reason AS reason
        FROM listings l JOIN editions e ON e.id = l.edition_id JOIN copies c ON c.listing_id = l.id
        JOIN margin_notes mn ON mn.copy_id = c.id AND mn.moderation_status = 'approved'
        WHERE l.status = 'active' AND l.stock > 0
          AND EXISTS (SELECT 1 FROM copies c2 JOIN margin_notes m2 ON m2.copy_id = c2.id WHERE c2.owner_user_id = ${userId})
      ),
      scored AS (
        SELECT work_id, sum(score) AS score, (array_agg(reason ORDER BY score DESC))[1] AS reason
        FROM (SELECT * FROM together UNION ALL SELECT * FROM author UNION ALL SELECT * FROM shelves UNION ALL SELECT * FROM notes) x
        WHERE work_id NOT IN (SELECT work_id FROM bought) AND work_id NOT IN (SELECT work_id FROM seeds)
          AND EXISTS (SELECT 1 FROM editions e JOIN listings l ON l.edition_id = e.id WHERE e.work_id = x.work_id AND l.status = 'active' AND l.stock > 0)
        GROUP BY work_id ORDER BY sum(score) DESC LIMIT 24
      )
      INSERT INTO recommendations (user_id, work_id, score, reason)
      SELECT ${userId}, work_id, score, reason FROM scored
      RETURNING 1 AS n`);
    return rows.length;
  });
}

export type Pick = EditionCard & { reason: string };

/** Fresh picks: recomputed when older than a day or missing. */
export async function picksFor(userId: string, limit = 6): Promise<Pick[]> {
  const [{ fresh }] = await db.execute<{ fresh: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM recommendations WHERE user_id = ${userId} AND created_at > now() - interval '1 day') AS fresh`);
  if (!fresh) await computeRecommendations(userId);
  const recs = await db.execute<{ work_id: string; reason: string }>(sql`
    SELECT work_id, reason::text AS reason FROM recommendations WHERE user_id = ${userId} ORDER BY score DESC LIMIT ${limit}`);
  if (recs.length === 0) return [];
  const ids = recs.map((r) => r.work_id);
  const cards = await editionCards(sql`e.work_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
    AND e.id = (SELECT e3.id FROM editions e3 WHERE e3.work_id = e.work_id ORDER BY e3.rating_count DESC LIMIT 1)`, limit);
  const reason = new Map(recs.map((r) => [r.work_id, r.reason]));
  const order = new Map(ids.map((id, i) => [id, i]));
  return cards
    .map((c) => ({ ...c, reason: reason.get(c.workId ?? "") ?? "similar" }))
    .sort((a, b) => (order.get(a.workId ?? "") ?? 99) - (order.get(b.workId ?? "") ?? 99));
}
