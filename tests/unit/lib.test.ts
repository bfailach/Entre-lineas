import { describe, expect, it } from "vitest";
import { estimateArrival, transitDays } from "@/lib/eta";
import { formatMoney, toMinor } from "@/lib/money";
import { bestPrice, discountFor, type PromotionLike } from "@/lib/pricing";
import { foldText, isValidIsbn13, isbn13CheckDigit, slugify } from "@/lib/text";

describe("money", () => {
  it("formats COP without decimals in both locales", () => {
    expect(formatMoney(toMinor(58000), "COP", "en")).toBe("$58,000");
    expect(formatMoney(toMinor(58000), "COP", "es").replace(/\s/g, " ")).toBe("$ 58.000");
  });
});

describe("pricing", () => {
  const fair: PromotionLike = {
    discountType: "percent",
    discountValue: 20,
    scope: "used",
    scopeRef: null,
    startsAt: new Date("2026-12-01T00:00:00Z"),
    endsAt: new Date("2026-12-24T05:00:00Z"),
  };
  const now = new Date("2026-12-15T12:00:00Z");
  it("applies a used-only promotion to used copies only", () => {
    const used = { priceMinor: toMinor(39000), condition: "very_good", sellerId: "s", editionId: "e" };
    expect(bestPrice(used, [fair], now).priceMinor).toBe(toMinor(31200));
    expect(bestPrice({ ...used, condition: "new" }, [fair], now).discountMinor).toBe(0);
  });
  it("ignores promotions outside their window", () => {
    const used = { priceMinor: toMinor(39000), condition: "good", sellerId: "s", editionId: "e" };
    expect(bestPrice(used, [fair], new Date("2026-12-24T06:00:00Z")).discountMinor).toBe(0);
  });
  it("never discounts below zero", () => {
    expect(discountFor({ ...fair, discountType: "fixed", discountValue: toMinor(99999) }, toMinor(10000))).toBe(toMinor(10000));
  });
});

describe("eta", () => {
  it("uses one day within a city and more across cities", () => {
    expect(transitDays("Bogotá", "bogota")).toBe(1);
    expect(transitDays("Medellín", "Bogotá")).toBe(2);
    expect(transitDays("Leticia", "Bogotá")).toBe(4);
  });
  it("ships today before the 2 pm cutoff", () => {
    // Tue 15 Dec 2026, 9:00 Bogotá
    const eta = estimateArrival({ handlingDays: 1, sellerCity: "Bogotá", buyerCity: "Bogotá", now: new Date("2026-12-15T14:00:00Z") });
    expect(eta.from).toBe("2026-12-16");
    expect(eta.minutesToCutoff).toBe(300);
  });
  it("rolls past the cutoff, Sundays and holidays", () => {
    // Thu 24 Dec 2026, 15:00 Bogotá -> ship Sat 26 (25 is a holiday), arrive Mon 28
    const eta = estimateArrival({ handlingDays: 1, sellerCity: "Bogotá", buyerCity: "Bogotá", now: new Date("2026-12-24T20:00:00Z") });
    expect(eta.from).toBe("2026-12-28");
  });
});

describe("text", () => {
  it("folds accents and builds slugs", () => {
    expect(foldText("  Inés  MARULANDA ")).toBe("ines marulanda");
    expect(slugify("La casa de arena!")).toBe("la-casa-de-arena");
  });
  it("validates ISBN-13 check digits", () => {
    expect(isValidIsbn13("9780306406157")).toBe(true);
    expect(isValidIsbn13("9780306406158")).toBe(false);
    expect(isbn13CheckDigit("978030640615")).toBe("7");
  });
});

describe("client address", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("ignores headers a client can forge unless the host is known to set them", async () => {
    const { clientIp } = await import("@/lib/client-ip");
    delete process.env.VERCEL;
    delete process.env.TRUST_CLOUDFLARE;
    expect(clientIp(h({ "cf-connecting-ip": "6.6.6.6", "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(h({ "x-real-ip": "6.6.6.6" }))).toBeNull();
    process.env.TRUST_CLOUDFLARE = "true";
    expect(clientIp(h({ "cf-connecting-ip": "5.5.5.5", "x-forwarded-for": "1.2.3.4" }))).toBe("5.5.5.5");
    delete process.env.TRUST_CLOUDFLARE;
  });
});

describe("password reset email", () => {
  it("links to the reset page in the reader's language and escapes the name", async () => {
    const { renderEmail } = await import("@/lib/email/templates");
    const url = "https://example.test/api/auth/reset-password/abc?callbackURL=%2Fes%2Fsign-in%2Freset";
    const es = renderEmail("password_reset", "es", { name: "Ana <b>", url });
    expect(es.subject).toBe("Restablece tu contraseña de Entre líneas");
    expect(es.html).toContain("Ana &lt;b&gt;");
    expect(es.html).toContain(`href="${url}"`);
    expect(renderEmail("password_reset", "en", { name: "Ana", url }).text).toContain(url);
  });
});
