import { estimateArrival } from "@/lib/eta";

export type OccasionOffer = { slug: string; handlingDays: number; city: string };

/** True when at least one book's fastest copy, ordered now, may reach the buyer's city after the day (YYYY-MM-DD). */
export function mayArriveLate(offers: OccasionOffer[], buyerCity: string, date: string, now: Date): boolean {
  const soonest = new Map<string, string>();
  for (const o of offers) {
    const { to } = estimateArrival({ handlingDays: o.handlingDays, sellerCity: o.city, buyerCity, now });
    if (to < (soonest.get(o.slug) ?? "9999")) soonest.set(o.slug, to);
  }
  return [...soonest.values()].some((to) => to > date);
}
