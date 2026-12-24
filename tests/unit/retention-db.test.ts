import { config } from "dotenv";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

config({ path: ".env.local", quiet: true });
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("deleting old assistant conversations (needs the database)", async () => {
  if (!url) return;
  const { sql } = await import("drizzle-orm");
  const { db } = await import("@/db");
  const { deleteOldConversations } = await import("@/lib/support/retention");
  const mark = `retention-${Date.now()}`;

  const add = async (name: string, days: number, handedOff = false) => {
    await db.execute(sql`INSERT INTO bot_conversations (locale, handed_off, updated_at, messages)
      VALUES ('en', ${handedOff}, now() - make_interval(days => ${days}::int), ${JSON.stringify([{ role: "user", text: `${mark} ${name}` }])}::jsonb)`);
  };
  const left = async () =>
    (await db.execute<{ t: string }>(sql`SELECT messages->0->>'text' AS t FROM bot_conversations WHERE messages->0->>'text' LIKE ${`${mark}%`} ORDER BY t`)).map((r) => r.t.replace(`${mark} `, ""));

  beforeEach(() => vi.stubEnv("SUPPORT_RETENTION_DAYS", ""));
  afterEach(async () => {
    vi.unstubAllEnvs();
    await db.execute(sql`DELETE FROM bot_conversations WHERE messages->0->>'text' LIKE ${`${mark}%`}`);
  });

  it("deletes those past the period and keeps recent ones and those waiting for a person", async () => {
    await add("recent", 89);
    await add("old", 91);
    await add("waiting", 400, true);
    expect(await deleteOldConversations()).toBeGreaterThanOrEqual(1);
    expect(await left()).toEqual(["recent", "waiting"]);
  });

  it("follows the configured period", async () => {
    await add("a week", 8);
    await add("yesterday", 1);
    vi.stubEnv("SUPPORT_RETENTION_DAYS", "7");
    await deleteOldConversations();
    expect(await left()).toEqual(["yesterday"]);
  });
});
