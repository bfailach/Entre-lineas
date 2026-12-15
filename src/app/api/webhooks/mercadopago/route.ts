import { afterOrderChange } from "@/lib/commerce/after-commit";
import { settlePayment } from "@/lib/commerce/orders";
import { fetchMercadoPagoPayment, verifyMercadoPagoSignature } from "@/lib/payments/mercadopago";

/** Mercado Pago notifications. The signature is checked, then the payment is read back from the API. */
export async function POST(req: Request) {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return new Response("Not configured", { status: 404 });
  const url = new URL(req.url);
  const dataId = url.searchParams.get("data.id");
  const type = url.searchParams.get("type") ?? url.searchParams.get("topic");
  const ok = verifyMercadoPagoSignature({
    signature: req.headers.get("x-signature"),
    requestId: req.headers.get("x-request-id"),
    dataId,
    secret,
  });
  if (!ok) return new Response("Invalid signature", { status: 401 });
  if (type !== "payment" || !dataId) return Response.json({ result: "ignored" });
  const outcome = await fetchMercadoPagoPayment(dataId);
  if (!outcome) return new Response("Unknown payment", { status: 404 });
  const result = await settlePayment(outcome);
  if (result === "paid" || result === "cancelled") afterOrderChange();
  return Response.json({ result });
}
