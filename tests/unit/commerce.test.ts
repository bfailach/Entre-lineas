import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildQuote, commissionFor, orderNumber, SHIPPING_RATES, shippingFor, type QuoteLine, type QuotePromotion } from "@/lib/commerce/quote";
import { renderEmail } from "@/lib/email/templates";
import { toMinor } from "@/lib/money";
import { verifyMercadoPagoSignature } from "@/lib/payments/mercadopago";
import { verifyWompiEvent, wompiIntegrity } from "@/lib/payments/wompi";

const now = new Date("2026-12-15T15:00:00Z"); // Tuesday 10 am in Bogotá

const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({
  listingId: "11111111-1111-4111-8111-111111111111",
  editionId: "e1",
  editionSlug: "book",
  title: "Book",
  coverStyle: "blue",
  condition: "new",
  priceMinor: toMinor(50_000),
  currency: "COP",
  qty: 1,
  stock: 5,
  status: "active",
  handlingDays: 2,
  categorySlugs: [],
  sellerId: "s1",
  sellerName: "Shop One",
  sellerCity: "Bogotá",
  ...over,
});

const fair: QuotePromotion = {
  id: "p1",
  nameEn: "Winter Reading Fair",
  nameEs: "Feria",
  discountType: "percent",
  discountValue: 20,
  scope: "used",
  scopeRef: null,
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2026-12-24T05:00:00Z"),
};

describe("shipping", () => {
  it("charges by distance and ships big packages free", () => {
    expect(shippingFor("Bogotá", "bogota", toMinor(10_000))).toBe(SHIPPING_RATES.sameCity);
    expect(shippingFor("Medellín", "Bogotá", toMinor(10_000))).toBe(SHIPPING_RATES.mainCities);
    expect(shippingFor("Medellín", "Leticia", toMinor(10_000))).toBe(SHIPPING_RATES.national);
    expect(shippingFor("Medellín", "Leticia", SHIPPING_RATES.freeOver)).toBe(0);
  });
});

describe("quote", () => {
  it("makes one package per seller with its own shipping and arrival", () => {
    const q = buildQuote(
      [line(), line({ listingId: "b", sellerId: "s2", sellerName: "Shop Two", sellerCity: "Medellín", condition: "good", priceMinor: toMinor(30_000), stock: 1 })],
      [fair],
      "Bogotá",
      now,
    );
    expect(q.packages).toHaveLength(2);
    const [one, two] = q.packages;
    expect(one.shippingMinor).toBe(SHIPPING_RATES.sameCity);
    expect(two.discountMinor).toBe(toMinor(6_000)); // 20% off used only
    expect(two.shippingMinor).toBe(SHIPPING_RATES.mainCities);
    expect(one.eta && two.eta).toBeTruthy();
    expect(q.totalMinor).toBe(q.subtotalMinor - q.discountMinor + q.shippingMinor);
    expect(q.hasUnavailable).toBe(false);
  });

  it("never sells more than the stock and flags what is gone", () => {
    const q = buildQuote([line({ qty: 4, stock: 2 }), line({ listingId: "c", status: "sold_out", stock: 0 })], [], "Bogotá", now);
    const [a, b] = q.packages[0].lines;
    expect(a.buyQty).toBe(2);
    expect(b.buyQty).toBe(0);
    expect(q.itemCount).toBe(2);
    expect(q.hasUnavailable).toBe(true);
  });

  it("leaves shipping out until there is an address", () => {
    const q = buildQuote([line()], [], null, now);
    expect(q.shippingMinor).toBe(0);
    expect(q.packages[0].eta).toBeNull();
  });
});

describe("commission and order numbers", () => {
  it("rounds commission to whole pesos and keeps the split exact", () => {
    const { commissionMinor, netMinor } = commissionFor(toMinor(31_237), 1200);
    expect(commissionMinor % 100).toBe(0);
    expect(commissionMinor + netMinor).toBe(toMinor(31_237));
  });
  it("formats order numbers with the Bogotá date", () => {
    expect(orderNumber(new Date("2026-12-16T02:00:00Z"), () => 0)).toBe("EL-261215-AAAAAA");
  });
});

