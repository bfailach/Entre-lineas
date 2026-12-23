import "server-only";
import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { currentOccasion } from "@/lib/admin/special-days";
import { estimateArrival } from "@/lib/eta";
import { editionCards, type EditionCard } from "./book";
import { fillShelf } from "./shelves";

/** Books the occasion panel has room for; the rest are on its "see all" page. */
const OCCASION_SHOWN = 4;
const BEST_SHOWN = 5;

export type HomeOccasion = {
  slug: string;
  nameEn: string;
  nameEs: string;
  date: string;
  books: EditionCard[];
  /** True when at least one of these books, ordered now, may arrive after the day. */
  mayArriveLate: boolean;
};

export type Home = {
  occasion: HomeOccasion | null;
  /** "sales": copies sold in the last 30 days. "ratings": too few titles sold, so the best rated instead. */
  best: { by: "sales" | "ratings"; books: EditionCard[] };
  newest: EditionCard[];
  withNotes: EditionCard[];
};

const forSale = sql`EXISTS (SELECT 1 FROM listings l JOIN sellers s ON s.id = l.seller_id
  WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified')`;

async function getOccasion(now: Date): Promise<HomeOccasion | null> {
  const days = await db.execute<{ id: string; slug: string; name_en: string; name_es: string; month: number | null; day: number | null; on_date: string | null }>(sql`
    SELECT d.id, d.slug, d.name_en, d.name_es, d.month, d.day, d.on_date::text FROM special_days d
    WHERE EXISTS (SELECT 1 FROM occasion_picks op JOIN editions e ON e.id = op.edition_id WHERE op.special_day_id = d.id AND ${forSale})`);
  const day = currentOccasion(days.map((d) => ({ ...d, onDate: d.on_date })), now);
  if (!day) return null;
  const position = sql`(SELECT op.position FROM occasion_picks op WHERE op.special_day_id = ${day.id} AND op.edition_id = e.id)`;
  const books = await editionCards(sql`${position} IS NOT NULL AND ${forSale}`, OCCASION_SHOWN, sql`${position}, e.title`);

  // The panel must not suggest a gift gets there in time when it won't.
  const slugs = sql.join(books.map((b) => sql`${b.slug}`), sql`, `);
  const offers = await db.execute<{ slug: string; handling_days: number; city: string }>(sql`
    SELECT e.slug, l.handling_days, s.city FROM listings l JOIN editions e ON e.id = l.edition_id JOIN sellers s ON s.id = l.seller_id
    WHERE e.slug IN (${slugs}) AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified'`);
  const soonest = new Map<string, string>();
  for (const o of offers) {
    const { to } = estimateArrival({ handlingDays: o.handling_days, sellerCity: o.city, buyerCity: "Bogotá", now });
    if (to < (soonest.get(o.slug) ?? "9999")) soonest.set(o.slug, to);
  }
  return { slug: day.slug, nameEn: day.name_en, nameEs: day.name_es, date: day.date, books, mayArriveLate: [...soonest.values()].some((to) => to > day.date) };
}

async function getBest(): Promise<Home["best"]> {
  const sold = await db.execute<{ id: string }>(sql`
    SELECT e.id FROM orders o
    JOIN order_packages op ON op.order_id = o.id JOIN order_items oi ON oi.package_id = op.id
    JOIN listings sl ON sl.id = oi.listing_id JOIN editions e ON e.id = sl.edition_id
    WHERE o.status IN ('paid', 'partially_shipped', 'shipped', 'delivered')
      AND COALESCE(o.placed_at, o.created_at) > now() - interval '30 days' AND ${forSale}
    GROUP BY e.id ORDER BY sum(oi.qty) DESC, e.rating_count DESC, e.id LIMIT ${BEST_SHOWN}`);
  if (sold.length === BEST_SHOWN) {
    const ids = sql.join(sold.map((r) => sql`${r.id}::uuid`), sql`, `);
    return { by: "sales", books: await editionCards(sql`e.id IN (${ids})`, BEST_SHOWN, sql`array_position(ARRAY[${ids}], e.id)`) };
  }
  // Pulled toward 4 stars until a book has a fair number of ratings, so one 5-star vote can't win.
  return { by: "ratings", books: await editionCards(sql`${forSale} AND e.rating_count > 0`, 24, sql`(e.rating_avg * e.rating_count + 4 * 50) / (e.rating_count + 50) DESC, e.rating_count DESC`) };
}

/** Everything on the home page that is the same for every reader. Each book shows once where the catalog is big enough. */
export async function getHome(): Promise<Home> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  const [occasion, best, newest, withNotes] = await Promise.all([
    getOccasion(new Date()),
    getBest(),
    editionCards(sql`TRUE`, 32, sql`e.published_on DESC NULLS LAST`),
    editionCards(
      sql`EXISTS (SELECT 1 FROM listings l JOIN copies c ON c.listing_id = l.id JOIN margin_notes mn ON mn.copy_id = c.id
        WHERE l.edition_id = e.id AND l.status = 'active' AND mn.moderation_status = 'approved' AND mn.visibility = 'public')`,
      32,
      undefined,
      "notes",
    ),
  ]);
  const shown = new Set((occasion?.books ?? []).map((b) => b.workId));
  const take = (books: EditionCard[]) => {
    for (const b of books) shown.add(b.workId);
    return books;
  };
  // A real sales ranking is shown as it is, so it goes first; ratings can skip a book that is
  // already on the page. Notes come before the other two because fewer books qualify for them.
  if (best.by === "sales") take(best.books);
  const notes = take(fillShelf(withNotes, shown, [8, 6]));
  const bestBooks = best.by === "sales" ? best.books : take(fillShelf(best.books, shown, [BEST_SHOWN]));
  return { occasion, best: { by: best.by, books: bestBooks }, withNotes: notes, newest: fillShelf(newest, shown, [8, 6]) };
}
