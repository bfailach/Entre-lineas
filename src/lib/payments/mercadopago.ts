import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { fromMinor, toMinor } from "@/lib/money";
import { requireEnv } from "./config";
import type { CheckoutRequest, CheckoutSession, PaymentOutcome } from "./types";

/**
 * Mercado Pago Checkout Pro (redirect to init_point) and webhook verification.
 * Docs: https://www.mercadopago.com.co/developers/en/docs/checkout-pro/overview
 */
const API = "https://api.mercadopago.com";

export async function mercadoPagoCheckout(req: CheckoutRequest): Promise<CheckoutSession> {
  const token = requireEnv("MERCADOPAGO_ACCESS_TOKEN");
  const res = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Idempotency-Key": req.paymentId },
    body: JSON.stringify({
      items: [{ id: req.orderNumber, title: req.title, quantity: 1, currency_id: req.currency, unit_price: fromMinor(req.amountMinor, req.currency) }],
      payer: { email: req.buyerEmail },
      external_reference: req.paymentId,
      notification_url: req.notifyUrl,
      back_urls: { success: req.returnUrl, pending: req.returnUrl, failure: req.returnUrl },
      auto_return: "approved",
    }),
  });
  if (!res.ok) throw new Error(`Mercado Pago preference failed: ${res.status}`);
  const pref = (await res.json()) as { id: string; init_point: string };
  return { redirectUrl: pref.init_point, providerRef: pref.id };
}

/**
 * x-signature is "ts=<ts>,v1=<hex>"; v1 = HMAC-SHA256(secret, "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"),
 * where data.id comes from the query string. Pairs with missing values are left out.
 */
export function verifyMercadoPagoSignature(opts: { signature: string | null; requestId: string | null; dataId: string | null; secret: string }): boolean {
  if (!opts.signature) return false;
  const parts = Object.fromEntries(opts.signature.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  let manifest = "";
  if (opts.dataId) manifest += `id:${/^[a-z0-9]+$/i.test(opts.dataId) ? opts.dataId.toLowerCase() : opts.dataId};`;
  if (opts.requestId) manifest += `request-id:${opts.requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = createHmac("sha256", opts.secret).update(manifest).digest("hex");
  const given = parts.v1.toLowerCase();
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Reads the payment from Mercado Pago's API; the notification body itself is not trusted for status. */
export async function fetchMercadoPagoPayment(id: string): Promise<PaymentOutcome | null> {
  const token = requireEnv("MERCADOPAGO_ACCESS_TOKEN");
  const res = await fetch(`${API}/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return null;
  const p = (await res.json()) as {
    id: number;
    status: string;
    external_reference: string | null;
    transaction_amount: number;
    currency_id: string;
    payment_type_id?: string;
  };
  if (!p.external_reference) return null;
  return {
    provider: "mercadopago",
    paymentId: p.external_reference,
    providerRef: String(p.id),
    status: p.status === "approved" ? "approved" : ["rejected", "cancelled", "refunded", "charged_back"].includes(p.status) ? "declined" : "pending",
    providerStatus: p.status,
    amountMinor: toMinor(p.transaction_amount, p.currency_id),
    currency: p.currency_id,
    method: p.payment_type_id,
    eventId: `${p.id}:${p.status}`,
  };
}
