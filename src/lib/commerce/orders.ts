import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, ledgerEntries, orderItems, orderPackages, orders, payments, payouts, trackingEvents, webhookEvents } from "@/db/schema";
import { enqueueEmail } from "@/lib/email/outbox";
import { appUrl, type PaymentOutcome, type ProviderId } from "@/lib/payments";
import { createSlip } from "@/lib/reader/receipts";
import { awardStamps } from "@/lib/reader/stamps";
import { getCartLines, promotionsForQuote } from "./cart";
import { buildQuote, commissionFor, orderNumber, type Quote } from "./quote";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How long stock is held for an unpaid order. */
export const HOLD_MINUTES = 30;

export class CheckoutError extends Error {
  constructor(public code: "empty" | "unavailable" | "changed" | "address") {
    super(code);
  }
}

/**
 * Turns the reader's cart into an order in one transaction: locks the
 * listings, re-prices from the database, holds stock, creates one package per
 * seller and a pending payment, and empties the cart. If anything changed
 * since the reader looked (stock or price), nothing is written.
 */
export async function placeOrder(opts: {
  userId: string;
  addressId: string;
  provider: ProviderId;
  method: string;
  locale: string;
  /** Total the reader saw on the checkout page. */
  expectedTotalMinor: number;
}): Promise<{ orderId: string; orderNumber: string; paymentId: string; quote: Quote }> {
  const promos = await promotionsForQuote({ fresh: true }); // the cached banner may lag behind a changed promotion
  return db.transaction(async (tx) => {
    const [address] = await tx.execute<{ id: string; city: string }>(sql`
      SELECT id, city FROM addresses WHERE id = ${opts.addressId} AND user_id = ${opts.userId}`);
    if (!address) throw new CheckoutError("address");

    // Lock the reader's listings in a stable order so concurrent checkouts can't oversell.
    await tx.execute(sql`
      SELECT l.id FROM listings l
      JOIN cart_items ci ON ci.listing_id = l.id JOIN carts c ON c.id = ci.cart_id
      WHERE c.user_id = ${opts.userId} ORDER BY l.id FOR UPDATE OF l`);
    const lines = await getCartLines(opts.userId, tx);
    if (lines.length === 0) throw new CheckoutError("empty");
    const quote = buildQuote(lines, promos, address.city);
    if (quote.hasUnavailable) throw new CheckoutError("unavailable");
    if (quote.totalMinor !== opts.expectedTotalMinor) throw new CheckoutError("changed");

    const number = orderNumber();
    const [order] = await tx
      .insert(orders)
      .values({
        number,
        userId: opts.userId,
        shippingAddressId: address.id,
        currency: quote.currency,
        subtotalMinor: quote.subtotalMinor,
        shippingMinor: quote.shippingMinor,
        discountMinor: quote.discountMinor,
        totalMinor: quote.totalMinor,
        locale: opts.locale,
        expiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
      })
      .returning({ id: orders.id });

    for (const pkg of quote.packages) {
      const [p] = await tx
        .insert(orderPackages)
        .values({ orderId: order.id, sellerId: pkg.sellerId, etaFrom: pkg.eta?.from, etaTo: pkg.eta?.to })
        .returning({ id: orderPackages.id });
      for (const line of pkg.lines) {
        await tx.insert(orderItems).values({
          packageId: p.id,
          listingId: line.listingId,
          qty: line.buyQty,
          unitPriceMinor: line.priceMinor,
          discountMinor: line.unitDiscountMinor * line.buyQty,
          promotionId: line.promotion?.id ?? null,
          // A used listing is one physical copy; its notes travel with it.
          copyId: line.condition === "new" ? null : ((await tx.execute<{ id: string }>(sql`SELECT id FROM copies WHERE listing_id = ${line.listingId} LIMIT 1`))[0]?.id ?? null),
        });
        await tx.execute(sql`
          UPDATE listings SET stock = stock - ${line.buyQty},
            status = CASE WHEN stock - ${line.buyQty} = 0 THEN 'sold_out'::listing_status ELSE status END,
            updated_at = now()
          WHERE id = ${line.listingId}`);
      }
    }

    const [payment] = await tx
      .insert(payments)
      .values({ orderId: order.id, provider: opts.provider, method: opts.method, amountMinor: quote.totalMinor, currency: quote.currency })
      .returning({ id: payments.id });

    await tx.execute(sql`DELETE FROM cart_items WHERE cart_id = (SELECT id FROM carts WHERE user_id = ${opts.userId})`);
    await tx.insert(auditLog).values({ actorUserId: opts.userId, action: "order.place", subjectType: "order", subjectId: order.id, metadata: { number, total: quote.totalMinor } });
    return { orderId: order.id, orderNumber: number, paymentId: payment.id, quote };
  });
}

