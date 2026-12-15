import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} })); // pure helpers only: no database in unit tests
import { renderEmail } from "@/lib/email/templates";
import { needsModeration } from "@/lib/reader/reviews";
import { ruleMet, type ReaderStats } from "@/lib/reader/stamps";

const stats = (over: Partial<ReaderStats> = {}): ReaderStats => ({
  orders: 0,
  books: 0,
  used: 0,
  withNotes: 0,
  maxByAuthor: 0,
  cities: 0,
  reviews: 0,
  notesWritten: 0,
  byCategory: {},
  promotionStampIds: [],
  ...over,
});

describe("stamp rules", () => {
  it("awards the first-order stamp after one paid order", () => {
    expect(ruleMet({ type: "first_order" }, "s", stats())).toBe(false);
    expect(ruleMet({ type: "first_order" }, "s", stats({ orders: 1 }))).toBe(true);
  });

  it("counts thresholds inclusively", () => {
    expect(ruleMet({ type: "used_count", count: 3 }, "s", stats({ used: 2 }))).toBe(false);
    expect(ruleMet({ type: "used_count", count: 3 }, "s", stats({ used: 3 }))).toBe(true);
    expect(ruleMet({ type: "author_count", count: 3 }, "s", stats({ maxByAuthor: 3 }))).toBe(true);
    expect(ruleMet({ type: "cities", count: 3 }, "s", stats({ cities: 2 }))).toBe(false);
  });

  it("checks categories by slug", () => {
    const rule = { type: "category", slug: "poetry", count: 2 } as const;
    expect(ruleMet(rule, "s", stats({ byCategory: { novel: 5 } }))).toBe(false);
    expect(ruleMet(rule, "s", stats({ byCategory: { poetry: 2 } }))).toBe(true);
  });

  it("gives a promotion stamp only for the promotion that carries it", () => {
    expect(ruleMet({ type: "promotion" }, "fair", stats({ promotionStampIds: ["other"] }))).toBe(false);
    expect(ruleMet({ type: "promotion" }, "fair", stats({ promotionStampIds: ["fair"] }))).toBe(true);
  });

  it("tracks reviews, notes written and copies with notes separately", () => {
    expect(ruleMet({ type: "review" }, "s", stats({ notesWritten: 4 }))).toBe(false);
    expect(ruleMet({ type: "note" }, "s", stats({ notesWritten: 1 }))).toBe(true);
    expect(ruleMet({ type: "marginalia" }, "s", stats({ withNotes: 1 }))).toBe(true);
  });
});

describe("moderation", () => {
  it("holds links, emails and phone numbers", () => {
    expect(needsModeration("Read it at https://example.com")).toBe(true);
    expect(needsModeration("see www.example.com")).toBe(true);
    expect(needsModeration("write me: lector@example.com")).toBe(true);
    expect(needsModeration("call +57 300 555 0101")).toBe(true);
  });

  it("publishes ordinary reviews, page numbers and years", () => {
    expect(needsModeration("Loved it. Page 212 made me cry, like in 1998.")).toBe(false);
    expect(needsModeration("5 stars, 3 days to read")).toBe(false);
  });
});

describe("price alert email", () => {
  const payload = { name: "Ana", title: "La casa de arena", priceMinor: 3_170_000, currency: "COP", condition: "good", sellerName: "Valen Lee", bookUrl: "https://entrelineas.co/en/books/la-casa-de-arena" };

  it("renders in English and Spanish with the translated condition", () => {
    const en = renderEmail("price_alert", "en", payload);
    expect(en.subject).toContain("La casa de arena");
    expect(en.text).toContain("Good");
    expect(en.text).toContain(payload.bookUrl);
    const es = renderEmail("price_alert", "es", payload);
    expect(es.html).toContain('lang="es"');
    expect(es.text).toContain("Bueno");
  });

  it("escapes names in the HTML", () => {
    const r = renderEmail("price_alert", "en", { ...payload, name: "<b>Ana</b>" });
    expect(r.html).not.toContain("<b>Ana</b>");
    expect(r.html).toContain("&lt;b&gt;Ana&lt;/b&gt;");
  });
});
