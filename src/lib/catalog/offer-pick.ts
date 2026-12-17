/**
 * Which copy a book page opens on. A link from somewhere that was about one copy carries it:
 * ?offer=<listing id> for that exact listing, ?pick=notes for the annotated copy with the most
 * readers, ?pick=used for the first used copy. Without one the page opens on the first offer.
 */
export type OfferPick = "notes" | "used";

export function bookHref(slug: string, pick?: OfferPick | null, offer?: string | null) {
  if (offer) return { pathname: `/books/${slug}`, query: { offer } };
  if (pick) return { pathname: `/books/${slug}`, query: { pick } };
  return `/books/${slug}`;
}

export function initialOffer(offers: { id: string; isUsed: boolean; readers: number }[], search: { offer?: string | string[]; pick?: string | string[] }): number {
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const offer = one(search.offer);
  const pick = one(search.pick);
  if (offer) {
    const i = offers.findIndex((o) => o.id === offer);
    if (i >= 0) return i;
  }
  if (pick === "notes") {
    let best = -1;
    offers.forEach((o, i) => {
      if (o.readers > 0 && (best < 0 || o.readers > offers[best]!.readers)) best = i;
    });
    if (best >= 0) return best;
  }
  if (pick === "notes" || pick === "used") {
    const i = offers.findIndex((o) => o.isUsed);
    if (i >= 0) return i;
  }
  return 0;
}

/** The one copy a book card's Add to cart and Buy now act on. */
export type CardOffer = {
  id: string;
  priceMinor: number;
  condition: "new" | "like_new" | "very_good" | "good" | "acceptable";
  readers: number;
};
