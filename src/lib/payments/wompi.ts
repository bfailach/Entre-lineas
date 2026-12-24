import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./config";
import type { CheckoutRequest, CheckoutSession, PaymentOutcome } from "./types";

/**
 * Wompi Web Checkout (redirect) and event verification.
 * Docs: https://docs.wompi.co/en/docs/colombia/widget-checkout-web/
 *       https://docs.wompi.co/en/docs/colombia/eventos/
 */
const CHECKOUT_URL = "https://checkout.wompi.co/p/";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Integrity signature: SHA-256 of reference + amount in cents + currency + integrity secret. */
export function wompiIntegrity(reference: string, amountInCents: number, currency: string, secret: string): string {
  return sha256(`${reference}${amountInCents}${currency}${secret}`);
}

export function wompiCheckout(req: CheckoutRequest): CheckoutSession {
  const publicKey = requireEnv("WOMPI_PUBLIC_KEY");
  const secret = requireEnv("WOMPI_INTEGRITY_SECRET");
  // Wompi takes COP in cents, which is how we store it.
  const params = new URLSearchParams({
    "public-key": publicKey,
    currency: req.currency,
    "amount-in-cents": String(req.amountMinor),
    reference: req.paymentId,
    "signature:integrity": wompiIntegrity(req.paymentId, req.amountMinor, req.currency, secret),
    "redirect-url": req.returnUrl,
    "customer-data:email": req.buyerEmail,
  });
  return { redirectUrl: `${CHECKOUT_URL}?${params}` };
}

type WompiEvent = {
  event: string;
  data: { transaction?: Record<string, unknown> };
  signature?: { properties: string[]; checksum: string };
  timestamp?: number;
};

function pick(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

const SIGNED = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];

/** Verifies the checksum and maps a transaction.updated event. Returns null when invalid or irrelevant. */
export function verifyWompiEvent(body: unknown, headerChecksum: string | null, secret: string): PaymentOutcome | null {
  const ev = body as WompiEvent;
  if (!Array.isArray(ev?.signature?.properties) || typeof ev.timestamp !== "number") return null;
  // The event says which fields its checksum covers. The ones that decide what
  // happened to the money have to be among them.
  if (!SIGNED.every((p) => ev.signature!.properties.includes(p))) return null;
  const concatenated = ev.signature.properties.map((p) => String(pick(ev.data, p) ?? "")).join("");
  const expected = sha256(`${concatenated}${ev.timestamp}${secret}`);
  const given = (headerChecksum ?? ev.signature.checksum ?? "").toLowerCase();
  if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
  if (ev.event !== "transaction.updated" || !ev.data.transaction) return null;

  const tx = ev.data.transaction;
  const status = String(tx.status ?? "");
  return {
    provider: "wompi",
    paymentId: String(tx.reference ?? ""),
    providerRef: String(tx.id ?? ""),
    status: status === "APPROVED" ? "approved" : status === "PENDING" ? "pending" : "declined",
    providerStatus: status,
    amountMinor: Number(tx.amount_in_cents ?? 0),
    currency: String(tx.currency ?? ""),
    method: tx.payment_method_type ? String(tx.payment_method_type) : undefined,
    eventId: `${tx.id}:${status}`,
  };
}
