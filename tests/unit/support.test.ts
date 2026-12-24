import { config } from "dotenv";
import postgres from "postgres";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} })); // pure helpers only

import { WORD_SIMILARITY } from "@/lib/catalog/fuzzy";
import { searchTokens, toPrefixTsQuery } from "@/lib/catalog/search";
import { allow } from "@/lib/support/bot";
import { detectIntent } from "@/lib/support/intents";
import { policies, policiesText } from "@/lib/support/policies";
import { retentionDays } from "@/lib/support/retention-days";

describe("search tokens", () => {
  it("folds accents and punctuation and keeps at most eight words", () => {
    expect(searchTokens("Emily Brontë, ¡Hamlet!")).toEqual(["emily", "bronte", "hamlet"]);
    expect(searchTokens("a b c d e f g h i j")).toHaveLength(8);
    expect(toPrefixTsQuery("La República")).toBe("la:* & republica:*");
    expect(toPrefixTsQuery("¿?")).toBeNull();
  });
});

describe("assistant intents", () => {
  it("finds order questions and the order number, in English and Spanish", () => {
    expect(detectIntent("Where is my order EL-261215-K7Q2MX?")).toEqual({ kind: "order", number: "EL-261215-K7Q2MX" });
    expect(detectIntent("¿Dónde está mi pedido?")).toEqual({ kind: "order", number: null });
    expect(detectIntent("el-261215-k7q2mx")).toEqual({ kind: "order", number: "EL-261215-K7Q2MX" });
  });

  it("routes policy questions to the right topic", () => {
    expect(detectIntent("How do returns work?")).toEqual({ kind: "policy", id: "returns" });
    expect(detectIntent("Quiero devolver un libro de mi pedido")).toEqual({ kind: "policy", id: "returns" });
    expect(detectIntent("How much is shipping?")).toEqual({ kind: "policy", id: "shipping" });
    expect(detectIntent("¿Puedo pagar con Nequi?")).toEqual({ kind: "policy", id: "payments" });
    expect(detectIntent("How do I sell my books?")).toEqual({ kind: "policy", id: "selling" });
  });

  it("asks for a person, recommendations and specific books", () => {
    expect(detectIntent("Can I talk to a real person?")).toEqual({ kind: "human" });
    expect(detectIntent("Quiero hablar con una persona")).toEqual({ kind: "human" });
    expect(detectIntent("Recommend me a book")).toEqual({ kind: "recommend", about: null });
    expect(detectIntent("Recomiéndame algo de poesía")).toEqual({ kind: "recommend", about: "poesia" });
    expect(detectIntent("Do you have Hamlet?")).toEqual({ kind: "find", query: "hamlet" });
    expect(detectIntent("¿Tienen el libro Don Quijote de la Mancha?")).toEqual({ kind: "find", query: "don quijote de la mancha" });
  });

  it("says hello and thanks, and gives up gracefully", () => {
    expect(detectIntent("Hola")).toEqual({ kind: "greeting" });
    expect(detectIntent("thanks!")).toEqual({ kind: "thanks" });
    expect(detectIntent("Moby Dick")).toEqual({ kind: "unknown" });
  });
});

describe("help topics", () => {
  it("has the same topics in both languages, with shipping prices from the rate table", () => {
    expect(policies("en").map((p) => p.id)).toEqual(policies("es").map((p) => p.id));
    expect(policiesText("en")).toMatch(/\$6,000/);
    expect(policiesText("es")).toMatch(/\$\s?120\.000/);
  });
});

describe("assistant rate limit", () => {
  it("allows 20 messages per address in ten minutes, then waits", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 20; i++) expect(allow("1.2.3.4", t0 + i)).toBe(true);
    expect(allow("1.2.3.4", t0 + 100)).toBe(false);
    expect(allow("5.6.7.8", t0 + 100)).toBe(true);
    expect(allow("1.2.3.4", t0 + 10 * 60_000 + 1)).toBe(true);
  });
});

config({ path: ".env.local" });
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(() => sql?.end());

describe.skipIf(!sql)("typo-tolerant search (needs the seeded database)", () => {
  const db = sql!;
  const match = (q: string) =>
    db.begin(async (tx) => {
      await tx`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY)}, true)`;
      const rows = await tx<{ title: string }[]>`SELECT title FROM editions WHERE ${q} <% search_text ORDER BY word_similarity(${q}, search_text) DESC LIMIT 1`;
      return rows[0]?.title;
    });

  it("finds books despite a slip of the keyboard", async () => {
    expect(await match("wutherng heights")).toBe("Wuthering Heights");
    expect(await match("frankenstien")).toBe("Frankenstein");
    expect(await match("pride and prejudise")).toBe("Pride and Prejudice");
  });

  it("keeps a word list of titles, authors and publishers for Did you mean", async () => {
    const words = (await db<{ word: string }[]>`SELECT word FROM search_lexicon`).map((r) => r.word);
    expect(words).toEqual(expect.arrayContaining(["heights", "shakespeare", "vertice"]));
    expect(words.some((w) => /^\d+$/.test(w))).toBe(false);
  });
});

describe("policy answers", () => {
  it("answers a price question with the paragraph that has the prices", async () => {
    const { bestParagraphs } = await import("@/lib/support/rules");
    const shipping = policies("en").find((p) => p.id === "shipping")!.paragraphs;
    expect(bestParagraphs(shipping, "How much is shipping?").join(" ")).toMatch(/ships free/);
    expect(bestParagraphs(policies("es")[0]!.paragraphs, "¿Cuánto cuesta el envío?").join(" ")).toMatch(/gratis/);
    expect(bestParagraphs(shipping, "Where do I see the tracking number?").join(" ")).toMatch(/tracking number/);
  });
});

describe("how long conversations are kept", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads whole days and falls back to 90", () => {
    for (const [value, days] of [["", 90], ["30", 30], [" 1 ", 1], ["0", 90], ["-5", 90], ["1.5", 90], ["forever", 90], ["99999", 90]] as const) {
      vi.stubEnv("SUPPORT_RETENTION_DAYS", value);
      expect(retentionDays(), value).toBe(days);
    }
  });

  it("tells readers the same number, in both languages", () => {
    vi.stubEnv("SUPPORT_RETENTION_DAYS", "45");
    expect(policiesText("en")).toContain("deleted 45 days after the last message");
    expect(policiesText("es")).toContain("se borra 45 días después del último mensaje");
  });
});
