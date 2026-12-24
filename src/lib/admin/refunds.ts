import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { PayoutError } from "./payouts";

export type AdminRefund = {
  id: string;
  orderNumber: string;
  buyerEmail: string;
  amountMinor: number;
  currency: string;
  reason: string;
  provider: string;
  /** The payment to refund, as the provider knows it. */
  providerRef: string | null;
  createdAt: string;
};

/** Refunds someone still has to make at the payment provider, oldest first. */
export async function pendingRefunds(limit = 100): Promise<AdminRefund[]> {
  const rows = await db.execute<{ id: string; number: string; email: string; amount: number; currency: string; reason: string; provider: string; provider_ref: string | null; created_at: string }>(sql`
    SELECT r.id, o.number, u.email, r.amount_minor::float8 AS amount, p.currency, r.reason, p.provider::text AS provider, p.provider_ref, r.created_at::text
    FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = o.user_id
    WHERE r.status = 'requested' ORDER BY r.created_at LIMIT ${limit}`);
  return rows.map((r) => ({ id: r.id, orderNumber: r.number, buyerEmail: r.email, amountMinor: Number(r.amount), currency: r.currency, reason: r.reason, provider: r.provider, providerRef: r.provider_ref, createdAt: r.created_at }));
}

/**
 * Records a refund already made in the provider's dashboard. The app doesn't
 * move the money itself: it closes the request and balances the ledger.
 */
export async function markRefunded(adminId: string, refundId: string, reference: string): Promise<void> {
  const ref = reference.trim();
  if (!/^[\w./:-]{3,80}$/.test(ref)) throw new PayoutError("reference");
  await db.transaction(async (tx) => {
    const [r] = await tx.execute<{ id: string; payment_id: string; amount: number; currency: string; order_id: string }>(sql`
      SELECT r.id, r.payment_id, r.amount_minor::float8 AS amount, p.currency, p.order_id
      FROM refunds r JOIN payments p ON p.id = r.payment_id
      WHERE r.id = ${refundId} AND r.status = 'requested' FOR UPDATE OF r, p`);
    if (!r) throw new PayoutError("none");
    await tx.execute(sql`UPDATE refunds SET status = 'completed', provider_ref = ${ref}, updated_at = now() WHERE id = ${r.id}`);
    await tx.execute(sql`UPDATE payments SET status = 'refunded', updated_at = now() WHERE id = ${r.payment_id} AND status = 'captured'`);
    const txnId = randomUUID();
    const memo = `refund ${r.id} · ${ref}`;
    await tx.execute(sql`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency, order_id, memo) VALUES
      (${txnId}, 'platform:refunds_payable', 'debit', ${r.amount}, ${r.currency}, ${r.order_id}, ${memo}),
      (${txnId}, 'platform:psp_clearing', 'credit', ${r.amount}, ${r.currency}, ${r.order_id}, ${memo})`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'refund.completed', 'refund', ${r.id}, ${JSON.stringify({ reference: ref, amount: r.amount })}::jsonb)`);
  });
}
