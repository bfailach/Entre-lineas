import "server-only";
import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import type { CoverStyle } from "@/components/book/palette";
import type { CardOffer, OfferPick } from "./offer-pick";

export type BookOffer = {
  id: string;
  condition: "new" | "like_new" | "very_good" | "good" | "acceptable";
  priceMinor: number;
  currency: string;
  handlingDays: number;
  signed: boolean;
  firstEdition: boolean;
  conditionNotes: string | null;
  conditionNotesLanguage: string | null;
  conditionNotesTranslated: string | null;
  sellerId: string;
  sellerName: string;
  sellerSlug: string;
  sellerKind: "bookshop" | "reader" | "publisher";
  sellerCity: string;
  sellerRating: number;
  readers: number;
  notes: number;
};

export type MarginNote = { page: number | null; readerSeq: number; body: string; language: string | null; bodyTranslated: string | null; writtenYear: number | null };

export type BookDetail = {
  id: string;
  slug: string;
  title: string;
  titleEs: string | null;
  subtitle: string | null;
  isbn13: string;
  language: string;
  format: "paperback" | "hardcover" | "pocket" | "ebook" | "audiobook";
  pages: number | null;
  publishedOn: string | null;
  coverStyle: CoverStyle;
  coverFrontUrl: string | null;
  coverBackUrl: string | null;
  backCoverText: string | null;
  backCoverQuote: string | null;
  backCoverTextEs: string | null;
  backCoverQuoteEs: string | null;
  classification: string | null;
  ratingAvg: number;
  ratingCount: number;
  descriptionEn: string | null;
  descriptionEs: string | null;
  workId: string;
  publisher: { name: string; slug: string; city: string | null } | null;
  authors: { id: string; name: string; nameEs: string | null; slug: string; role: string }[];
  categories: { slug: string; nameEn: string; nameEs: string }[];
  offers: BookOffer[];
  marginalia: { listingId: string; sellerName: string; total: number; preview: MarginNote[] } | null;
  reviews: {
    histogram: { stars: number; count: number }[];
    latest: {
      id: string;
      rating: number;
      title: string | null;
      body: string | null;
      language: string | null;
      titleTranslated: string | null;
      bodyTranslated: string | null;
      verifiedPurchase: boolean;
      boughtCondition: string | null;
      authorName: string;
      helpfulCount: number;
      createdAt: string;
    }[];
  };
  moreByAuthor: EditionCard[];
};

