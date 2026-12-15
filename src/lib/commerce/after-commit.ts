import "server-only";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { deliverQueuedEmails } from "@/lib/email/outbox";

/**
 * Follow-up work once an order change has committed: refresh catalog stock
 * and send queued emails. Best effort; the cron route retries anything left.
 */
export function afterOrderChange() {
  revalidateTag("catalog", "max");
  after(async () => {
    try {
      await deliverQueuedEmails();
    } catch (err) {
      console.error("[email] delivery failed", err);
    }
  });
}
