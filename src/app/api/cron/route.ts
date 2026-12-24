import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { db } from "@/db";
import { expireStaleOrders } from "@/lib/commerce/orders";
import { deliverQueuedEmails } from "@/lib/email/outbox";
import { checkAlerts } from "@/lib/reader/alerts";
import { deleteOldConversations } from "@/lib/support/retention";

/**
 * Housekeeping, run every few minutes by the host's scheduler with
 * "Authorization: Bearer $CRON_SECRET": cancels unpaid orders past their
 * stock hold (which can put books back in stock), sends price and stock
 * alerts, retries queued emails, deletes assistant conversations past their
 * retention period, and refreshes the word list behind "Did you mean" so new
 * titles are known to it.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim(); // tolerate a stray newline from pasting
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const expired = await expireStaleOrders();
  if (expired > 0) revalidateTag("catalog", "max");
  const alerts = await checkAlerts();
  const emails = await deliverQueuedEmails(50);
  const conversations = await deleteOldConversations();
  await db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY search_lexicon`);
  return Response.json({ expired, alerts, emails, conversations });
}
