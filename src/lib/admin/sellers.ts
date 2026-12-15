import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";

export type AdminSeller = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  city: string;
  status: "pending" | "verified" | "rejected" | "suspended";
  commissionBps: number;
  payoutHoldDays: number;
  payoutAccount: string | null;
  activeListings: number;
  sales30Minor: number;
  lateShipments: number;
  createdAt: string;
};

export async function adminSellers(): Promise<AdminSeller[]> {
  const rows = await db.execute<{
    id: string; slug: string; name: string; kind: string; city: string; status: AdminSeller["status"]; bps: number; hold: number; account: string | null;
    listings: number; sales: number; late: number; created_at: string;
  }>(sql`
    SELECT s.id, s.slug, s.display_name AS name, s.kind::text AS kind, s.city, s.verification_status::text AS status,
      s.commission_bps AS bps, s.payout_hold_days AS hold, s.payout_account_ref AS account, s.created_at::text,
      (SELECT count(*) FROM listings l WHERE l.seller_id = s.id AND l.status = 'active')::int AS listings,
      (SELECT COALESCE(sum(p.gross_minor), 0) FROM payouts p WHERE p.seller_id = s.id AND p.created_at >= now() - interval '30 days' AND p.status <> 'reversed')::float8 AS sales,
      (SELECT count(*) FROM order_packages op JOIN orders o ON o.id = op.order_id
        WHERE op.seller_id = s.id AND op.status = 'preparing' AND o.status IN ('paid', 'partially_shipped') AND o.created_at < now() - interval '3 days')::int AS late
    FROM sellers s
    ORDER BY (s.verification_status = 'pending') DESC, s.display_name`);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    kind: r.kind,
    city: r.city,
    status: r.status,
    commissionBps: r.bps,
    payoutHoldDays: r.hold,
    payoutAccount: r.account,
    activeListings: r.listings,
    sales30Minor: Number(r.sales),
    lateShipments: r.late,
    createdAt: r.created_at,
  }));
}

export const sellerTermsInput = z.object({
  sellerId: z.uuid(),
  commissionPct: z.coerce.number().min(0).max(50),
  payoutHoldDays: z.coerce.number().int().min(0).max(60),
});

export async function setSellerTerms(adminId: string, input: z.infer<typeof sellerTermsInput>) {
  const bps = Math.round(input.commissionPct * 100);
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE sellers SET commission_bps = ${bps}, payout_hold_days = ${input.payoutHoldDays}, updated_at = now() WHERE id = ${input.sellerId}`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'seller.terms', 'seller', ${input.sellerId}, ${JSON.stringify({ commissionBps: bps, payoutHoldDays: input.payoutHoldDays })}::jsonb)`);
  });
}

/**
 * verify / reject / suspend / reinstate. Suspending pauses the shop's active
 * listings so nothing new sells; orders already paid still ship and pay out.
 */
export async function setSellerStatus(adminId: string, sellerId: string, action: "verify" | "reject" | "suspend" | "reinstate"): Promise<number> {
  const to = { verify: "verified", reject: "rejected", suspend: "suspended", reinstate: "verified" }[action];
  return db.transaction(async (tx) => {
    const [s] = await tx.execute<{ id: string }>(sql`UPDATE sellers SET verification_status = ${to}, updated_at = now() WHERE id = ${sellerId} RETURNING id`);
    if (!s) return 0;
    let paused = 0;
    if (action === "suspend" || action === "reject") {
      paused = (await tx.execute(sql`UPDATE listings SET status = 'paused', updated_at = now() WHERE seller_id = ${sellerId} AND status = 'active' RETURNING id`)).length;
    }
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', ${`seller.${action}`}, 'seller', ${sellerId}, ${JSON.stringify({ pausedListings: paused })}::jsonb)`);
    return paused;
  });
}
