import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Colombian carriers offered in the ship form. */
export const CARRIERS = ["Servientrega", "Coordinadora", "Interrapidísimo", "Envía", "4-72", "TCC", "Deprisa"] as const;

export type SellerRole = "owner" | "manager" | "staff";
export type SellerContext = { id: string; name: string; slug: string; city: string; role: SellerRole; commissionBps: number; payoutHoldDays: number; verified: boolean };

/** The shops a user belongs to. A user can help run more than one. */
export async function sellerMemberships(userId: string): Promise<SellerContext[]> {
  const rows = await db.execute<{ id: string; name: string; slug: string; city: string; role: SellerRole; commission_bps: number; payout_hold_days: number; verified: boolean }>(sql`
    SELECT s.id, s.display_name AS name, s.slug, s.city, sm.role::text AS role, s.commission_bps, s.payout_hold_days, s.verification_status = 'verified' AS verified
    FROM seller_members sm JOIN sellers s ON s.id = sm.seller_id
    WHERE sm.user_id = ${userId} ORDER BY s.display_name`);
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, city: r.city, role: r.role, commissionBps: r.commission_bps, payoutHoldDays: r.payout_hold_days, verified: r.verified }));
}

export async function sellerContext(userId: string, sellerId?: string): Promise<SellerContext | null> {
  const all = await sellerMemberships(userId);
  return all.find((s) => s.id === sellerId) ?? all[0] ?? null;
}

export const canEditListings = (role: SellerRole) => role === "owner" || role === "manager";

export async function sellerStats(sellerId: string) {
  const [r] = await db.execute<{ to_ship: number; active: number; sold_out: number; held: number; scheduled: number; paid: number; month_gross: number }>(sql`
    SELECT
      (SELECT count(*) FROM order_packages WHERE seller_id = ${sellerId} AND status = 'preparing')::int AS to_ship,
      (SELECT count(*) FROM listings WHERE seller_id = ${sellerId} AND status = 'active')::int AS active,
      (SELECT count(*) FROM listings WHERE seller_id = ${sellerId} AND status = 'sold_out')::int AS sold_out,
      (SELECT COALESCE(sum(net_minor), 0) FROM payouts WHERE seller_id = ${sellerId} AND status = 'held')::float8 AS held,
      (SELECT COALESCE(sum(net_minor), 0) FROM payouts WHERE seller_id = ${sellerId} AND status = 'scheduled')::float8 AS scheduled,
      (SELECT COALESCE(sum(net_minor), 0) FROM payouts WHERE seller_id = ${sellerId} AND status = 'paid')::float8 AS paid,
      (SELECT COALESCE(sum(gross_minor), 0) FROM payouts WHERE seller_id = ${sellerId} AND created_at >= date_trunc('month', now()))::float8 AS month_gross`);
  return {
    toShip: r.to_ship,
    activeListings: r.active,
    soldOut: r.sold_out,
    heldMinor: Number(r.held),
    scheduledMinor: Number(r.scheduled),
    paidMinor: Number(r.paid),
    monthGrossMinor: Number(r.month_gross),
  };
}

export type PackageToShip = {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  etaFrom: string | null;
  etaTo: string | null;
  buyerCity: string | null;
  recipient: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  items: { title: string; qty: number; condition: string }[];
};

export async function sellerPackages(sellerId: string, statuses: string[], limit = 50): Promise<PackageToShip[]> {
  const rows = await db.execute<{ id: string; number: string; status: string; created_at: string; eta_from: string | null; eta_to: string | null; city: string | null; recipient: string | null; carrier: string | null; tracking_number: string | null; items: { title: string; qty: number; condition: string }[] }>(sql`
    SELECT op.id, o.number, op.status::text AS status, o.placed_at::text AS created_at, op.eta_from::text AS eta_from, op.eta_to::text AS eta_to,
      a.city, a.recipient_name AS recipient, op.carrier, op.tracking_number,
      (SELECT json_agg(json_build_object('title', e.title, 'qty', oi.qty, 'condition', l.condition) ORDER BY e.title)
        FROM order_items oi JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id WHERE oi.package_id = op.id) AS items
    FROM order_packages op JOIN orders o ON o.id = op.order_id LEFT JOIN addresses a ON a.id = o.shipping_address_id
    WHERE op.seller_id = ${sellerId} AND op.status::text IN (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})
    ORDER BY o.placed_at ASC NULLS LAST LIMIT ${limit}`);
  return rows.map((r) => ({ id: r.id, orderNumber: r.number, status: r.status, createdAt: r.created_at, etaFrom: r.eta_from, etaTo: r.eta_to, buyerCity: r.city, recipient: r.recipient, carrier: r.carrier, trackingNumber: r.tracking_number, items: r.items ?? [] }));
}

export type SellerListing = { id: string; title: string; slug: string; isbn13: string; condition: string; priceMinor: number; currency: string; stock: number; status: string; handlingDays: number };

