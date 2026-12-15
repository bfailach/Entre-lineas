export type PromotionLike = {
  discountType: "percent" | "fixed";
  discountValue: number;
  scope: "all" | "new" | "used" | "category" | "seller" | "edition";
  scopeRef: string | null;
  startsAt: Date;
  endsAt: Date;
};

export type OfferLike = {
  priceMinor: number;
  condition: string;
  sellerId: string;
  editionId: string;
  categorySlugs?: string[];
};

export function promotionApplies(p: PromotionLike, o: OfferLike, now: Date): boolean {
  if (now < p.startsAt || now >= p.endsAt) return false;
  switch (p.scope) {
    case "all":
      return true;
    case "new":
      return o.condition === "new";
    case "used":
      return o.condition !== "new";
    case "seller":
      return p.scopeRef === o.sellerId;
    case "edition":
      return p.scopeRef === o.editionId;
    case "category":
      return !!p.scopeRef && (o.categorySlugs ?? []).includes(p.scopeRef);
  }
}

/** Discount in minor units, rounded down to a whole peso and never above the price. */
export function discountFor(p: PromotionLike, priceMinor: number): number {
  const raw = p.discountType === "percent" ? (priceMinor * p.discountValue) / 100 : p.discountValue;
  const wholePeso = Math.floor(raw / 100) * 100;
  return Math.max(0, Math.min(priceMinor, wholePeso));
}

/** Picks the single best promotion for an offer; promotions do not stack. */
export function bestPrice<P extends PromotionLike>(
  offer: OfferLike,
  promotions: P[],
  now = new Date(),
): { priceMinor: number; discountMinor: number; promotion: P | null } {
  let best: P | null = null;
  let bestDiscount = 0;
  for (const p of promotions) {
    if (!promotionApplies(p, offer, now)) continue;
    const d = discountFor(p, offer.priceMinor);
    if (d > bestDiscount) {
      best = p;
      bestDiscount = d;
    }
  }
  return { priceMinor: offer.priceMinor - bestDiscount, discountMinor: bestDiscount, promotion: best };
}
