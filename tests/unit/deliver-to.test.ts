import { describe, expect, it } from "vitest";
import { mayArriveLate } from "@/lib/catalog/occasion-dates";
import { parsePlace, resolvePlace } from "@/lib/commerce/place";

const A = { id: "11111111-1111-4111-8111-111111111111", city: "Bogotá", postalCode: "110231" };
const B = { id: "22222222-2222-4222-8222-222222222222", city: "Medellín", postalCode: "050022" };

describe("deliver to", () => {
  it("accepts an address id or a listed city, and nothing else", () => {
    expect(parsePlace(A.id)).toEqual({ addressId: A.id });
    expect(parsePlace("Cali")).toEqual({ city: "Cali" });
    for (const bad of [undefined, "", "Gotham", "Cali'--", "11111111"]) expect(parsePlace(bad)).toBeNull();
  });

  it("uses the chosen address, or the default one when the choice isn't the reader's", () => {
    expect(resolvePlace(B.id, [A, B])).toMatchObject({ city: "Medellín", addressId: B.id, chosen: true });
    expect(resolvePlace("33333333-3333-4333-8333-333333333333", [A, B])).toMatchObject({ addressId: A.id });
    expect(resolvePlace("Cali", [A, B])).toMatchObject({ addressId: A.id, postalCode: "110231" });
  });

  it("uses the chosen city without addresses, and Bogotá as a guess until then", () => {
    expect(resolvePlace("Cali", [])).toEqual({ city: "Cali", postalCode: null, addressId: null, chosen: true });
    expect(resolvePlace(B.id, [])).toMatchObject({ city: "Bogotá", chosen: false });
    expect(resolvePlace(null, [])).toMatchObject({ city: "Bogotá", chosen: false });
  });
});

describe("the occasion's late note", () => {
  // Wednesday January 20, 10 am in Bogotá: arrives by Friday in the same city, a week later in a small town.
  const now = new Date("2027-01-20T15:00:00Z");
  const offers = [{ slug: "a", handlingDays: 1, city: "Bogotá" }];

  it("depends on the reader's city", () => {
    expect(mayArriveLate(offers, "Bogotá", "2027-01-25", now)).toBe(false);
    expect(mayArriveLate(offers, "Leticia", "2027-01-25", now)).toBe(true);
  });

  it("counts each book's fastest copy", () => {
    expect(mayArriveLate([...offers, { slug: "a", handlingDays: 9, city: "Cali" }], "Bogotá", "2027-01-25", now)).toBe(false);
  });
});
