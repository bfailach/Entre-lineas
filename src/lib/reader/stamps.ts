import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

type Exec = Pick<typeof db, "execute">;

/**
 * Stamp rules, stored as JSON on each stamp:
 *   {"type":"first_order"}                      first paid order
 *   {"type":"promotion"}                        bought during the promotion linked to the stamp
 *   {"type":"used_count","count":3}             used copies bought
 *   {"type":"marginalia"}                       bought a copy with readers' notes
 *   {"type":"category","slug":"poetry","count":2}
 *   {"type":"author_count","count":3}           books by one author
 *   {"type":"cities","count":3}                 sellers in this many cities
 *   {"type":"review"}                           a published review
 *   {"type":"note"}                             wrote in a margin
 */
export type StampRule =
  | { type: "first_order" | "promotion" | "marginalia" | "review" | "note" }
  | { type: "used_count" | "author_count" | "cities"; count: number }
  | { type: "category"; slug: string; count: number };

export type ReaderStats = {
  orders: number;
  books: number;
  used: number;
  withNotes: number;
  maxByAuthor: number;
  cities: number;
  reviews: number;
  notesWritten: number;
  byCategory: Record<string, number>;
  promotionStampIds: string[];
};

const PAID = sql`('paid', 'partially_shipped', 'shipped', 'delivered')`;

export async function readerStats(exec: Exec, userId: string): Promise<ReaderStats> {
  const [base] = await exec.execute<{ orders: number; books: number; used: number; with_notes: number; cities: number; reviews: number; notes_written: number; max_author: number | null }>(sql`
    WITH items AS (
      SELECT oi.qty, l.condition, l.edition_id, e.work_id, s.city, oi.copy_id
      FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
      JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id JOIN sellers s ON s.id = op.seller_id
      WHERE o.user_id = ${userId} AND o.status IN ${PAID}
    )
    SELECT
      (SELECT count(*) FROM orders WHERE user_id = ${userId} AND status IN ${PAID})::int AS orders,
      COALESCE((SELECT sum(qty) FROM items), 0)::int AS books,
      COALESCE((SELECT sum(qty) FROM items WHERE condition <> 'new'), 0)::int AS used,
      (SELECT count(*) FROM items i WHERE EXISTS (SELECT 1 FROM margin_notes mn WHERE mn.copy_id = i.copy_id AND mn.moderation_status = 'approved'))::int AS with_notes,
      (SELECT count(DISTINCT lower(city)) FROM items)::int AS cities,
      (SELECT count(*) FROM reviews WHERE user_id = ${userId} AND status = 'published')::int AS reviews,
      (SELECT count(*) FROM margin_notes WHERE writer_user_id = ${userId})::int AS notes_written,
      (SELECT max(n) FROM (SELECT count(DISTINCT i.work_id) AS n FROM items i JOIN work_authors wa ON wa.work_id = i.work_id AND wa.role = 'author' GROUP BY wa.author_id) x)::int AS max_author`);
  const cats = await exec.execute<{ slug: string; n: number }>(sql`
    SELECT c.slug, count(DISTINCT e.work_id)::int AS n
    FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
    JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id
    JOIN work_categories wc ON wc.work_id = e.work_id JOIN categories c ON c.id = wc.category_id
    WHERE o.user_id = ${userId} AND o.status IN ${PAID} GROUP BY c.slug`);
  const promos = await exec.execute<{ stamp_id: string }>(sql`
    SELECT DISTINCT p.stamp_id FROM orders o JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
    JOIN promotions p ON p.id = oi.promotion_id WHERE o.user_id = ${userId} AND o.status IN ${PAID} AND p.stamp_id IS NOT NULL`);
  return {
    orders: base.orders,
    books: base.books,
    used: base.used,
    withNotes: base.with_notes,
    maxByAuthor: base.max_author ?? 0,
    cities: base.cities,
    reviews: base.reviews,
    notesWritten: base.notes_written,
    byCategory: Object.fromEntries(cats.map((c) => [c.slug, c.n])),
    promotionStampIds: promos.map((p) => p.stamp_id),
  };
}

export function ruleMet(rule: StampRule, stampId: string, s: ReaderStats): boolean {
  switch (rule.type) {
    case "first_order":
      return s.orders >= 1;
    case "promotion":
      return s.promotionStampIds.includes(stampId);
    case "marginalia":
      return s.withNotes >= 1;
    case "review":
      return s.reviews >= 1;
    case "note":
      return s.notesWritten >= 1;
    case "used_count":
      return s.used >= rule.count;
    case "author_count":
      return s.maxByAuthor >= rule.count;
    case "cities":
      return s.cities >= rule.count;
    case "category":
      return (s.byCategory[rule.slug] ?? 0) >= rule.count;
    default:
      return false;
  }
}

/** Awards every stamp the reader now qualifies for. Returns the ids of new ones. */
export async function awardStamps(exec: Exec, userId: string, orderId: string | null = null): Promise<string[]> {
  const stats = await readerStats(exec, userId);
  const candidates = await exec.execute<{ id: string; rule: StampRule }>(sql`
    SELECT s.id, s.rule FROM stamps s WHERE NOT EXISTS (SELECT 1 FROM user_stamps us WHERE us.stamp_id = s.id AND us.user_id = ${userId})`);
  const earned = candidates.filter((c) => c.rule && typeof c.rule === "object" && "type" in c.rule && ruleMet(c.rule, c.id, stats)).map((c) => c.id);
  for (const id of earned) {
    await exec.execute(sql`INSERT INTO user_stamps (user_id, stamp_id, order_id) VALUES (${userId}, ${id}, ${orderId}) ON CONFLICT DO NOTHING`);
  }
  return earned;
}

export type CardStamp = { id: string; code: string; kind: string; labelEn: string; labelEs: string; earnedAt: string | null };

export async function readerCard(userId: string) {
  const [u] = await db.execute<{ name: string; card_number: number; created_at: string }>(sql`
    SELECT name, card_number, created_at::text AS created_at FROM users WHERE id = ${userId}`);
  const stamps = await db.execute<{ id: string; code: string; kind: string; label_en: string; label_es: string; earned_at: string | null }>(sql`
    SELECT s.id, s.code, s.kind::text AS kind, s.label_en, s.label_es, us.created_at::text AS earned_at
    FROM stamps s LEFT JOIN user_stamps us ON us.stamp_id = s.id AND us.user_id = ${userId}
    ORDER BY us.created_at NULLS LAST, s.created_at`);
  const stats = await readerStats(db, userId);
  return {
    name: u.name,
    cardNumber: u.card_number,
    memberSince: u.created_at,
    stats,
    stamps: stamps.map((s): CardStamp => ({ id: s.id, code: s.code, kind: s.kind, labelEn: s.label_en, labelEs: s.label_es, earnedAt: s.earned_at })),
  };
}