describe("wompi", () => {
  it("signs checkout the documented way", () => {
    const expected = createHash("sha256").update("ref1" + "4490000" + "COP" + "secret").digest("hex");
    expect(wompiIntegrity("ref1", 4490000, "COP", "secret")).toBe(expected);
  });

  const event = (secret: string, status = "APPROVED") => {
    const tx = { id: "1234-1610641025-49201", amount_in_cents: 4490000, reference: "22222222-2222-4222-8222-222222222222", currency: "COP", status, payment_method_type: "NEQUI" };
    const timestamp = 1530291411;
    const checksum = createHash("sha256").update(`${tx.id}${tx.status}${tx.amount_in_cents}${timestamp}${secret}`).digest("hex");
    return { event: "transaction.updated", data: { transaction: tx }, signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum }, timestamp };
  };

  it("accepts a correctly signed event and maps it", () => {
    const out = verifyWompiEvent(event("evsecret"), null, "evsecret");
    expect(out).toMatchObject({ provider: "wompi", status: "approved", amountMinor: 4490000, paymentId: "22222222-2222-4222-8222-222222222222" });
  });
  it("rejects a forged or tampered event", () => {
    expect(verifyWompiEvent(event("other"), null, "evsecret")).toBeNull();
    const e = event("evsecret");
    e.data.transaction.amount_in_cents = 100;
    expect(verifyWompiEvent(e, null, "evsecret")).toBeNull();
  });
  it("needs the id, the status and the amount to be covered by the checksum", () => {
    const e = event("evsecret");
    const tx = e.data.transaction;
    e.signature.properties = ["transaction.id", "transaction.status"];
    e.signature.checksum = createHash("sha256").update(`${tx.id}${tx.status}${e.timestamp}evsecret`).digest("hex");
    expect(verifyWompiEvent(e, null, "evsecret")).toBeNull();
    for (const bad of [null, "x", {}, { signature: {} }, { signature: { properties: "transaction.id" }, timestamp: 1 }]) expect(verifyWompiEvent(bad, null, "evsecret")).toBeNull();
  });
  it("treats declined and voided as declined", () => {
    expect(verifyWompiEvent(event("s", "DECLINED"), null, "s")?.status).toBe("declined");
    expect(verifyWompiEvent(event("s", "VOIDED"), null, "s")?.status).toBe("declined");
  });
});

describe("mercado pago", () => {
  it("verifies x-signature over the documented manifest", () => {
    const ts = "1742505638683";
    const v1 = createHmac("sha256", "whsec").update(`id:123456;request-id:req-1;ts:${ts};`).digest("hex");
    expect(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret: "whsec" })).toBe(true);
    expect(verifyMercadoPagoSignature({ signature: `ts=${ts},v1=${v1}`, requestId: "req-2", dataId: "123456", secret: "whsec" })).toBe(false);
    expect(verifyMercadoPagoSignature({ signature: null, requestId: "req-1", dataId: "123456", secret: "whsec" })).toBe(false);
  });
});

describe("emails", () => {
  const payload = {
    name: "Ana <script>",
    orderNumber: "EL-261215-AAAAAA",
    totalMinor: toMinor(58_000),
    currency: "COP",
    orderUrl: "https://example.test/en/account/orders/EL-261215-AAAAAA",
    packages: [{ sellerName: "Shop One", etaFrom: "2026-12-17", etaTo: "2026-12-18", items: [{ title: "Book", qty: 1 }] }],
  };
  it("renders in both languages and escapes user text", () => {
    const en = renderEmail("order_confirmation", "en", payload);
    const es = renderEmail("order_confirmation", "es", payload);
    expect(en.subject).toContain("EL-261215-AAAAAA");
    expect(es.subject).toMatch(/pedido/i);
    expect(en.html).not.toContain("<script>");
    expect(en.html).toContain("&lt;script&gt;");
    expect(en.text).toContain("$58,000");
  });
});
