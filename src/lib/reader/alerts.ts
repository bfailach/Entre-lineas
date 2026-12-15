import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { enqueueEmail } from "@/lib/email/outbox";
import { appUrl } from "@/lib/payments/config";

export type AlertInput = { editionId: string; maxPriceMinor: number | null; usedOk: boolean; withMarginaliaOnly: boolean };

export async function upsertAlert(userId: string, a: AlertInput) {
  const [{ n }] = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM price_alerts WHERE user_id = ${userId} AND active`);
  if (n >= 100) return false;
  await db.execute(sql`
    INSERT INTO price_alerts (user_id, edition_id, max_price_minor, used_ok, with_marginalia_only, active)
    VALUES (${userId}, ${a.editionId}, ${a.maxPriceMinor}, ${a.usedOk}, ${a.withMarginaliaOnly}, true)
    ON CONFLICT (user_id, edition_id) DO UPDATE SET max_price_minor = EXCLUDED.max_price_minor, used_ok = EXCLUDED.used_ok,
      with_marginalia_only = EXCLUDED.with_marginalia_only, active = true, last_triggered_at = NULL`);
  return true;
}

export async function deleteAlert(userId: string, editionId: string) {
  await db.execute(sql`DELETE FROM price_alerts WHERE user_id = ${userId} AND edition_id = ${editionId}`);
}

export type AlertView = { editionId: string; slug: string; title: string; maxPriceMinor: number | null; usedOk: boolean; withMarginaliaOnly: boolean; lastTriggeredAt: string | null };

export async function getAlert(userId: string, editionId: string): Promise<AlertView | null> {
  return (await alertsFor(userId, editionId))[0] ?? null;
}

export async function alertsFor(userId: string, editionId?: string): Promise<AlertView[]> {
  const rows = await db.execute<{ edition_id: string; slug: string; title: string; max_price: number | null; used_ok: boolean; with_marginalia_only: boolean; last: string | null }>(sql`
    SELECT pa.edition_id, e.slug, e.title, pa.max_price_minor::float8 AS max_price, pa.used_ok, pa.with_marginalia_only, pa.last_triggered_at::text AS last
    FROM price_alerts pa JOIN editions e ON e.id = pa.edition_id
    WHERE pa.user_id = ${userId} AND pa.active ${editionId ? sql`AND pa.edition_id = ${editionId}` : sql``}
    ORDER BY pa.created_at DESC`);
  return rows.map((r) => ({ editionId: r.edition_id, slug: r.slug, title: r.title, maxPriceMinor: r.max_price === null ? null : Number(r.max_price), usedOk: r.used_ok, withMarginaliaOnly: r.with_marginalia_only, lastTriggeredAt: r.last }));
}

/**
 * Finds alerts with a matching copy for sale and queues one email each.
 * An alert fires again only for a listing that changed after it last fired,
 * and at most once a week, so a reader isn't nagged about the same copy.
 */
export async function checkAlerts(editionIds?: string[]): Promise<number> {
  return db.transaction(async (tx) => {
    const hits = await tx.execute<{ id: string; email: string; locale: string; name: string; slug: string; title: string; price: number; condition: string; seller: string }>(sql`
      WITH pa AS (
        -- Lock the alerts first: Postgres won't lock rows under DISTINCT ON.
        SELECT * FROM price_alerts
        WHERE active
          ${editionIds?.length ? sql`AND edition_id IN (${sql.join(editionIds.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``}
        FOR UPDATE SKIP LOCKED
      )
      SELECT DISTINCT ON (pa.id) pa.id, u.email, u.locale, u.name, e.slug, e.title, l.price_minor::float8 AS price, l.condition::text AS condition, s.display_name AS seller
      FROM pa
      JOIN users u ON u.id = pa.user_id
      JOIN editions e ON e.id = pa.edition_id
      JOIN listings l ON l.edition_id = pa.edition_id AND l.status = 'active' AND l.stock > 0
      JOIN sellers s ON s.id = l.seller_id
      WHERE (pa.max_price_minor IS NULL OR l.price_minor <= pa.max_price_minor)
        AND (pa.used_ok OR l.condition = 'new')
        AND (NOT pa.with_marginalia_only OR EXISTS (SELECT 1 FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id WHERE c.listing_id = l.id AND mn.moderation_status = 'approved'))
        AND (pa.last_triggered_at IS NULL OR (l.updated_at > pa.last_triggered_at AND pa.last_triggered_at < now() - interval '7 days'))
      ORDER BY pa.id, l.price_minor`);
    for (const h of hits) {
      await enqueueEmail(tx, h.email, "price_alert", h.locale, {
        name: h.name,
        title: h.title,
        priceMinor: Number(h.price),
        currency: "COP",
        condition: h.condition,
        sellerName: h.seller,
        bookUrl: `${appUrl()}/${h.locale}/books/${h.slug}`,
      });
      await tx.execute(sql`UPDATE price_alerts SET last_triggered_at = now() WHERE id = ${h.id}`);
    }
    return hits.length;
  });
}
