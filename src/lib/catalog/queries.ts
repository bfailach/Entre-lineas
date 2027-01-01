import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import type { CoverStyle } from "@/components/book/palette";
import { foldText } from "@/lib/text";
import { fuzzy } from "./fuzzy";
import type { CardOffer } from "./offer-pick";
import { toPrefixTsQuery } from "./search";
import { PAGE_SIZE, type CatalogParams } from "./params";

/* Shipping days to the reader's city, mirrored from src/lib/eta.ts (transitDays). */
const cityKey = (col: SQL) => sql`lower(translate(${col}, 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN'))`;
const MAIN = sql`('bogota','medellin','cali','barranquilla','bucaramanga','cartagena','pereira','manizales')`;
const daysTo = (city: string) => sql`(l.handling_days - 1 + CASE WHEN ${cityKey(sql`s.city`)} = ${city} THEN 1
  WHEN ${cityKey(sql`s.city`)} IN ${MAIN} AND ${city} IN ${MAIN} THEN 2 ELSE 4 END)`;

const inList = (values: readonly string[]) => sql`(${sql.join(values.map((v) => sql`${v}`), sql`, `)})`;

export type CatalogItem = {
  id: string;
  slug: string;
  title: string;
  titleEs: string | null;
  authors: string | null;
  authorsEs: string | null;
  publisher: string | null;
  pages: number | null;
  coverStyle: CoverStyle;
  coverFrontUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  minPriceMinor: number;
  offerCount: number;
  hasNew: boolean;
  hasUsed: boolean;
  maxReaders: number;
  minDays: number;
  /** The copy the card's buttons buy: the cheapest that meets the filters, or the most-read for a notes view. */
  offer: CardOffer;
};

export type CatalogResult = { items: CatalogItem[]; total: number; page: number; pageCount: number };

/** `city` is the reader's, through normalizeCity(), so each city's results are cached once. */
export async function searchCatalog(p: CatalogParams, city = "bogota"): Promise<CatalogResult> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");

  const daysSql = daysTo(city);
  const listingWhere: SQL[] = [
    sql`l.status = 'active'`,
    sql`l.stock > 0`,
    sql`s.verification_status = 'verified'`,
  ];
  const wantNew = p.type.includes("new");
  const wantUsed = p.type.includes("used");
  if (wantNew && !wantUsed) listingWhere.push(sql`l.condition = 'new'`);
  if (wantUsed && !wantNew) listingWhere.push(sql`l.condition <> 'new'`);
  if (p.cond.length) listingWhere.push(sql`(l.condition = 'new' OR l.condition::text IN ${inList(p.cond)})`);
  if (p.notes) listingWhere.push(sql`COALESCE(n.readers, 0) > 0`);
  if (p.signed) listingWhere.push(sql`(l.signed OR l.first_edition)`);
  if (p.arrives) listingWhere.push(sql`${daysSql} <= ${p.arrives === "tomorrow" ? 1 : 3}`);
  if (p.min) listingWhere.push(sql`l.price_minor >= ${p.min * 100}`);
  if (p.max) listingWhere.push(sql`l.price_minor <= ${p.max * 100}`);
  if (p.seller.length) listingWhere.push(sql`s.kind::text IN ${inList(p.seller)}`);

  const editionWhere: SQL[] = [sql`TRUE`];
  const tsq = p.q ? toPrefixTsQuery(p.q) : null;
  const isbn = p.q?.replace(/[^0-9]/g, "");
  if (p.q) {
    const folded = foldText(p.q);
    editionWhere.push(
      sql`(${tsq ? sql`e.search_vector @@ to_tsquery('simple', ${tsq})` : sql`FALSE`}
        OR ${folded} <% e.search_text
        ${isbn && isbn.length >= 10 ? sql`OR e.isbn13 = ${isbn}` : sql``})`,
    );
  }
  if (p.lang.length) editionWhere.push(sql`e.language IN ${inList(p.lang)}`);
  if (p.rating) editionWhere.push(sql`e.rating_avg >= ${Number(p.rating)}`);
  if (p.cat) {
    editionWhere.push(sql`EXISTS (
      SELECT 1 FROM work_categories wc JOIN categories c ON c.id = wc.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
      WHERE wc.work_id = e.work_id AND (c.slug = ${p.cat} OR pc.slug = ${p.cat}))`);
  }

  if (p.day) {
    editionWhere.push(sql`EXISTS (
      SELECT 1 FROM occasion_picks op JOIN special_days sd ON sd.id = op.special_day_id
      WHERE op.edition_id = e.id AND sd.slug = ${p.day})`);
  }

  const rank = p.q
    ? sql`(${tsq ? sql`ts_rank(e.search_vector, to_tsquery('simple', ${tsq}))` : sql`0`} + word_similarity(${foldText(p.q)}, e.search_text))`
    : sql`(e.rating_count)`;
  const orderBy = {
    relevance: sql`${rank} DESC, o.offer_count DESC`,
    price_asc: sql`o.min_price ASC`,
    price_desc: sql`o.min_price DESC`,
    newest: sql`e.published_on DESC NULLS LAST`,
    rating: sql`e.rating_avg DESC, e.rating_count DESC`,
    notes: sql`o.max_readers DESC, o.min_price ASC`,
  }[p.sort ?? "relevance"];

  const byNotes = p.notes || p.sort === "notes";
  const offset = (p.page - 1) * PAGE_SIZE;
  const rows = await fuzzy((tx) => tx.execute<{
    id: string;
    slug: string;
    title: string;
    title_es: string | null;
    authors: string | null;
    authors_es: string | null;
    publisher: string | null;
    pages: number | null;
    cover_style: CoverStyle;
    cover_front_url: string | null;
    rating_avg: number;
    rating_count: number;
    min_price: number;
    offer_count: number;
    has_new: boolean;
    has_used: boolean;
    max_readers: number;
    min_days: number;
    offer_id: string;
    offer_price: number;
    offer_condition: CardOffer["condition"];
    offer_readers: number;
    total: number;
  }>(sql`
    WITH notes AS (
      SELECT c.listing_id, count(DISTINCT mn.reader_seq)::int AS readers
      FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id
      WHERE mn.visibility = 'public' AND mn.moderation_status = 'approved'
      GROUP BY c.listing_id
    ),
    offers AS (
      SELECT l.edition_id,
        min(l.price_minor)::float8 AS min_price,
        count(*)::int AS offer_count,
        bool_or(l.condition = 'new') AS has_new,
        bool_or(l.condition <> 'new') AS has_used,
        max(COALESCE(n.readers, 0))::int AS max_readers,
        min(${daysSql})::int AS min_days
      FROM listings l
      JOIN sellers s ON s.id = l.seller_id
      LEFT JOIN notes n ON n.listing_id = l.id
      WHERE ${sql.join(listingWhere, sql` AND `)}
      GROUP BY l.edition_id
    ),
    best AS (
      SELECT DISTINCT ON (l.edition_id) l.edition_id, l.id, l.price_minor::float8 AS price_minor, l.condition,
        COALESCE(n.readers, 0)::int AS readers
      FROM listings l
      JOIN sellers s ON s.id = l.seller_id
      LEFT JOIN notes n ON n.listing_id = l.id
      WHERE ${sql.join(listingWhere, sql` AND `)}
      ORDER BY l.edition_id, ${byNotes ? sql`COALESCE(n.readers, 0) DESC,` : sql``} l.price_minor, (l.condition = 'new') DESC, l.id
    )
    SELECT e.id, e.slug, e.title, e.title_es, e.pages, e.cover_style, e.cover_front_url,
      e.rating_avg::float8 AS rating_avg, e.rating_count,
      p.name AS publisher,
      (SELECT string_agg(a.name, ', ' ORDER BY wa.position)
         FROM work_authors wa JOIN authors a ON a.id = wa.author_id
        WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors,
      (SELECT string_agg(COALESCE(a.name_es, a.name), ', ' ORDER BY wa.position)
         FROM work_authors wa JOIN authors a ON a.id = wa.author_id
        WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors_es,
      o.min_price, o.offer_count, o.has_new, o.has_used, o.max_readers, o.min_days,
      b.id AS offer_id, b.price_minor AS offer_price, b.condition AS offer_condition, b.readers AS offer_readers,
      count(*) OVER ()::int AS total
    FROM editions e
    JOIN offers o ON o.edition_id = e.id
    JOIN best b ON b.edition_id = e.id
    LEFT JOIN publishers p ON p.id = e.publisher_id
    WHERE ${sql.join(editionWhere, sql` AND `)}
    ORDER BY ${orderBy}, e.id
    LIMIT ${PAGE_SIZE} OFFSET ${offset}
  `));

  const total = rows[0]?.total ?? 0;
  return {
    total,
    page: p.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      titleEs: r.title_es,
      authors: r.authors,
      authorsEs: r.authors_es,
      publisher: r.publisher,
      pages: r.pages,
      coverStyle: r.cover_style,
      coverFrontUrl: r.cover_front_url,
      ratingAvg: r.rating_avg,
      ratingCount: r.rating_count,
      minPriceMinor: r.min_price,
      offerCount: r.offer_count,
      hasNew: r.has_new,
      hasUsed: r.has_used,
      maxReaders: r.max_readers,
      minDays: r.min_days,
      offer: { id: r.offer_id, priceMinor: r.offer_price, condition: r.offer_condition, readers: r.offer_readers },
    })),
  };
}

