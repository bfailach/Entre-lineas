import { afterOrderChange } from "@/lib/commerce/after-commit";
import { settlePayment } from "@/lib/commerce/orders";
import { verifyWompiEvent } from "@/lib/payments/wompi";

/** Wompi events. Docs: https://docs.wompi.co/en/docs/colombia/eventos/ */
export async function POST(req: Request) {
  const secret = process.env.WOMPI_EVENTS_SECRET;
  if (!secret) return new Response("Not configured", { status: 404 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const outcome = verifyWompiEvent(body, req.headers.get("x-event-checksum"), secret);
  if (!outcome) return new Response("Invalid signature", { status: 401 });
  const result = await settlePayment(outcome, body);
  if (result === "paid" || result === "cancelled") afterOrderChange();
  return Response.json({ result });
}
