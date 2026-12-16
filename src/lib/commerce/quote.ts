/**
 * Pure pricing for a cart: groups lines into one package per seller, applies
 * the best promotion per line (promotions never stack), adds shipping and an
 * arrival estimate per package. Used by the cart page, checkout and order
 * placement, so the price a buyer sees is the price they are charged.
 */
import { estimateArrival, normalizeCity, transitDays } from "@/lib/eta";
import { bestPrice, type PromotionLike } from "@/lib/pricing";

export type QuoteLine = {
  listingId: string;
  editionId: string;
  editionSlug: string;
  title: string;
  /** For display only: the Spanish title and the cover art, when there are. */
  titleEs?: string | null;
  coverFrontUrl?: string | null;
  authors?: string | null;
  coverStyle: string;
  condition: string;
  priceMinor: number;
  currency: string;
  qty: number;
  stock: number;
  status: string;
  handlingDays: number;
  categorySlugs: string[];
  sellerId: string;
  sellerName: string;
  sellerCity: string;
};

export type QuotePromotion = PromotionLike & { id: string; nameEn: string; nameEs: string };

export type QuotedLine = QuoteLine & {
  available: boolean;
  /** Quantity that can actually be bought now (0 when unavailable). */
  buyQty: number;
  unitDiscountMinor: number;
  promotion: QuotePromotion | null;
  lineTotalMinor: number;
};

export type QuotedPackage = {
  sellerId: string;
  sellerName: string;
  sellerCity: string;
  lines: QuotedLine[];
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  eta: { from: string; to: string } | null;
};

export type Quote = {
  currency: string;
  packages: QuotedPackage[];
  itemCount: number;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  hasUnavailable: boolean;
};

/** COP, in minor units (centavos). */
export const SHIPPING_RATES = {
  sameCity: 6_000_00,
  mainCities: 9_000_00,
  national: 14_000_00,
  /** A package at or over this (after discounts) ships free. */
  freeOver: 120_000_00,
} as const;

export function shippingFor(sellerCity: string, buyerCity: string, packageNetMinor: number): number {
  if (packageNetMinor >= SHIPPING_RATES.freeOver) return 0;
  if (normalizeCity(sellerCity) === normalizeCity(buyerCity)) return SHIPPING_RATES.sameCity;
  return transitDays(sellerCity, buyerCity) <= 2 ? SHIPPING_RATES.mainCities : SHIPPING_RATES.national;
}

export function buildQuote(
  lines: QuoteLine[],
  promotions: QuotePromotion[],
  buyerCity: string | null,
  now = new Date(),
): Quote {
  const bySeller = new Map<string, QuotedPackage>();
  for (const line of lines) {
    const available = line.status === "active" && line.stock > 0;
    const buyQty = available ? Math.min(line.qty, line.stock) : 0;
    const best = bestPrice(
      { priceMinor: line.priceMinor, condition: line.condition, sellerId: line.sellerId, editionId: line.editionId, categorySlugs: line.categorySlugs },
      promotions,
      now,
    );
    const quoted: QuotedLine = {
      ...line,
      available,
      buyQty,
      unitDiscountMinor: best.discountMinor,
      promotion: best.promotion,
      lineTotalMinor: best.priceMinor * buyQty,
    };
    let pkg = bySeller.get(line.sellerId);
    if (!pkg) {
      pkg = {
        sellerId: line.sellerId,
        sellerName: line.sellerName,
        sellerCity: line.sellerCity,
        lines: [],
        subtotalMinor: 0,
        discountMinor: 0,
        shippingMinor: 0,
        totalMinor: 0,
        eta: null,
      };
      bySeller.set(line.sellerId, pkg);
    }
    pkg.lines.push(quoted);
    pkg.subtotalMinor += line.priceMinor * buyQty;
    pkg.discountMinor += best.discountMinor * buyQty;
  }

  const packages = [...bySeller.values()];
  for (const pkg of packages) {
    const net = pkg.subtotalMinor - pkg.discountMinor;
    const buyable = pkg.lines.some((l) => l.buyQty > 0);
    pkg.shippingMinor = buyable && buyerCity ? shippingFor(pkg.sellerCity, buyerCity, net) : 0;
    pkg.totalMinor = net + pkg.shippingMinor;
    if (buyable && buyerCity) {
      const handling = Math.max(...pkg.lines.filter((l) => l.buyQty > 0).map((l) => l.handlingDays));
      const eta = estimateArrival({ handlingDays: handling, sellerCity: pkg.sellerCity, buyerCity, now });
      pkg.eta = { from: eta.from, to: eta.to };
    }
  }

  const sum = (f: (p: QuotedPackage) => number) => packages.reduce((a, p) => a + f(p), 0);
  return {
    currency: lines[0]?.currency ?? "COP",
    packages,
    itemCount: packages.reduce((a, p) => a + p.lines.reduce((b, l) => b + l.buyQty, 0), 0),
    subtotalMinor: sum((p) => p.subtotalMinor),
    discountMinor: sum((p) => p.discountMinor),
    shippingMinor: sum((p) => p.shippingMinor),
    totalMinor: sum((p) => p.totalMinor),
    hasUnavailable: lines.some((l) => !(l.status === "active" && l.stock >= l.qty)),
  };
}

/** Split an amount into the seller's net and the platform commission. */
export function commissionFor(grossMinor: number, bps: number): { commissionMinor: number; netMinor: number } {
  const commissionMinor = Math.round((grossMinor * bps) / 10_000 / 100) * 100;
  return { commissionMinor, netMinor: grossMinor - commissionMinor };
}

/** Human order number, e.g. EL-261215-K7Q2MX. */
export function orderNumber(now = new Date(), rand: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const d = new Date(now.getTime() - 5 * 3600_000).toISOString().slice(2, 10).replaceAll("-", "");
  let tail = "";
  for (let i = 0; i < 6; i++) tail += alphabet[Math.floor(rand() * alphabet.length)];
  return `EL-${d}-${tail}`;
}
