import { describe, expect, it } from "vitest";
import { currentOccasion, occasionStart } from "@/lib/admin/special-days";
import { parseCatalogParams, toQuery } from "@/lib/catalog/params";
import { fillShelf } from "@/lib/catalog/shelves";

describe("the home page's occasion", () => {
  const christmas = { slug: "christmas", month: 12, day: 25, onDate: null };
  const school = { slug: "back-to-school-2027", month: null, day: null, onDate: "2027-01-25" };
  const bookDay = { slug: "world-book-day", month: 4, day: 23, onDate: null };
  const at = (iso: string) => currentOccasion([bookDay, school, christmas], new Date(iso))?.slug ?? null;

  it("shows the nearest day from 35 days before until the day itself, in Bogotá time", () => {
    expect(occasionStart("2026-12-25")).toBe("2026-11-20");
    expect(at("2026-11-19T17:00:00Z")).toBeNull();
    expect(at("2026-11-20T05:00:00Z")).toBe("christmas");
    expect(at("2026-12-23T17:00:00Z")).toBe("christmas"); // school is close too, but later
    expect(at("2026-12-26T04:59:00Z")).toBe("christmas"); // still the 25th in Bogotá
  });

  it("moves on to the next day once one is over, and shows none when nothing is near", () => {
    expect(at("2026-12-26T05:00:00Z")).toBe("back-to-school-2027");
    expect(at("2027-01-26T17:00:00Z")).toBeNull();
    expect(at("2027-04-01T17:00:00Z")).toBe("world-book-day");
  });
});

describe("home shelves", () => {
  const books = (...ids: string[]) => ids.map((workId) => ({ workId }));
  const ids = (b: { workId: string }[]) => b.map((x) => x.workId).join("");

  it("leaves out works already on the page and keeps the order", () => {
    expect(ids(fillShelf(books("a", "b", "c", "d"), new Set(["b"]), [3]))).toBe("acd");
  });

  it("takes the longest row that new books alone can fill", () => {
    expect(ids(fillShelf(books("a", "b", "c", "d", "e"), new Set(["a"]), [5, 3]))).toBe("bcd");
  });

  it("repeats books only to fill the shortest row", () => {
    expect(ids(fillShelf(books("a", "b", "c"), new Set(["a", "b"]), [4, 2]))).toBe("ac");
    expect(ids(fillShelf(books("a"), new Set(["a"]), [6]))).toBe("a");
  });

  it("shows two editions of one work once", () => {
    expect(ids(fillShelf(books("a", "a", "b"), new Set(), [3]))).toBe("ab");
  });
});

describe("catalog view of an occasion", () => {
  it("keeps a well-formed day in the URL and drops anything else", () => {
    expect(toQuery(parseCatalogParams({ day: "christmas" }))).toBe("?day=christmas");
    expect(parseCatalogParams({ day: "x' OR 1=1" }).day).toBeUndefined();
  });
});
