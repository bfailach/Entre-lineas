import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { expireStaleOrders } from "@/lib/commerce/orders";
import { deliverQueuedEmails } from "@/lib/email/outbox";

/**
 * Housekeeping, run every few minutes by the host's scheduler with
 * "Authorization: Bearer $CRON_SECRET": cancels unpaid orders past their
 * stock hold and retries queued emails.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const expired = await expireStaleOrders();
  if (expired > 0) revalidateTag("catalog", "max");
  const emails = await deliverQueuedEmails(50);
  return Response.json({ expired, emails });
}
