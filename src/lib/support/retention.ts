import { sql } from "drizzle-orm";
import { db } from "@/db";
import { retentionDays } from "./retention-days";

/**
 * Deletes the assistant conversations whose last message is older than the
 * retention period. One where the reader is still waiting for a person stays
 * until an admin marks it answered; the period then starts from that moment.
 */
export async function deleteOldConversations(): Promise<number> {
  const gone = await db.execute(sql`
    DELETE FROM bot_conversations
    WHERE updated_at < now() - make_interval(days => ${retentionDays()}::int) AND NOT handed_off
    RETURNING id`);
  return gone.length;
}
