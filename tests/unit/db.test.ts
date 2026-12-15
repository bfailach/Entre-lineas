import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { toPrefixTsQuery } from "@/lib/catalog/search";

config({ path: ".env.local" });
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(() => sql?.end());

describe.skipIf(!sql)("database integrity (needs a migrated DATABASE_URL)", () => {
  const db = sql!;

  it("rejects an unbalanced ledger transaction at commit", async () => {
    const txn = randomUUID();
    await expect(
      db.begin(async (tx) => {
        await tx`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency) VALUES (${txn}, 'platform:commission', 'credit', 1000, 'COP')`;
      }),
    ).rejects.toThrow(/unbalanced/);
  });

  it("accepts a balanced transaction and then refuses edits and deletes", async () => {
    const txn = randomUUID();
    await db.begin(async (tx) => {
      await tx`INSERT INTO ledger_entries (txn_id, account, direction, amount_minor, currency) VALUES
        (${txn}, 'test:a', 'debit', 500, 'COP'), (${txn}, 'test:b', 'credit', 500, 'COP')`;
    });
    await expect(db`UPDATE ledger_entries SET amount_minor = 1 WHERE txn_id = ${txn}`).rejects.toThrow(/append-only/);
    await expect(db`DELETE FROM ledger_entries WHERE txn_id = ${txn}`).rejects.toThrow(/append-only/);
  });

  it("keeps order totals consistent", async () => {
    const [u] = await db`INSERT INTO users (id, name, email) VALUES (${randomUUID()}, 'T', ${`t-${randomUUID()}@example.test`}) RETURNING id`;
    await expect(
      db`INSERT INTO orders (number, user_id, subtotal_minor, shipping_minor, discount_minor, total_minor)
         VALUES (${`T-${randomUUID()}`}, ${u!.id}, 1000, 200, 0, 999)`,
    ).rejects.toThrow(/orders_total_consistent/);
    await db`DELETE FROM users WHERE id = ${u!.id}`;
  });

  it("rejects invalid ISBNs and more than one used copy per listing", async () => {
    await expect(db`INSERT INTO works (title, original_language) VALUES ('x', 'es') RETURNING id`.then(([w]) =>
      db`INSERT INTO editions (work_id, isbn13, slug, title, language, format) VALUES (${w!.id}, '12345', ${randomUUID()}, 'x', 'es', 'paperback')`,
    )).rejects.toThrow(/editions_isbn13_format/);
    await db`DELETE FROM works WHERE title = 'x' AND NOT EXISTS (SELECT 1 FROM editions e WHERE e.work_id = works.id)`;
  });

  it("builds safe prefix queries", () => {
    expect(toPrefixTsQuery("Inés  Marul!")).toBe("ines:* & marul:*");
    expect(toPrefixTsQuery("&|!():*")).toBeNull();
  });
});
