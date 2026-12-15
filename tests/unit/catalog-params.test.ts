import { describe, expect, it } from "vitest";
import { parseCatalogParams, toQuery } from "@/lib/catalog/params";

describe("catalog params", () => {
  it("drops unknown values instead of passing them to SQL", () => {
    const p = parseCatalogParams({ type: "used,'; DROP TABLE x", cond: ["good", "mint"], sort: "evil", cat: "ok-slug", page: "-3", min: "15.000" });
    expect(p.type).toEqual(["used"]);
    expect(p.cond).toEqual(["good"]);
    expect(p.sort).toBeUndefined();
    expect(p.page).toBe(1);
    expect(p.min).toBe(15000);
    expect(parseCatalogParams({ cat: "Bad Slug!" }).cat).toBeUndefined();
  });
  it("round-trips through the URL", () => {
    const p = parseCatalogParams({ q: "marulanda", type: ["new", "used"], notes: "1", view: "covers", page: "2" });
    expect(toQuery(p)).toBe("?q=marulanda&type=new%2Cused&notes=1&view=covers&page=2");
    expect(parseCatalogParams(Object.fromEntries(new URLSearchParams(toQuery(p))))).toEqual(p);
  });
});