export async function getCategories() {
  "use cache";
  cacheLife("hours");
  cacheTag("categories");
  return db.query.categories.findMany({ orderBy: (c, { asc }) => [asc(c.position), asc(c.nameEn)] });
}

/** A special day's names, for the catalog view of its books. */
export async function getSpecialDay(slug: string): Promise<{ slug: string; nameEn: string; nameEs: string } | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  const [d] = await db.execute<{ slug: string; name_en: string; name_es: string }>(sql`SELECT slug, name_en, name_es FROM special_days WHERE slug = ${slug}`);
  return d ? { slug: d.slug, nameEn: d.name_en, nameEs: d.name_es } : null;
}

export type ActivePromotion = {
  id: string;
  slug: string;
  nameEn: string;
  nameEs: string;
  bannerEn: string | null;
  bannerEs: string | null;
  discountType: "percent" | "fixed";
  discountValue: number;
  scope: "all" | "new" | "used" | "category" | "seller" | "edition";
  scopeRef: string | null;
  startsAt: Date;
  endsAt: Date;
};

/** Platform-wide promotions running now (seller promotions come with the seller panel). */
export async function getActivePromotions(): Promise<ActivePromotion[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("promotions");
  return loadActivePromotions();
}

/** Uncached read, for decisions that move money (placing an order). */
export async function loadActivePromotions(): Promise<ActivePromotion[]> {
  const rows = await db.query.promotions.findMany({
    where: (t, { and, eq, isNull, lte, gt }) =>
      and(eq(t.active, true), isNull(t.sellerId), lte(t.startsAt, sql`now()`), gt(t.endsAt, sql`now()`)),
    orderBy: (t, { asc }) => [asc(t.endsAt)],
  });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    nameEn: r.nameEn,
    nameEs: r.nameEs,
    bannerEn: r.bannerEn,
    bannerEs: r.bannerEs,
    discountType: r.discountType,
    discountValue: r.discountValue,
    scope: r.scope,
    scopeRef: r.scopeRef,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
  }));
}