export async function getBook(slug: string): Promise<BookDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `book:${slug}`);

  const [e] = await db.execute<{
    id: string;
    slug: string;
    title: string;
    title_es: string | null;
    subtitle: string | null;
    isbn13: string;
    language: string;
    format: BookDetail["format"];
    pages: number | null;
    published_on: string | null;
    cover_style: CoverStyle;
    cover_front_url: string | null;
    cover_back_url: string | null;
    back_cover_text: string | null;
    back_cover_quote: string | null;
    back_cover_text_es: string | null;
    back_cover_quote_es: string | null;
    classification: string | null;
    rating_avg: number;
    rating_count: number;
    work_id: string;
    description_en: string | null;
    description_es: string | null;
    publisher_name: string | null;
    publisher_slug: string | null;
    publisher_city: string | null;
  }>(sql`
    SELECT e.id, e.slug, e.title, e.title_es, e.subtitle, e.isbn13, e.language, e.format, e.pages,
      e.published_on::text AS published_on, e.cover_style, e.cover_front_url, e.cover_back_url,
      e.back_cover_text, e.back_cover_quote, e.back_cover_text_es, e.back_cover_quote_es, e.classification,
      e.rating_avg::float8 AS rating_avg, e.rating_count, e.work_id,
      w.description_en, w.description_es,
      p.name AS publisher_name, p.slug AS publisher_slug, p.city AS publisher_city
    FROM editions e
    JOIN works w ON w.id = e.work_id
    LEFT JOIN publishers p ON p.id = e.publisher_id
    WHERE e.slug = ${slug}
    LIMIT 1`);
  if (!e) return null;

  const [authors, categories, offers, histogram, latest] = await Promise.all([
    db.execute<{ id: string; name: string; name_es: string | null; slug: string; role: string }>(sql`
      SELECT a.id, a.name, a.name_es, a.slug, wa.role FROM work_authors wa JOIN authors a ON a.id = wa.author_id
      WHERE wa.work_id = ${e.work_id} ORDER BY wa.role, wa.position`),
    db.execute<{ slug: string; name_en: string; name_es: string }>(sql`
      SELECT c.slug, c.name_en, c.name_es FROM work_categories wc JOIN categories c ON c.id = wc.category_id
      WHERE wc.work_id = ${e.work_id} ORDER BY c.position`),
    db.execute<{
      id: string;
      condition: BookOffer["condition"];
      price_minor: number;
      currency: string;
      handling_days: number;
      signed: boolean;
      first_edition: boolean;
      condition_notes: string | null;
      condition_notes_language: string | null;
      condition_notes_translated: string | null;
      seller_id: string;
      seller_name: string;
      seller_slug: string;
      seller_kind: BookOffer["sellerKind"];
      seller_city: string;
      seller_rating: number;
      readers: number;
      notes: number;
    }>(sql`
      SELECT l.id, l.condition, l.price_minor::float8 AS price_minor, l.currency, l.handling_days,
        l.signed, l.first_edition, l.condition_notes, l.condition_notes_language, l.condition_notes_translated,
        s.id AS seller_id, s.display_name AS seller_name, s.slug AS seller_slug, s.kind AS seller_kind,
        s.city AS seller_city, s.rating_avg::float8 AS seller_rating,
        COALESCE(n.readers, 0)::int AS readers, COALESCE(n.notes, 0)::int AS notes
      FROM listings l
      JOIN sellers s ON s.id = l.seller_id
      LEFT JOIN LATERAL (
        SELECT count(DISTINCT mn.reader_seq) AS readers, count(*) AS notes
        FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id
        WHERE c.listing_id = l.id AND mn.visibility = 'public' AND mn.moderation_status = 'approved'
      ) n ON TRUE
      WHERE l.edition_id = ${e.id} AND l.status = 'active' AND l.stock > 0
        AND s.verification_status = 'verified'
      ORDER BY (l.condition = 'new') DESC, l.price_minor ASC`),
    db.execute<{ stars: number; count: number }>(sql`
      SELECT rating::int AS stars, count(*)::int AS count FROM reviews
      WHERE edition_id = ${e.id} AND status = 'published' GROUP BY rating`),
    db.execute<{
      id: string;
      rating: number;
      title: string | null;
      body: string | null;
      language: string | null;
      title_translated: string | null;
      body_translated: string | null;
      verified_purchase: boolean;
      bought_condition: string | null;
      author_name: string;
      helpful_count: number;
      created_at: string;
    }>(sql`
      SELECT r.id, r.rating, r.title, r.body, r.language, r.title_translated, r.body_translated, r.verified_purchase, r.bought_condition,
        split_part(u.name, ' ', 1) || COALESCE(' ' || left(split_part(u.name, ' ', 2), 1) || '.', '') AS author_name,
        r.helpful_count, r.created_at::text AS created_at
      FROM reviews r JOIN users u ON u.id = r.user_id
      WHERE r.edition_id = ${e.id} AND r.status = 'published'
      ORDER BY r.helpful_count DESC, r.created_at DESC LIMIT 4`),
  ]);

  // Marginalia preview from the copy with the most notes. The writer is never selected.
  const withNotes = offers.filter((o) => o.notes > 0).sort((a, b) => b.notes - a.notes)[0];
  let marginalia: BookDetail["marginalia"] = null;
  if (withNotes) {
    const preview = await db.execute<{ page: number | null; reader_seq: number; body: string; language: string | null; body_translated: string | null; written_year: number | null }>(sql`
      SELECT mn.page, mn.reader_seq, mn.body, mn.language, mn.body_translated, mn.written_year
      FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id
      WHERE c.listing_id = ${withNotes.id} AND mn.visibility = 'public' AND mn.moderation_status = 'approved'
      ORDER BY mn.page NULLS LAST, mn.reader_seq LIMIT 2`);
    marginalia = {
      listingId: withNotes.id,
      sellerName: withNotes.seller_name,
      total: withNotes.notes,
      preview: preview.map((n) => ({ page: n.page, readerSeq: n.reader_seq, body: n.body, language: n.language, bodyTranslated: n.body_translated, writtenYear: n.written_year })),
    };
  }

  const firstAuthor = authors.find((a) => a.role === "author");
  const moreByAuthor = firstAuthor
    ? await editionCards(
        sql`e.id IN (SELECT DISTINCT ON (e2.work_id) e2.id FROM work_authors wa JOIN editions e2 ON e2.work_id = wa.work_id
          WHERE wa.author_id = ${firstAuthor.id} AND e2.work_id <> ${e.work_id} ORDER BY e2.work_id, e2.rating_count DESC)`,
        6,
      )
    : [];

  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    titleEs: e.title_es,
    subtitle: e.subtitle,
    isbn13: e.isbn13,
    language: e.language,
    format: e.format,
    pages: e.pages,
    publishedOn: e.published_on,
    coverStyle: e.cover_style,
    coverFrontUrl: e.cover_front_url,
    coverBackUrl: e.cover_back_url,
    backCoverText: e.back_cover_text,
    backCoverQuote: e.back_cover_quote,
    backCoverTextEs: e.back_cover_text_es,
    backCoverQuoteEs: e.back_cover_quote_es,
    classification: e.classification,
    ratingAvg: e.rating_avg,
    ratingCount: e.rating_count,
    descriptionEn: e.description_en,
    descriptionEs: e.description_es,
    workId: e.work_id,
    publisher: e.publisher_name ? { name: e.publisher_name, slug: e.publisher_slug!, city: e.publisher_city } : null,
    authors: authors.map((a) => ({ id: a.id, name: a.name, nameEs: a.name_es, slug: a.slug, role: a.role })),
    categories: categories.map((c) => ({ slug: c.slug, nameEn: c.name_en, nameEs: c.name_es })),
    offers: offers.map((o) => ({
      id: o.id,
      condition: o.condition,
      priceMinor: o.price_minor,
      currency: o.currency,
      handlingDays: o.handling_days,
      signed: o.signed,
      firstEdition: o.first_edition,
      conditionNotes: o.condition_notes,
      conditionNotesLanguage: o.condition_notes_language,
      conditionNotesTranslated: o.condition_notes_translated,
      sellerId: o.seller_id,
      sellerName: o.seller_name,
      sellerSlug: o.seller_slug,
      sellerKind: o.seller_kind,
      sellerCity: o.seller_city,
      sellerRating: o.seller_rating,
      readers: o.readers,
      notes: o.notes,
    })),
    marginalia,
    reviews: {
      histogram: [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: histogram.find((h) => h.stars === s)?.count ?? 0 })),
      latest: latest.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        language: r.language,
        titleTranslated: r.title_translated,
        bodyTranslated: r.body_translated,
        verifiedPurchase: r.verified_purchase,
        boughtCondition: r.bought_condition,
        authorName: r.author_name,
        helpfulCount: r.helpful_count,
        createdAt: r.created_at,
      })),
    },
    moreByAuthor,
  };
}

