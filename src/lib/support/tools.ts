import "server-only";
import { sql } from "drizzle-orm";
import { editionCards, type EditionCard } from "@/lib/catalog/book";
import { foldSql } from "@/lib/catalog/fuzzy";
import { searchCatalog } from "@/lib/catalog/queries";
import { parseCatalogParams } from "@/lib/catalog/params";
import { getOrder, listOrders, type OrderDetail, type OrderListItem } from "@/lib/commerce/history";
import { picksFor } from "@/lib/reader/recommendations";

/** A book shown under a bot reply. */
export type BotCard = { slug: string; title: string; authors: string | null; priceMinor: number | null; hasUsed: boolean };
/** An order shown under a bot reply. */
export type BotOrder = { number: string; status: string; packages: { seller: string; status: string; etaFrom: string | null; etaTo: string | null; carrier: string | null; tracking: string | null }[] };

const fromEdition = (c: EditionCard): BotCard => ({ slug: c.slug, title: c.title, authors: c.authors, priceMinor: c.minPriceMinor, hasUsed: c.hasUsed });

/** Books for sale matching a query, best first. */
export async function findBooks(query: string, limit = 4): Promise<BotCard[]> {
  const result = await searchCatalog(parseCatalogParams({ q: query.slice(0, 80) }));
  return result.items.slice(0, limit).map((b) => ({ slug: b.slug, title: b.title, authors: b.authors, priceMinor: b.minPriceMinor, hasUsed: b.hasUsed }));
}

/**
 * Picks for a reader: from their purchases when signed in, otherwise the
 * best-rated books for sale, optionally in a category or about a topic.
 */
export async function recommendBooks(userId: string | null, about: string | null, limit = 4): Promise<BotCard[]> {
  if (about) {
    const like = `%${about.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const byCategory = await editionCards(
      sql`EXISTS (SELECT 1 FROM work_categories wc JOIN categories c ON c.id = wc.category_id
        WHERE wc.work_id = e.work_id AND (${foldSql(sql`c.name_en`)} LIKE ${like} OR ${foldSql(sql`c.name_es`)} LIKE ${like}))
        AND EXISTS (SELECT 1 FROM listings l WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0)`,
      limit,
      sql`e.rating_avg DESC, e.rating_count DESC`,
    );
    if (byCategory.length) return byCategory.map(fromEdition);
    const found = await findBooks(about, limit);
    if (found.length) return found;
  }
  if (userId) {
    const picks = await picksFor(userId, limit);
    if (picks.length) return picks.map(fromEdition);
  }
  const popular = await editionCards(
    sql`EXISTS (SELECT 1 FROM listings l WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0)`,
    limit,
    sql`e.rating_avg DESC, e.rating_count DESC`,
  );
  return popular.map(fromEdition);
}

export async function recentOrders(userId: string, limit = 5): Promise<OrderListItem[]> {
  return listOrders(userId, limit);
}

/** One of the reader's own orders; null when it isn't theirs or doesn't exist. */
export async function orderStatus(userId: string, number: string): Promise<BotOrder | null> {
  const o = await getOrder(userId, number.toUpperCase());
  return o ? toBotOrder(o) : null;
}

export function toBotOrder(o: OrderDetail): BotOrder {
  return {
    number: o.number,
    status: o.status,
    packages: o.packages.map((p) => ({ seller: p.sellerName, status: p.status, etaFrom: p.etaFrom, etaTo: p.etaTo, carrier: p.carrier, tracking: p.trackingNumber })),
  };
}