/**
 * Puts held stock back for every item of an order. The listings are locked in
 * the same order as at checkout, so the two can't deadlock. A listing of a
 * seller who is no longer verified comes back paused, not for sale.
 */
async function restock(tx: Tx, orderId: string) {
  await tx.execute(sql`
    SELECT l.id FROM listings l JOIN order_items oi ON oi.listing_id = l.id JOIN order_packages op ON op.id = oi.package_id
    WHERE op.order_id = ${orderId} ORDER BY l.id FOR UPDATE OF l`);
  await tx.execute(sql`
    UPDATE listings l SET stock = l.stock + oi.qty,
      status = CASE WHEN l.status <> 'sold_out' THEN l.status
        WHEN (SELECT verification_status FROM sellers WHERE id = l.seller_id) = 'verified' THEN 'active'::listing_status
        ELSE 'paused'::listing_status END,
      updated_at = now()
    FROM order_items oi JOIN order_packages op ON op.id = oi.package_id
    WHERE op.order_id = ${orderId} AND oi.listing_id = l.id`);
}

type OrderRow = {
  id: string;
  number: string;
  status: string;
  total_minor: number;
  currency: string;
  locale: string;
  user_id: string;
  email: string;
  name: string;
};

async function lockOrder(tx: Tx, orderId: string): Promise<OrderRow | undefined> {
  const [o] = await tx.execute<OrderRow>(sql`
    SELECT o.id, o.number, o.status::text AS status, o.total_minor::float8 AS total_minor, o.currency, o.locale, o.user_id,
      u.email, u.name
    FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ${orderId} FOR UPDATE OF o`);
  return o ? { ...o, total_minor: Number(o.total_minor) } : undefined;
}

export type SettleResult = "paid" | "cancelled" | "ignored" | "duplicate" | "mismatch" | "late";

/** Books money we received but can't keep, and leaves the refund for the team (Admin → Payouts). */
async function requestRefund(tx: Tx, order: OrderRow, paymentId: string, amountMinor: number, reason: "paid_after_cancellation" | "amount_mismatch") {
  await tx.execute(sql`INSERT INTO refunds (payment_id, amount_minor, reason) VALUES (${paymentId}, ${amountMinor}, ${reason})`);
  const txnId = randomUUID();
  await tx.insert(ledgerEntries).values([
    { txnId, account: "platform:psp_clearing", direction: "debit", amountMinor, currency: order.currency, orderId: order.id, memo: `payment ${paymentId}, ${reason}` },
    { txnId, account: "platform:refunds_payable", direction: "credit", amountMinor, currency: order.currency, orderId: order.id },
  ]);
}

/** Provider statuses that take money back after it was captured. */
const REVERSED = new Set(["refunded", "charged_back", "voided"]);

/**
 * Applies a verified payment outcome. Idempotent: a repeated or out-of-order
 * notification changes nothing. Every path is a single transaction.
 *
 * Money that arrives for an order that is already cancelled (the hold ran out,
 * or an earlier attempt was declined and the buyer tried again on the
 * provider's page) is never dropped: it is booked and a refund is requested.
 */
