import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { CoverStyle } from "@/components/book/palette";
import { readerStats } from "./stamps";

type Exec = Pick<typeof db, "execute">;

/**
 * The order slip: the books, the stamps this order earned and the reader's
 * running totals, frozen when the order is paid. It never shows prices or the
 * address, so it is safe to share.
 */
export async function createSlip(exec: Exec, orderId: string, userId: string, stampIds: string[]) {
  const s = await readerStats(exec, userId);
  const [order] = await exec.execute<{ books: number; used: number; notes: number; sellers: number }>(sql`
    SELECT COALESCE(sum(oi.qty), 0)::int AS books,
      COALESCE(sum(oi.qty) FILTER (WHERE l.condition <> 'new'), 0)::int AS used,
      (SELECT count(*) FROM margin_notes mn JOIN order_items oi2 ON oi2.copy_id = mn.copy_id JOIN order_packages op2 ON op2.id = oi2.package_id
        WHERE op2.order_id = ${orderId} AND mn.moderation_status = 'approved')::int AS notes,
      count(DISTINCT op.seller_id)::int AS sellers
    FROM order_packages op JOIN order_items oi ON oi.package_id = op.id JOIN listings l ON l.id = oi.listing_id
    WHERE op.order_id = ${orderId}`);
  const snapshot = {
    orderBooks: order.books,
    orderUsed: order.used,
    orderNotes: order.notes,
    orderSellers: order.sellers,
    totalBooks: s.books,
    totalUsed: s.used,
    totalCities: s.cities,
  };
  await exec.execute(sql`
    INSERT INTO order_slips (order_id, stats_snapshot, stamp_ids, share_token)
    VALUES (${orderId}, ${JSON.stringify(snapshot)}::jsonb, ${sql.raw(`ARRAY[${stampIds.map((id) => `'${id.replace(/[^0-9a-f-]/gi, "")}'`).join(",")}]::uuid[]`)}, ${randomBytes(18).toString("base64url")})
    ON CONFLICT (order_id) DO NOTHING`);
}

export type Receipt = {
  token: string;
  shared: boolean;
  orderNumber: string;
  readerName: string;
  cardNumber: number;
  placedAt: string;
  stats: { orderBooks: number; orderUsed: number; orderNotes: number; orderSellers: number; totalBooks: number; totalUsed: number; totalCities: number };
  books: { title: string; slug: string; author: string | null; condition: string; coverStyle: CoverStyle; sellerCity: string }[];
  stamps: { code: string; labelEn: string; labelEs: string; kind: string }[];
};

async function load(where: ReturnType<typeof sql>): Promise<Receipt | null> {
  const [r] = await db.execute<{ order_id: string; token: string; shared: boolean; number: string; name: string; card_number: number; placed_at: string; stats: Receipt["stats"]; stamp_ids: string[] }>(sql`
    SELECT os.order_id, os.share_token AS token, os.shared, o.number, split_part(u.name, ' ', 1) AS name, u.card_number,
      COALESCE(o.placed_at, o.created_at)::text AS placed_at, os.stats_snapshot AS stats, os.stamp_ids
    FROM order_slips os JOIN orders o ON o.id = os.order_id JOIN users u ON u.id = o.user_id
    WHERE ${where}`);
  if (!r) return null;
  const [books, stamps] = await Promise.all([
    db.execute<{ title: string; slug: string; author: string | null; condition: string; cover_style: CoverStyle; city: string }>(sql`
      SELECT e.title, e.slug, l.condition::text AS condition, e.cover_style, s.city,
        (SELECT a.name FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = e.work_id AND wa.role = 'author' ORDER BY wa.position LIMIT 1) AS author
      FROM order_packages op JOIN order_items oi ON oi.package_id = op.id JOIN listings l ON l.id = oi.listing_id
      JOIN editions e ON e.id = l.edition_id JOIN sellers s ON s.id = op.seller_id
      WHERE op.order_id = ${r.order_id} ORDER BY e.title`),
    r.stamp_ids.length
      ? db.execute<{ code: string; label_en: string; label_es: string; kind: string }>(sql`
          SELECT code, label_en, label_es, kind::text AS kind FROM stamps WHERE id IN (${sql.join(r.stamp_ids.map((id) => sql`${id}::uuid`), sql`, `)})`)
      : Promise.resolve([]),
  ]);
  return {
    token: r.token,
    shared: r.shared,
    orderNumber: r.number,
    readerName: r.name,
    cardNumber: r.card_number,
    placedAt: r.placed_at,
    stats: r.stats,
    books: books.map((b) => ({ title: b.title, slug: b.slug, author: b.author, condition: b.condition, coverStyle: b.cover_style, sellerCity: b.city })),
    stamps: stamps.map((s) => ({ code: s.code, labelEn: s.label_en, labelEs: s.label_es, kind: s.kind })),
  };
}

/** For the owner, shared or not. */
export const receiptForOrder = (userId: string, orderNumber: string) => load(sql`o.number = ${orderNumber} AND o.user_id = ${userId}`);

/** For anyone with the link, only while sharing is on. */
export const sharedReceipt = (token: string) => load(sql`os.share_token = ${token} AND os.shared`);

export async function setReceiptShared(userId: string, orderNumber: string, shared: boolean) {
  await db.execute(sql`UPDATE order_slips os SET shared = ${shared} FROM orders o
    WHERE o.id = os.order_id AND o.number = ${orderNumber} AND o.user_id = ${userId}`);
}
