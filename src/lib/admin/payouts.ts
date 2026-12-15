import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { enqueueEmail } from "@/lib/email/outbox";
import { appUrl } from "@/lib/payments/config";

export type PayoutFilter = "due" | "scheduled" | "held" | "paid" | "failed";

export type AdminPayout = {
  id: string;
  sellerId: string;
  sellerName: string;
  payoutAccount: string | null;
  orderNumber: string;
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
  status: string;
  releaseAfter: string | null;
  providerRef: string | null;
  updatedAt: string;
};

export async function adminPayouts(filter: PayoutFilter): Promise<AdminPayout[]> {
  const where =
    filter === "due" ? sql`p.status = 'scheduled' AND p.release_after <= now()`
    : filter === "scheduled" ? sql`p.status = 'scheduled' AND p.release_after > now()`
    : sql`p.status = ${filter}`;
  const rows = await db.execute<{
    id: string; seller_id: string; seller_name: string; account: string | null; number: string; gross: number; commission: number; net: number;
    status: string; release_after: string | null; provider_ref: string | null; updated_at: string;
  }>(sql`
    SELECT p.id, p.seller_id, s.display_name AS seller_name, s.payout_account_ref AS account, o.number,
      p.gross_minor::float8 AS gross, p.commission_minor::float8 AS commission, p.net_minor::float8 AS net,
      p.status::text AS status, p.release_after::text, p.provider_ref, p.updated_at::text
    FROM payouts p JOIN sellers s ON s.id = p.seller_id JOIN order_packages op ON op.id = p.package_id JOIN orders o ON o.id = op.order_id
    WHERE ${where}
    ORDER BY s.display_name, p.release_after NULLS LAST, o.number
    LIMIT 300`);
  return rows.map((r) => ({
    id: r.id,
    sellerId: r.seller_id,
    sellerName: r.seller_name,
    payoutAccount: r.account,
    orderNumber: r.number,
    grossMinor: Number(r.gross),
    commissionMinor: Number(r.commission),
    netMinor: Number(r.net),
    status: r.status,
    releaseAfter: r.release_after,
    providerRef: r.provider_ref,
    updatedAt: r.updated_at,
  }));
}

export class PayoutError extends Error {
  constructor(public code: "none" | "reference") {
    super(code);
  }
}

/**
 * Records transfers made outside the app (bank transfer until automatic
 * disbursement is connected). Only due payouts move. Each seller's batch is
 * one balanced ledger transaction: their payable goes down, PSP clearing pays out.
 */
export async function markPaid(adminId: string, payoutIds: string[], reference: string): Promise<{ paid: number; sellers: number; netMinor: number }> {
  const ref = reference.trim();
  if (!/^[\w./:-]{3,80}$/.test(ref)) throw new PayoutError("reference");
  return db.transaction(async (tx) => {
    type Due = { id: string; seller_id: string; net: number; currency: string; order_id: string; number: string };
    const due = await tx.execute<Due>(sql`
      SELECT p.id, p.seller_id, p.net_minor::float8 AS net, p.currency, op.order_id, o.number
      FROM payouts p JOIN order_packages op ON op.id = p.package_id JOIN orders o ON o.id = op.order_id
      WHERE p.id IN (${sql.join(payoutIds.map((id) => sql`${id}::uuid`), sql`, `)})
        AND p.status = 'scheduled' AND p.release_after <= now()
      ORDER BY p.id FOR UPDATE OF p`);
    if (due.length === 0) throw new PayoutError("none");

    const bySeller = new Map<string, Due[]>();
    for (const p of due) bySeller.set(p.seller_id, [...(bySeller.get(p.seller_id) ?? []), p]);
    let total = 0;
    for (const [sellerId, rows] of bySeller) {
      const txnId = randomUUID();
      const values = rows
        .filter((p) => p.net > 0)
        .flatMap((p) => [
          sql`(${txnId}, ${`seller:${sellerId}:payable`}, 'debit', ${p.net}, ${p.currency}, ${p.order_id}, ${`payout ${p.id} · ${ref}`})`,
          sql`(${txnId}, 'platform:psp_clearing', 'credit', ${p.net}, ${p.currency}, ${p.order_id}, ${`payout ${p.id} · ${ref}`})`,
        ]);
      if (values.length) {
        await tx.execute(sql`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency, order_id, memo) VALUES ${sql.join(values, sql`, `)}`);
      }
      const net = rows.reduce((a, p) => a + Number(p.net), 0);
      total += net;
      const contacts = await tx.execute<{ email: string; locale: string; name: string }>(sql`
        SELECT u.email, u.locale, s.display_name AS name FROM seller_members sm JOIN users u ON u.id = sm.user_id JOIN sellers s ON s.id = sm.seller_id
        WHERE sm.seller_id = ${sellerId} AND sm.role = 'owner'`);
      for (const c of contacts) {
        await enqueueEmail(tx, c.email, "seller_payout", c.locale, {
          sellerName: c.name,
          netMinor: net,
          currency: rows[0].currency,
          orders: rows.map((r) => r.number),
          reference: ref,
          panelUrl: `${appUrl()}/${c.locale}/sell/payouts`,
        });
      }
    }
    await tx.execute(sql`UPDATE payouts SET status = 'paid', provider_ref = ${ref}, updated_at = now()
      WHERE id IN (${sql.join(due.map((p) => sql`${p.id}::uuid`), sql`, `)})`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'payout.paid', 'payout_batch', ${ref}, ${JSON.stringify({ payouts: due.map((p) => p.id), netMinor: total })}::jsonb)`);
    return { paid: due.length, sellers: bySeller.size, netMinor: total };
  });
}

/** A transfer bounced: the payout waits as failed until it is retried. Nothing was booked, so the ledger is untouched. */
export async function markFailed(adminId: string, payoutId: string, reason: string) {
  await db.transaction(async (tx) => {
    const [p] = await tx.execute<{ id: string }>(sql`
      UPDATE payouts SET status = 'failed', provider_ref = ${reason.trim().slice(0, 80) || null}, updated_at = now()
      WHERE id = ${payoutId} AND status = 'scheduled' RETURNING id`);
    if (!p) throw new PayoutError("none");
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'payout.failed', 'payout', ${payoutId}, ${JSON.stringify({ reason })}::jsonb)`);
  });
}

export async function retryPayout(adminId: string, payoutId: string) {
  await db.transaction(async (tx) => {
    const [p] = await tx.execute<{ id: string }>(sql`
      UPDATE payouts SET status = 'scheduled', release_after = LEAST(COALESCE(release_after, now()), now()), updated_at = now()
      WHERE id = ${payoutId} AND status = 'failed' RETURNING id`);
    if (!p) throw new PayoutError("none");
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id) VALUES (${adminId}, 'admin', 'payout.retry', 'payout', ${payoutId})`);
  });
}