export async function settlePayment(outcome: PaymentOutcome, rawEvent: unknown = outcome): Promise<SettleResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(outcome.paymentId)) return "ignored";
  return db.transaction(async (tx) => {
    const fresh = await tx
      .insert(webhookEvents)
      .values({ provider: outcome.provider, eventId: outcome.eventId, payload: rawEvent as object })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.eventId });
    if (fresh.length === 0) return "duplicate";

    // The order is locked before its payment, as in expireStaleOrders.
    const [ref] = await tx.execute<{ order_id: string }>(sql`SELECT order_id FROM payments WHERE id = ${outcome.paymentId}::uuid AND provider = ${outcome.provider}`);
    if (!ref) return "ignored";
    const order = await lockOrder(tx, ref.order_id);
    if (!order) return "ignored";
    const [pay] = await tx.execute<{ id: string; status: string; amount_minor: number; currency: string }>(sql`
      SELECT id, status::text AS status, amount_minor::float8 AS amount_minor, currency FROM payments WHERE id = ${outcome.paymentId}::uuid FOR UPDATE`);

    // Captured or refunded is final. Its reference identifies the money, so a late
    // or out-of-order notification must not overwrite it.
    if (["captured", "refunded", "partially_refunded"].includes(pay.status)) {
      if (REVERSED.has(outcome.providerStatus.toLowerCase())) {
        // Refunded, voided or charged back at the provider. What to do with the order
        // and the seller's payout is a person's decision; leave a trace for them.
        await tx.insert(auditLog).values({ action: "payment.reversed_at_provider", subjectType: "payment", subjectId: pay.id, metadata: { order: order.number, providerRef: outcome.providerRef, providerStatus: outcome.providerStatus, amount: outcome.amountMinor } });
      } else if (outcome.status === "approved") {
        await tx.insert(auditLog).values({ action: "payment.second_capture", subjectType: "payment", subjectId: pay.id, metadata: { order: order.number, providerRef: outcome.providerRef, amount: outcome.amountMinor } });
      }
      return "duplicate";
    }
    // Failed or expired: only an approval still matters, because it means money came in.
    if (pay.status !== "pending" && outcome.status !== "approved") return "duplicate";

    await tx.execute(sql`UPDATE payments SET provider_ref = ${outcome.providerRef}, provider_status = ${outcome.providerStatus},
      method = COALESCE(${outcome.method ?? null}, method), updated_at = now() WHERE id = ${pay.id}`);

    if (outcome.status === "pending") return "ignored";

    if (outcome.status === "declined") {
      await tx.execute(sql`UPDATE payments SET status = 'failed' WHERE id = ${pay.id}`);
      if (order.status === "pending_payment") {
        await tx.execute(sql`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = ${order.id}`);
        await tx.execute(sql`UPDATE order_packages SET status = 'cancelled', updated_at = now() WHERE order_id = ${order.id}`);
        await restock(tx, order.id);
        await enqueueEmail(tx, order.email, "order_cancelled", order.locale, { name: order.name, orderNumber: order.number, reason: "declined", shopUrl: `${appUrl()}/${order.locale}/books` });
      }
      return "cancelled";
    }

    // Approved. The amount must match what we asked for, to the centavo.
    if (Number(pay.amount_minor) !== outcome.amountMinor || pay.currency !== outcome.currency) {
      await tx.execute(sql`UPDATE payments SET status = 'failed' WHERE id = ${pay.id}`);
      if (outcome.amountMinor > 0 && pay.currency === outcome.currency) await requestRefund(tx, order, pay.id, outcome.amountMinor, "amount_mismatch");
      await tx.insert(auditLog).values({ action: "payment.amount_mismatch", subjectType: "payment", subjectId: pay.id, metadata: { expected: pay.amount_minor, got: outcome.amountMinor, currency: outcome.currency } });
      return "mismatch";
    }

    await tx.execute(sql`UPDATE payments SET status = 'captured' WHERE id = ${pay.id}`);

    if (order.status !== "pending_payment") {
      // Paid after the hold expired: the stock may be gone, so refund in full.
      await requestRefund(tx, order, pay.id, outcome.amountMinor, "paid_after_cancellation");
      await tx.insert(auditLog).values({ action: "payment.late", subjectType: "order", subjectId: order.id, metadata: { paymentId: pay.id } });
      return "late";
    }

    await tx.execute(sql`UPDATE orders SET status = 'paid', placed_at = now(), expires_at = NULL, updated_at = now() WHERE id = ${order.id}`);
    await tx.execute(sql`UPDATE order_packages SET status = 'preparing', updated_at = now() WHERE order_id = ${order.id}`);

    // Money: escrow per package, then a balanced ledger transaction.
    const pkgs = await tx.execute<{ id: string; seller_id: string; seller_name: string; commission_bps: number; payout_hold_days: number; gross: number; items: number; eta_from: string | null; eta_to: string | null }>(sql`
      SELECT op.id, op.seller_id, s.display_name AS seller_name, s.commission_bps, s.payout_hold_days,
        op.eta_from::text AS eta_from, op.eta_to::text AS eta_to,
        COALESCE(SUM(oi.unit_price_minor * oi.qty - oi.discount_minor), 0)::float8 AS gross,
        COALESCE(SUM(oi.qty), 0)::int AS items
      FROM order_packages op JOIN sellers s ON s.id = op.seller_id
      LEFT JOIN order_items oi ON oi.package_id = op.id
      WHERE op.order_id = ${order.id} GROUP BY op.id, s.id`);
    const txnId = randomUUID();
    const [shipping] = await tx.execute<{ shipping: number }>(sql`SELECT shipping_minor::float8 AS shipping FROM orders WHERE id = ${order.id}`);
    const entries: (typeof ledgerEntries.$inferInsert)[] = [
      { txnId, account: "platform:psp_clearing", direction: "debit", amountMinor: order.total_minor, currency: order.currency, orderId: order.id, memo: `payment ${pay.id}` },
    ];
    for (const p of pkgs) {
      const gross = Number(p.gross);
      const { commissionMinor, netMinor } = commissionFor(gross, p.commission_bps);
      await tx.insert(payouts).values({ sellerId: p.seller_id, packageId: p.id, grossMinor: gross, commissionMinor, netMinor, currency: order.currency });
      if (netMinor > 0) entries.push({ txnId, account: `seller:${p.seller_id}:payable`, direction: "credit", amountMinor: netMinor, currency: order.currency, orderId: order.id });
      if (commissionMinor > 0) entries.push({ txnId, account: "platform:commission", direction: "credit", amountMinor: commissionMinor, currency: order.currency, orderId: order.id });
    }
    if (Number(shipping.shipping) > 0) entries.push({ txnId, account: "platform:shipping", direction: "credit", amountMinor: Number(shipping.shipping), currency: order.currency, orderId: order.id });
    await tx.insert(ledgerEntries).values(entries);

    // Receipts.
    const items = await tx.execute<{ package_id: string; title: string; qty: number }>(sql`
      SELECT oi.package_id, e.title, oi.qty FROM order_items oi
      JOIN order_packages op ON op.id = oi.package_id JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id
      WHERE op.order_id = ${order.id} ORDER BY e.title`);
    await enqueueEmail(tx, order.email, "order_confirmation", order.locale, {
      name: order.name,
      orderNumber: order.number,
      totalMinor: order.total_minor,
      currency: order.currency,
      orderUrl: `${appUrl()}/${order.locale}/account/orders/${order.number}`,
      packages: pkgs.map((p) => ({
        sellerName: p.seller_name,
        etaFrom: p.eta_from,
        etaTo: p.eta_to,
        items: items.filter((i) => i.package_id === p.id).map((i) => ({ title: i.title, qty: i.qty })),
      })),
    });
    const sellerContacts = await tx.execute<{ seller_id: string; email: string; locale: string }>(sql`
      SELECT sm.seller_id, u.email, u.locale FROM seller_members sm JOIN users u ON u.id = sm.user_id
      WHERE sm.seller_id IN (SELECT seller_id FROM order_packages WHERE order_id = ${order.id}) AND sm.role IN ('owner', 'manager')`);
    for (const c of sellerContacts) {
      const p = pkgs.find((x) => x.seller_id === c.seller_id)!;
      await enqueueEmail(tx, c.email, "seller_new_order", c.locale ?? "en", { sellerName: p.seller_name, orderNumber: order.number, itemCount: p.items, panelUrl: `${appUrl()}/${c.locale ?? "en"}/sell` });
    }
    // Used copies change hands (a copy row is created for listings that had none),
    // stamps are earned and the slip is printed.
    await tx.execute(sql`
      WITH need AS (
        SELECT oi.id, oi.listing_id FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN listings l ON l.id = oi.listing_id
        WHERE op.order_id = ${order.id} AND oi.copy_id IS NULL AND l.condition <> 'new'
      ), ins AS (
        INSERT INTO copies (listing_id, owner_user_id) SELECT listing_id, ${order.user_id} FROM need RETURNING id, listing_id
      )
      UPDATE order_items oi SET copy_id = ins.id FROM need JOIN ins ON ins.listing_id = need.listing_id WHERE oi.id = need.id`);
    await tx.execute(sql`UPDATE copies c SET owner_user_id = ${order.user_id} FROM order_items oi JOIN order_packages op ON op.id = oi.package_id
      WHERE op.order_id = ${order.id} AND oi.copy_id = c.id`);
    const newStamps = await awardStamps(tx, order.user_id, order.id);
    await createSlip(tx, order.id, order.user_id, newStamps);
    await tx.insert(auditLog).values({ action: "order.paid", subjectType: "order", subjectId: order.id, metadata: { paymentId: pay.id, provider: outcome.provider, stamps: newStamps.length } });
    return "paid";
  });
}

