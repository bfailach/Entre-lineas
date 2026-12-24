import { config } from "dotenv";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Next's cache only exists inside the framework; here every read goes to the database.
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, revalidateTag: () => {}, updateTag: () => {}, refresh: () => {} }));

config({ path: ".env.local", quiet: true });
const url = process.env.DATABASE_URL;

/**
 * Orders, payments and stock against a real Postgres (migrated and seeded).
 * Each test makes its own shops, buyers and listings, so they can share the
 * database with the end-to-end tests.
 */
describe.skipIf(!url)("orders and payments (needs the seeded database)", async () => {
  if (!url) return;
  const { sql } = await import("drizzle-orm");
  const { db } = await import("@/db");
  const { placeOrder, settlePayment, expireStaleOrders, abandonOrder, CheckoutError } = await import("@/lib/commerce/orders");
  const { getCartQuote } = await import("@/lib/commerce/cart");
  const { updateListing } = await import("@/lib/commerce/seller");
  const { markRefunded, pendingRefunds } = await import("@/lib/admin/refunds");
  const { setSellerStatus } = await import("@/lib/admin/sellers");
  const { saveReview } = await import("@/lib/reader/reviews");
  const { decide } = await import("@/lib/admin/moderation");

  const run = Date.now().toString(36);
  let n = 0;
  let editions: string[] = [];
  const one = async <T extends Record<string, unknown>>(q: ReturnType<typeof sql>) => (await db.execute<T>(q))[0]!;

  async function shop(status = "verified", bps = 1000) {
    const id = `${run}-${++n}`;
    return (await one<{ id: string }>(sql`INSERT INTO sellers (kind, slug, display_name, city, verification_status, commission_bps)
      VALUES ('bookshop', ${`t-${id}`}, ${`Shop ${id}`}, 'Bogotá', ${status}, ${bps}) RETURNING id`)).id;
  }
  async function listing(sellerId: string, o: { stock?: number; condition?: string; price?: number } = {}) {
    return (await one<{ id: string }>(sql`INSERT INTO listings (edition_id, seller_id, condition, price_minor, stock, handling_days, status)
      VALUES (${editions[n++ % editions.length]}, ${sellerId}, ${o.condition ?? "new"}, ${o.price ?? 4_000_000}, ${o.stock ?? 1}, 1, 'active') RETURNING id`)).id;
  }
  async function buyer() {
    const id = `t-${run}-${++n}`;
    await db.execute(sql`INSERT INTO users (id, name, email) VALUES (${id}, 'Test Buyer', ${`${id}@example.test`})`);
    const a = await one<{ id: string }>(sql`INSERT INTO addresses (user_id, recipient_name, street_ciphertext, phone_ciphertext, city, postal_code)
      VALUES (${id}, 'Test Buyer', 'x', 'x', 'Bogotá', '110111') RETURNING id`);
    return { id, addressId: a.id };
  }
  type Buyer = Awaited<ReturnType<typeof buyer>>;
  async function fillCart(b: Buyer, lines: [string, number][]) {
    const c = await one<{ id: string }>(sql`INSERT INTO carts (user_id) VALUES (${b.id}) ON CONFLICT (user_id) DO UPDATE SET updated_at = now() RETURNING id`);
    for (const [l, qty] of lines) await db.execute(sql`INSERT INTO cart_items (cart_id, listing_id, qty) VALUES (${c.id}, ${l}, ${qty})`);
  }
  async function order(b: Buyer, lines: [string, number][]) {
    await fillCart(b, lines);
    const quote = await getCartQuote(b.id, "Bogotá");
    return placeOrder({ userId: b.id, addressId: b.addressId, provider: "test", method: "card", locale: "en", expectedTotalMinor: quote.totalMinor });
  }
  const event = (paymentId: string, amountMinor: number, status: "approved" | "declined" | "pending", extra: object = {}) =>
    settlePayment({ provider: "test", paymentId, providerRef: `ref-${run}-${++n}`, status, providerStatus: status.toUpperCase(), amountMinor, currency: "COP", eventId: `ev-${run}-${++n}`, ...extra });
  const stockOf = (id: string) => one<{ stock: number; status: string }>(sql`SELECT stock, status::text AS status FROM listings WHERE id = ${id}`);
  const orderStatus = async (id: string) => (await one<{ s: string }>(sql`SELECT status::text AS s FROM orders WHERE id = ${id}`)).s;
  const refundsOf = (paymentId: string) => db.execute<{ id: string; amount: number; reason: string; status: string }>(sql`SELECT id, amount_minor::float8 AS amount, reason, status::text AS status FROM refunds WHERE payment_id = ${paymentId}`);
  const expireNow = (orderId: string) => db.execute(sql`UPDATE orders SET expires_at = now() - interval '1 minute' WHERE id = ${orderId}`);

  beforeAll(async () => {
    editions = (await db.execute<{ id: string }>(sql`SELECT id FROM editions ORDER BY slug LIMIT 12`)).map((r) => r.id);
    expect(editions.length, "run npm run db:seed first").toBeGreaterThan(3);
  });
  afterAll(async () => {
    // Nothing of this run stays for sale.
    await db.execute(sql`UPDATE listings SET status = 'removed' WHERE seller_id IN (SELECT id FROM sellers WHERE slug LIKE ${`t-${run}-%`})`);
    await (db as unknown as { $client: { end(): Promise<void> } }).$client.end();
  });

  it("sells the last copy once when several readers check out together", async () => {
    const book = await listing(await shop(), { stock: 2 });
    const buyers = await Promise.all(Array.from({ length: 6 }, buyer));
    const results = await Promise.allSettled(buyers.map((b) => order(b, [[book, 1]])));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(CheckoutError);
    expect(await stockOf(book)).toEqual({ stock: 0, status: "sold_out" });
  });

  it("survives checkouts, payments and expiries of the same books at once, without losing a copy", async () => {
    const s = await shop();
    const books = await Promise.all([1, 2, 3].map(() => listing(s, { stock: 40 })));
    const work = Array.from({ length: 16 }, async (_, i) => {
      const lines = (i % 2 ? books : [...books].reverse()).map((b) => [b, 1] as [string, number]);
      const o = await order(await buyer(), lines);
      if (i % 3 === 0) return event(o.paymentId, o.quote.totalMinor, "approved");
      if (i % 3 === 1) return event(o.paymentId, o.quote.totalMinor, "declined");
      await expireNow(o.orderId);
      await expireStaleOrders();
    });
    const failed = (await Promise.allSettled(work)).filter((r) => r.status === "rejected");
    expect(failed).toEqual([]);
    while (await expireStaleOrders());
    const paid = Array.from({ length: 16 }, (_, i) => i).filter((i) => i % 3 === 0).length;
    for (const b of books) expect((await stockOf(b)).stock).toBe(40 - paid);
  });

  it("splits an order between sellers, with a balanced ledger", async () => {
    const [a, b] = [await shop("verified", 1000), await shop("verified", 1250)];
    const o = await order(await buyer(), [[await listing(a, { stock: 3, price: 3_990_000 }), 2], [await listing(b, { price: 5_550_000 }), 1]]);
    expect(await event(o.paymentId, o.quote.totalMinor, "approved")).toBe("paid");

    const payouts = await db.execute<{ seller_id: string; gross: number; commission: number; net: number }>(sql`
      SELECT p.seller_id, p.gross_minor::float8 AS gross, p.commission_minor::float8 AS commission, p.net_minor::float8 AS net
      FROM payouts p JOIN order_packages op ON op.id = p.package_id WHERE op.order_id = ${o.orderId}`);
    expect(payouts).toHaveLength(2);
    for (const p of payouts) expect(p.gross).toBe(p.commission + p.net);
    expect(payouts.reduce((x, p) => x + p.gross, 0) + o.quote.shippingMinor).toBe(o.quote.totalMinor);

    const l = await one<{ debit: number; credit: number }>(sql`SELECT
      sum(amount_minor) FILTER (WHERE direction = 'debit')::float8 AS debit, sum(amount_minor) FILTER (WHERE direction = 'credit')::float8 AS credit
      FROM ledger_entries WHERE order_id = ${o.orderId}`);
    expect(l).toEqual({ debit: o.quote.totalMinor, credit: o.quote.totalMinor });
  });

  it("applies a payment once, however often and in whatever order the provider notifies", async () => {
    const book = await listing(await shop(), { stock: 5 });
    const o = await order(await buyer(), [[book, 1]]);
    const total = o.quote.totalMinor;
    const same = { eventId: `same-${run}`, providerRef: `good-${run}` };
    const results = await Promise.all(Array.from({ length: 8 }, () => event(o.paymentId, total, "approved", same)));
    expect(results.filter((r) => r === "paid")).toHaveLength(1);
    expect(results.filter((r) => r === "duplicate")).toHaveLength(7);

    // Late and out of order: nothing changes, not even which transaction paid.
    expect(await event(o.paymentId, total, "pending")).toBe("duplicate");
    expect(await event(o.paymentId, total, "declined")).toBe("duplicate");
    expect(await orderStatus(o.orderId)).toBe("paid");
    expect(await one(sql`SELECT provider_ref, provider_status, status::text AS status FROM payments WHERE id = ${o.paymentId}`)).toEqual({ provider_ref: `good-${run}`, provider_status: "APPROVED", status: "captured" });
    expect((await stockOf(book)).stock).toBe(4);
    expect(await db.execute(sql`SELECT 1 FROM payouts p JOIN order_packages op ON op.id = p.package_id WHERE op.order_id = ${o.orderId}`)).toHaveLength(1);
  });

  it("asks for a refund when the money arrives after the hold ran out", async () => {
    const book = await listing(await shop(), { stock: 1 });
    const o = await order(await buyer(), [[book, 1]]);
    await expireNow(o.orderId);
    await expireStaleOrders();
    expect(await orderStatus(o.orderId)).toBe("cancelled");
    expect(await stockOf(book)).toEqual({ stock: 1, status: "active" });

    expect(await event(o.paymentId, o.quote.totalMinor, "approved")).toBe("late");
    expect(await orderStatus(o.orderId)).toBe("cancelled");
    expect((await stockOf(book)).stock).toBe(1);
    const [r] = await refundsOf(o.paymentId);
    expect(r).toMatchObject({ amount: o.quote.totalMinor, reason: "paid_after_cancellation", status: "requested" });

    // The team makes it at the provider and records it once.
    const admin = (await buyer()).id;
    expect((await pendingRefunds(1000)).map((x) => x.id)).toContain(r.id);
    await expect(markRefunded(admin, r.id, "!")).rejects.toThrow("reference");
    await markRefunded(admin, r.id, "RF-123");
    await expect(markRefunded(admin, r.id, "RF-123")).rejects.toThrow("none");
    expect((await one<{ s: string }>(sql`SELECT status::text AS s FROM payments WHERE id = ${o.paymentId}`)).s).toBe("refunded");
    const l = await db.execute<{ account: string; bal: number }>(sql`SELECT account, sum(CASE direction WHEN 'debit' THEN amount_minor ELSE -amount_minor END)::float8 AS bal
      FROM ledger_entries WHERE order_id = ${o.orderId} GROUP BY account`);
    for (const x of l) expect(x.bal, x.account).toBe(0);
  });

  it("asks for a refund when a declined buyer pays on a second attempt", async () => {
    const o = await order(await buyer(), [[await listing(await shop()), 1]]);
    expect(await event(o.paymentId, o.quote.totalMinor, "declined")).toBe("cancelled");
    expect(await event(o.paymentId, o.quote.totalMinor, "approved")).toBe("late");
    expect(await refundsOf(o.paymentId)).toHaveLength(1);
  });

  it("never delivers for the wrong amount, and doesn't lose track of that money", async () => {
    const o = await order(await buyer(), [[await listing(await shop()), 1]]);
    expect(await event(o.paymentId, 100, "approved")).toBe("mismatch");
    expect(await orderStatus(o.orderId)).toBe("pending_payment");
    expect(await refundsOf(o.paymentId)).toMatchObject([{ amount: 100, reason: "amount_mismatch" }]);
    expect(await event(o.paymentId, o.quote.totalMinor, "approved", { currency: "USD" })).toBe("mismatch");
  });

  it("ignores payments it doesn't know or from another provider, and records a reversal", async () => {
    const o = await order(await buyer(), [[await listing(await shop()), 1]]);
    expect(await event("00000000-0000-4000-8000-000000000000", 1, "approved")).toBe("ignored");
    expect(await event("not-an-id", 1, "approved")).toBe("ignored");
    expect(await event(o.paymentId, o.quote.totalMinor, "approved", { provider: "wompi" })).toBe("ignored");
    expect(await event(o.paymentId, o.quote.totalMinor, "approved")).toBe("paid");
    expect(await event(o.paymentId, o.quote.totalMinor, "declined", { providerStatus: "charged_back" })).toBe("duplicate");
    expect(await db.execute(sql`SELECT 1 FROM audit_log WHERE action = 'payment.reversed_at_provider' AND subject_id = ${o.paymentId}`)).toHaveLength(1);
  });

  it("puts the cart back when the payment page can't be opened, only for its owner", async () => {
    const book = await listing(await shop(), { stock: 3 });
    const [b, other] = [await buyer(), await buyer()];
    const o = await order(b, [[book, 2]]);
    await abandonOrder(other.id, o.orderId);
    expect(await orderStatus(o.orderId)).toBe("pending_payment");
    await abandonOrder(b.id, o.orderId);
    expect(await orderStatus(o.orderId)).toBe("cancelled");
    expect((await stockOf(book)).stock).toBe(3);
    expect((await getCartQuote(b.id, "Bogotá")).itemCount).toBe(2);
  });

  it("refuses someone else's address and a price the reader didn't see", async () => {
    const [b, other] = [await buyer(), await buyer()];
    const book = await listing(await shop());
    await fillCart(b, [[book, 1]]);
    const total = (await getCartQuote(b.id, "Bogotá")).totalMinor;
    const base = { userId: b.id, provider: "test" as const, method: "card", locale: "en" };
    await expect(placeOrder({ ...base, addressId: other.addressId, expectedTotalMinor: total })).rejects.toThrow("address");
    await expect(placeOrder({ ...base, addressId: b.addressId, expectedTotalMinor: total - 1 })).rejects.toThrow("changed");
    expect((await stockOf(book)).stock).toBe(1);
  });

  it("stops selling for a suspended shop, also books that come back from an unpaid order", async () => {
    const admin = (await buyer()).id;
    const s = await shop();
    const [held, paused] = [await listing(s), await listing(s)];
    const b = await buyer();
    const o = await order(b, [[held, 1]]);
    await setSellerStatus(admin, s, "suspend");
    await expireNow(o.orderId);
    await expireStaleOrders();
    expect(await stockOf(held)).toEqual({ stock: 1, status: "paused" });

    await db.execute(sql`UPDATE listings SET status = 'active' WHERE id = ${paused}`);
    const b2 = await buyer();
    await fillCart(b2, [[paused, 1]]);
    expect((await getCartQuote(b2.id, "Bogotá")).hasUnavailable).toBe(true);
  });

  it("keeps sales made while the seller had the form open", async () => {
    const s = await shop();
    const book = await listing(s, { stock: 5 });
    await order(await buyer(), [[book, 2]]);
    const edit = { listingId: book, priceMinor: 4_500_000, status: "active" as const };
    await updateListing((await buyer()).id, s, { ...edit, stock: 5, seenStock: 5 }); // only the price was changed
    expect((await stockOf(book)).stock).toBe(3);
    await updateListing((await buyer()).id, s, { ...edit, stock: 13, seenStock: 3 });
    expect((await stockOf(book)).stock).toBe(13);
    expect(await updateListing((await buyer()).id, await shop(), { ...edit, stock: 1, seenStock: 1 })).toBe("notFound");
  });

  it("doesn't sell the same used copy twice", async () => {
    const s = await shop();
    const used = await listing(s, { condition: "good" });
    const o = await order(await buyer(), [[used, 1]]);
    const again = { listingId: used, priceMinor: 4_000_000, stock: 1, seenStock: 0, status: "active" as const };
    expect(await updateListing((await buyer()).id, s, again)).toBe("usedSold");
    await event(o.paymentId, o.quote.totalMinor, "approved");
    expect(await updateListing((await buyer()).id, s, again)).toBe("usedSold");
    expect((await stockOf(used)).stock).toBe(0);
  });

  it("doesn't let an author put a hidden review back up", async () => {
    const [author, admin] = [(await buyer()).id, (await buyer()).id];
    const edition = editions[0];
    const review = { rating: 1, title: "", body: "call me at 300 123 4567", language: "en" as const };
    expect(await saveReview(author, edition, review)).toBe("pending");
    const r = await one<{ id: string }>(sql`SELECT id FROM reviews WHERE user_id = ${author}`);
    await decide(admin, "review", r.id, "hide", "");
    expect(await saveReview(author, edition, { ...review, body: "harmless words" })).toBe("pending");
    await decide(admin, "review", r.id, "hide", "");
  });
}, 60_000);

vi.setConfig({ testTimeout: 60_000 });