export async function getAuthorPage(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `author:${slug}`);
  const author = await db.query.authors.findFirst({ where: (a, { eq }) => eq(a.slug, slug) });
  if (!author) return null;
  const books = await editionCards(sql`EXISTS (SELECT 1 FROM work_authors wa WHERE wa.work_id = e.work_id AND wa.author_id = ${author.id})`);
  return { author, books };
}

export async function getPublisherPage(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `publisher:${slug}`);
  const publisher = await db.query.publishers.findFirst({ where: (p, { eq }) => eq(p.slug, slug) });
  if (!publisher) return null;
  const books = await editionCards(sql`e.publisher_id = ${publisher.id}`);
  return { publisher, books };
}

export type EditionCard = {
  workId?: string;
  slug: string;
  title: string;
  titleEs: string | null;
  authors: string | null;
  authorsEs: string | null;
  publisher: string | null;
  coverStyle: CoverStyle;
  coverFrontUrl: string | null;
  minPriceMinor: number | null;
  ratingAvg: number;
  ratingCount: number;
  hasUsed: boolean;
  readers: number;
  /** The copy the card's buttons buy: the cheapest, or with pick "notes" the one with the most readers. */
  offer: CardOffer | null;
};

/** Small edition cards for shelves (home, author, publisher pages). */
export async function editionCards(
  where: ReturnType<typeof sql>,
  limit = 24,
  orderBy = sql`e.rating_count DESC`,
  pick?: OfferPick,
): Promise<EditionCard[]> {
  const rows = await db.execute<{
    work_id: string;
    slug: string;
    title: string;
    title_es: string | null;
    authors: string | null;
    authors_es: string | null;
    publisher: string | null;
    cover_style: CoverStyle;
    cover_front_url: string | null;
    min_price: number | null;
    rating_avg: number;
    rating_count: number;
    has_used: boolean | null;
    readers: number;
    offer_id: string | null;
    offer_price: number | null;
    offer_condition: CardOffer["condition"] | null;
    offer_readers: number | null;
  }>(sql`
    SELECT e.work_id, e.slug, e.title, e.title_es, e.cover_style, e.cover_front_url,
      e.rating_avg::float8 AS rating_avg, e.rating_count, p.name AS publisher,
      (SELECT string_agg(a.name, ', ' ORDER BY wa.position) FROM work_authors wa JOIN authors a ON a.id = wa.author_id
        WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors,
      (SELECT string_agg(COALESCE(a.name_es, a.name), ', ' ORDER BY wa.position) FROM work_authors wa JOIN authors a ON a.id = wa.author_id
        WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors_es,
      o.min_price, o.has_used, COALESCE(o.readers, 0)::int AS readers,
      b.id AS offer_id, b.price_minor::float8 AS offer_price, b.condition AS offer_condition, b.readers AS offer_readers
    FROM editions e
    LEFT JOIN publishers p ON p.id = e.publisher_id
    LEFT JOIN LATERAL (
      SELECT min(l.price_minor)::float8 AS min_price, bool_or(l.condition <> 'new') AS has_used,
        (SELECT count(DISTINCT mn.reader_seq) FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id
          JOIN listings l2 ON l2.id = c.listing_id
          WHERE l2.edition_id = e.id AND l2.status = 'active' AND mn.visibility = 'public' AND mn.moderation_status = 'approved') AS readers
      FROM listings l JOIN sellers s ON s.id = l.seller_id
      WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified'
    ) o ON TRUE
    LEFT JOIN LATERAL (
      SELECT l.id, l.price_minor, l.condition,
        (SELECT count(DISTINCT mn.reader_seq) FROM copies c JOIN margin_notes mn ON mn.copy_id = c.id
          WHERE c.listing_id = l.id AND mn.visibility = 'public' AND mn.moderation_status = 'approved')::int AS readers
      FROM listings l JOIN sellers s ON s.id = l.seller_id
      WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0 AND s.verification_status = 'verified'
      ORDER BY ${pick === "notes" ? sql`readers DESC,` : pick === "used" ? sql`(l.condition = 'new'),` : sql``} l.price_minor, (l.condition = 'new') DESC, l.id
      LIMIT 1
    ) b ON TRUE
    WHERE ${where}
    ORDER BY ${orderBy}
    LIMIT ${limit}`);
  return rows.map((r) => ({
    workId: r.work_id,
    slug: r.slug,
    title: r.title,
    titleEs: r.title_es,
    authors: r.authors,
    authorsEs: r.authors_es,
    publisher: r.publisher,
    coverStyle: r.cover_style,
    coverFrontUrl: r.cover_front_url,
    minPriceMinor: r.min_price,
    ratingAvg: r.rating_avg,
    ratingCount: r.rating_count,
    hasUsed: !!r.has_used,
    readers: r.readers,
    offer:
      r.offer_id && r.offer_price != null && r.offer_condition
        ? { id: r.offer_id, priceMinor: r.offer_price, condition: r.offer_condition, readers: r.offer_readers ?? 0 }
        : null,
  }));
}

export async function getHomeShelves() {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  const [newest, withNotes] = await Promise.all([
    editionCards(sql`TRUE`, 6, sql`e.published_on DESC NULLS LAST`),
    editionCards(
      sql`EXISTS (SELECT 1 FROM listings l JOIN copies c ON c.listing_id = l.id JOIN margin_notes mn ON mn.copy_id = c.id
        WHERE l.edition_id = e.id AND l.status = 'active' AND mn.moderation_status = 'approved' AND mn.visibility = 'public')`,
      6,
      undefined,
      "notes",
    ),
  ]);
  return { newest, withNotes };
}