/** Cancels an order nobody paid for, frees its stock and tells the buyer (when asked to). */
async function cancelUnpaid(tx: Tx, order: OrderRow, paymentTo: "expired" | "failed", notify: boolean) {
  await tx.execute(sql`UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = ${order.id}`);
  await tx.execute(sql`UPDATE order_packages SET status = 'cancelled', updated_at = now() WHERE order_id = ${order.id}`);
  await tx.execute(sql`UPDATE payments SET status = ${paymentTo}::payment_status, updated_at = now() WHERE order_id = ${order.id} AND status = 'pending'`);
  await restock(tx, order.id);
  if (notify) await enqueueEmail(tx, order.email, "order_cancelled", order.locale, { name: order.name, orderNumber: order.number, reason: "expired", shopUrl: `${appUrl()}/${order.locale}/books` });
}

/**
 * Cancels unpaid orders whose hold has run out and puts their stock back. One
 * transaction per order: a problem with one doesn't undo the others.
 */
export async function expireStaleOrders(limit = 50): Promise<number> {
  const stale = await db.execute<{ id: string }>(sql`
    SELECT id FROM orders WHERE status = 'pending_payment' AND expires_at < now() ORDER BY expires_at LIMIT ${limit}`);
  let expired = 0;
  for (const { id } of stale) {
    try {
      const done = await db.transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (order?.status !== "pending_payment") return false; // paid or cancelled meanwhile
        await cancelUnpaid(tx, order, "expired", true);
        return true;
      });
      if (done) expired++;
    } catch (err) {
      console.error("[orders] could not expire", id, err);
    }
  }
  return expired;
}

