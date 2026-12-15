import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {} })); // pure helpers only

import { bogotaEndExclusive, bogotaStart, promotionInput } from "@/lib/admin/promotions";
import { nextOccurrence, suggestedWindow } from "@/lib/admin/special-days";
import { renderEmail } from "@/lib/email/templates";

describe("special days", () => {
  const dec15 = new Date("2026-12-15T15:00:00Z");

  it("finds this year's date, or next year's once it has passed", () => {
    expect(nextOccurrence({ month: 12, day: 25, onDate: null }, dec15)).toBe("2026-12-25");
    expect(nextOccurrence({ month: 4, day: 23, onDate: null }, dec15)).toBe("2027-04-23");
  });

  it("counts today, in Bogotá time", () => {
    // 02:00 UTC on Dec 16 is still Dec 15 in Bogotá.
    expect(nextOccurrence({ month: 12, day: 15, onDate: null }, new Date("2026-12-16T02:00:00Z"))).toBe("2026-12-15");
  });

  it("drops one-off dates once they're over", () => {
    expect(nextOccurrence({ month: null, day: null, onDate: "2027-05-09" }, dec15)).toBe("2027-05-09");
    expect(nextOccurrence({ month: null, day: null, onDate: "2026-11-27" }, dec15)).toBeNull();
  });

  it("suggests a window that ends on the day", () => {
    expect(suggestedWindow("2027-04-23")).toEqual({ start: "2027-04-20", end: "2027-04-23" });
    expect(suggestedWindow("2027-03-01", 2)).toEqual({ start: "2027-02-27", end: "2027-03-01" });
  });
});

describe("promotion builder input", () => {
  const ok = { nameEn: "Christmas", nameEs: "Navidad", startDate: "2026-12-20", endDate: "2026-12-25", discountType: "percent", discountValue: "15", scope: "all" };

  it("accepts a plain promotion and fills defaults", () => {
    const r = promotionInput.parse(ok);
    expect(r.discountValue).toBe(15);
    expect(r.stamp).toBe("");
    expect(r.scopeRef).toBe("");
  });

  it("rejects an end before the start", () => {
    const r = promotionInput.safeParse({ ...ok, endDate: "2026-12-19" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toBe("endBeforeStart");
  });

  it("keeps percents between 1 and 90, and lets fixed amounts be larger", () => {
    expect(promotionInput.safeParse({ ...ok, discountValue: "95" }).success).toBe(false);
    expect(promotionInput.safeParse({ ...ok, discountType: "fixed", discountValue: "5000" }).success).toBe(true);
  });

  it("needs a target for category, seller and book promotions", () => {
    expect(promotionInput.safeParse({ ...ok, scope: "category" }).success).toBe(false);
    expect(promotionInput.safeParse({ ...ok, scope: "category", scopeRef: "poetry" }).success).toBe(true);
  });

  it("runs whole Bogotá days", () => {
    expect(bogotaStart("2026-12-20")).toBe("2026-12-20T05:00:00.000Z");
    expect(bogotaEndExclusive("2026-12-25")).toBe("2026-12-26T05:00:00.000Z");
  });
});

describe("payout email", () => {
  it("lists the orders and the reference in both languages", () => {
    const p = { sellerName: "Casa Tinta", netMinor: 12_345_600, currency: "COP", orders: ["EL-261215-AAAAAA", "EL-261215-BBBBBB"], reference: "TRF-001", panelUrl: "https://x.test/es/sell/payouts" };
    const en = renderEmail("seller_payout", "en", p);
    expect(en.subject).toContain("123,456");
    expect(en.text).toContain("EL-261215-BBBBBB");
    expect(en.text).toContain("TRF-001");
    expect(renderEmail("seller_payout", "es", p).text).toContain("2 pedidos");
  });
});
