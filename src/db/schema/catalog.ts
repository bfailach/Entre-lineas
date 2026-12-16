/**
 * Catalog: the book itself, separate from what sellers offer.
 *   work      the abstract book, shared by every edition
 *   edition   one ISBN (publisher, format, covers)
 */
import { sql, type SQL } from "drizzle-orm";
import {
  check,
  customType,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const bookFormat = pgEnum("book_format", [
  "paperback",
  "hardcover",
  "pocket",
  "ebook",
  "audiobook",
]);
export const contributorRole = pgEnum("contributor_role", [
  "author",
  "translator",
  "illustrator",
  "editor",
]);
/** Palette used to draw a cover when the publisher has not uploaded art. */
export const coverStyle = pgEnum("cover_style", ["blue", "red", "sky", "deep", "ink"]);

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

export const publishers = pgTable("publishers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  city: text("city"),
  country: text("country").notNull().default("CO"),
  aboutEn: text("about_en"),
  aboutEs: text("about_es"),
  /** Set when the publisher also sells direct (FK added in sellers.ts). */
  sellerId: uuid("seller_id"),
  createdAt,
  updatedAt,
});

export const authors = pgTable("authors", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** How Spanish readers know the name (Platón, Homero), when it differs. */
  nameEs: text("name_es"),
  slug: text("slug").notNull().unique(),
  bioEn: text("bio_en"),
  bioEs: text("bio_es"),
  country: text("country"),
  bornYear: smallint("born_year"),
  photoUrl: text("photo_url"),
  createdAt,
  updatedAt,
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    nameEn: text("name_en").notNull(),
    nameEs: text("name_es").notNull(),
    parentId: uuid("parent_id"),
    position: smallint("position").notNull().default(0),
  },
  (t) => [index("categories_parent_idx").on(t.parentId)],
);

export const works = pgTable(
  "works",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    originalLanguage: text("original_language").notNull(),
    descriptionEn: text("description_en"),
    descriptionEs: text("description_es"),
    subjects: text("subjects")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Text embedding for "similar books" (filled by a nightly job). */
    embedding: vector("embedding", { dimensions: 1024 }),
    createdAt,
    updatedAt,
  },
  (t) => [index("works_subjects_gin").using("gin", t.subjects)],
);

export const workAuthors = pgTable(
  "work_authors",
  {
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "restrict" }),
    role: contributorRole("role").notNull().default("author"),
    position: smallint("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.workId, t.authorId, t.role] }),
    index("work_authors_author_idx").on(t.authorId),
  ],
);

export const workCategories = pgTable(
  "work_categories",
  {
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.workId, t.categoryId] }),
    index("work_categories_category_idx").on(t.categoryId),
  ],
);

export const editions = pgTable(
  "editions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    publisherId: uuid("publisher_id").references(() => publishers.id, { onDelete: "set null" }),
    isbn13: text("isbn13").notNull().unique(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    /** The title Spanish readers know the book by, shown on /es when it differs. */
    titleEs: text("title_es"),
    subtitle: text("subtitle"),
    language: text("language").notNull(),
    format: bookFormat("format").notNull(),
    pages: integer("pages"),
    publishedOn: date("published_on"),
    coverFrontUrl: text("cover_front_url"),
    coverBackUrl: text("cover_back_url"),
    coverStyle: coverStyle("cover_style").notNull().default("blue"),
    /** Back-cover copy is real text so screen readers can read the flip side. */
    backCoverText: text("back_cover_text"),
    backCoverQuote: text("back_cover_quote"),
    backCoverTextEs: text("back_cover_text_es"),
    backCoverQuoteEs: text("back_cover_quote_es"),
    classification: text("classification"),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    /** Lower-cased, accent-free title + authors + publisher + ISBN, kept by the app. */
    searchText: text("search_text").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL => sql`to_tsvector('simple', ${editions.searchText})`,
    ),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("editions_work_idx").on(t.workId),
    index("editions_publisher_idx").on(t.publisherId),
    index("editions_search_gin").using("gin", t.searchVector),
    index("editions_search_trgm").using("gin", sql`${t.searchText} gin_trgm_ops`),
    check("editions_isbn13_format", sql`${t.isbn13} ~ '^97[89][0-9]{10}$'`),
    check("editions_pages_positive", sql`${t.pages} IS NULL OR ${t.pages} > 0`),
  ],
);