/**
 * The payment page couldn't be opened: undo the order at once and put its
 * lines back in the cart, instead of leaving the buyer with an empty cart and
 * the stock held for half an hour.
 */
export async function abandonOrder(userId: string, orderId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!order || order.user_id !== userId || order.status !== "pending_payment") return;
    await cancelUnpaid(tx, order, "failed", false);
    await tx.execute(sql`
      INSERT INTO cart_items (cart_id, listing_id, qty)
      SELECT c.id, oi.listing_id, oi.qty FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN carts c ON c.user_id = ${userId}
      WHERE op.order_id = ${orderId}
      ON CONFLICT (cart_id, listing_id) DO NOTHING`);
    await tx.insert(auditLog).values({ actorUserId: userId, action: "order.abandon", subjectType: "order", subjectId: orderId, metadata: { reason: "payment_page_unavailable" } });
  });
}

export class ShipError extends Error {}

/** Seller marks a package shipped. Starts the payout hold clock. */
export async function shipPackage(opts: { userId: string; packageId: string; carrier: string; trackingNumber: string }) {
  return db.transaction(async (tx) => {
    const [pkg] = await tx.execute<{ id: string; order_id: string; status: string; seller_id: string; seller_name: string; payout_hold_days: number }>(sql`
      SELECT op.id, op.order_id, op.status::text AS status, op.seller_id, s.display_name AS seller_name, s.payout_hold_days
      FROM order_packages op JOIN sellers s ON s.id = op.seller_id
      JOIN seller_members sm ON sm.seller_id = op.seller_id AND sm.user_id = ${opts.userId}
      WHERE op.id = ${opts.packageId} FOR UPDATE OF op`);
    if (!pkg) throw new ShipError("not_found");
    if (pkg.status !== "preparing") throw new ShipError("not_ready");

    await tx.execute(sql`UPDATE order_packages SET status = 'shipped', carrier = ${opts.carrier}, tracking_number = ${opts.trackingNumber},
      shipped_at = now(), updated_at = now() WHERE id = ${pkg.id}`);
    await tx.insert(trackingEvents).values({ packageId: pkg.id, status: "shipped", location: null, occurredAt: new Date() });
    await tx.execute(sql`UPDATE payouts SET status = 'scheduled', release_after = now() + make_interval(days => ${pkg.payout_hold_days}), updated_at = now()
      WHERE package_id = ${pkg.id} AND status = 'held'`);
    // The order is shipped once every package has left.
    await tx.execute(sql`
      UPDATE orders o SET status = CASE
          WHEN NOT EXISTS (SELECT 1 FROM order_packages WHERE order_id = o.id AND status = 'preparing') THEN 'shipped'::order_status
          ELSE 'partially_shipped'::order_status END,
        updated_at = now()
      WHERE o.id = ${pkg.order_id}`);
    const order = (await lockOrder(tx, pkg.order_id))!;
    await enqueueEmail(tx, order.email, "package_shipped", order.locale, {
      name: order.name,
      orderNumber: order.number,
      sellerName: pkg.seller_name,
      carrier: opts.carrier,
      trackingNumber: opts.trackingNumber,
      orderUrl: `${appUrl()}/${order.locale}/account/orders/${order.number}`,
    });
    await tx.insert(auditLog).values({ actorUserId: opts.userId, action: "package.ship", subjectType: "order_package", subjectId: pkg.id, metadata: { carrier: opts.carrier } });
  });
}