export async function sellerListings(sellerId: string, q = "", limit = 100): Promise<SellerListing[]> {
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await db.execute<{ id: string; title: string; slug: string; isbn13: string; condition: string; price: number; currency: string; stock: number; status: string; handling_days: number }>(sql`
    SELECT l.id, e.title, e.slug, e.isbn13, l.condition::text AS condition, l.price_minor::float8 AS price, l.currency, l.stock, l.status::text AS status, l.handling_days
    FROM listings l JOIN editions e ON e.id = l.edition_id
    WHERE l.seller_id = ${sellerId} AND l.status <> 'removed' AND (${q} = '' OR e.title ILIKE ${like} OR e.isbn13 = ${q})
    ORDER BY l.updated_at DESC LIMIT ${limit}`);
  return rows.map((r) => ({ id: r.id, title: r.title, slug: r.slug, isbn13: r.isbn13, condition: r.condition, priceMinor: Number(r.price), currency: r.currency, stock: r.stock, status: r.status, handlingDays: r.handling_days }));
}

export type ListingEdit = { listingId: string; priceMinor: number; stock: number; /** Stock the form showed when it was opened. */ seenStock: number | null; status: "active" | "paused" | "removed" };

/**
 * Saves a seller's edit. Books may sell between opening the form and saving
 * it, so the stock typed is read as a change from what the form showed, not as
 * the final number: otherwise saving only a new price would put sold copies
 * back on sale. A used listing is one physical copy, so once it has been sold
 * (or is held by an unpaid order) it can't be restocked.
 */
export async function updateListing(userId: string, sellerId: string, edit: ListingEdit): Promise<{ editionId: string } | "notFound" | "usedStock" | "usedSold"> {
  return db.transaction(async (tx) => {
    const [l] = await tx.execute<{ edition_id: string; condition: string; price: number; stock: number; status: string }>(sql`
      SELECT edition_id, condition::text AS condition, price_minor::float8 AS price, stock, status::text AS status
      FROM listings WHERE id = ${edit.listingId} AND seller_id = ${sellerId} FOR UPDATE`);
    if (!l) return "notFound" as const;
    const stock = Math.min(9999, Math.max(0, l.stock + edit.stock - (edit.seenStock ?? l.stock)));
    if (l.condition !== "new" && stock > 1) return "usedStock" as const;
    if (l.condition !== "new" && stock > l.stock) {
      const [sold] = await tx.execute(sql`
        SELECT 1 FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN orders o ON o.id = op.order_id
        WHERE oi.listing_id = ${edit.listingId} AND o.status NOT IN ('cancelled', 'refunded') LIMIT 1`);
      if (sold) return "usedSold" as const;
    }
    const status = edit.status === "active" && stock === 0 ? "sold_out" : edit.status;
    await tx.execute(sql`UPDATE listings SET price_minor = ${edit.priceMinor}, stock = ${stock}, status = ${status}::listing_status, updated_at = now() WHERE id = ${edit.listingId}`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, action, subject_type, subject_id, metadata)
      VALUES (${userId}, 'listing.update', 'listing', ${edit.listingId}, ${JSON.stringify({ priceMinor: edit.priceMinor, stock, status, before: { priceMinor: Number(l.price), stock: l.stock, status: l.status } })}::jsonb)`);
    return { editionId: l.edition_id };
  });
}

export type SellerPayout = { id: string; orderNumber: string; grossMinor: number; commissionMinor: number; netMinor: number; currency: string; status: string; releaseAfter: string | null; createdAt: string };

export async function sellerPayouts(sellerId: string, limit = 100): Promise<SellerPayout[]> {
  const rows = await db.execute<{ id: string; number: string; gross: number; commission: number; net: number; currency: string; status: string; release_after: string | null; created_at: string }>(sql`
    SELECT p.id, o.number, p.gross_minor::float8 AS gross, p.commission_minor::float8 AS commission, p.net_minor::float8 AS net, p.currency,
      p.status::text AS status, p.release_after::text AS release_after, p.created_at::text AS created_at
    FROM payouts p JOIN order_packages op ON op.id = p.package_id JOIN orders o ON o.id = op.order_id
    WHERE p.seller_id = ${sellerId} ORDER BY p.created_at DESC LIMIT ${limit}`);
  return rows.map((r) => ({ id: r.id, orderNumber: r.number, grossMinor: Number(r.gross), commissionMinor: Number(r.commission), netMinor: Number(r.net), currency: r.currency, status: r.status, releaseAfter: r.release_after, createdAt: r.created_at }));
}

/** Balance owed to the seller per the ledger (credits minus debits). */
export async function sellerLedgerBalance(sellerId: string): Promise<number> {
  const [r] = await db.execute<{ bal: number }>(sql`
    SELECT COALESCE(sum(CASE direction WHEN 'credit' THEN amount_minor ELSE -amount_minor END), 0)::float8 AS bal
    FROM ledger_entries WHERE account = ${`seller:${sellerId}:payable`}`);
  return Number(r.bal);
}
