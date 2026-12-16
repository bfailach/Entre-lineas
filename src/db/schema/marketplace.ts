/**
 * People, sellers and offers.
 *   listing   what a seller offers for an edition (price, condition, stock)
 *   copy      one physical used copy; marginalia belongs to a copy, not a book
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { editions } from "./catalog";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

/* ───────────────────────── People ───────────────────────── */

export const userSettings = pgTable(
  "user_settings",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    textScale: smallint("text_scale").notNull().default(100),
    highContrast: boolean("high_contrast").notNull().default(false),
    dyslexiaFont: boolean("dyslexia_font").notNull().default(false),
    reduceMotion: boolean("reduce_motion").notNull().default(false),
    updatedAt,
  },
  (t) => [check("user_settings_text_scale", sql`${t.textScale} BETWEEN 80 AND 200`)],
);

/**
 * Street line and phone are encrypted at the application layer
 * (AES-256-GCM, see src/lib/crypto.ts); city and postal code stay in clear
 * text because arrival estimates need them.
 */
export const addresses = pgTable(
  "addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label"),
    recipientName: text("recipient_name").notNull(),
    streetCiphertext: text("street_ciphertext").notNull(),
    phoneCiphertext: text("phone_ciphertext"),
    city: text("city").notNull(),
    region: text("region"),
    postalCode: text("postal_code").notNull(),
    country: text("country").notNull().default("CO"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("addresses_user_idx").on(t.userId),
    uniqueIndex("addresses_one_default_uq").on(t.userId).where(sql`${t.isDefault}`),
  ],
);

/* ───────────────────────── Sellers ───────────────────────── */

export const sellerKind = pgEnum("seller_kind", ["bookshop", "reader", "publisher"]);
export const verificationStatus = pgEnum("verification_status", [
  "pending",
  "verified",
  "rejected",
  "suspended",
]);
export const sellerMemberRole = pgEnum("seller_member_role", ["owner", "manager", "staff"]);

export const sellers = pgTable(
  "sellers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: sellerKind("kind").notNull(),
    displayName: text("display_name").notNull(),
    slug: text("slug").notNull().unique(),
    city: text("city").notNull(),
    postalCode: text("postal_code"),
    country: text("country").notNull().default("CO"),
    verificationStatus: verificationStatus("verification_status").notNull().default("pending"),
    /** Tax ID (NIT/RUT), encrypted at the application layer. */
    taxIdCiphertext: text("tax_id_ciphertext"),
    /** Reference to the payout account held by the payment provider. Never bank numbers. */
    payoutAccountRef: text("payout_account_ref"),
    defaultHandlingDays: smallint("default_handling_days").notNull().default(2),
    /** New sellers have payouts held longer (fraud control). */
    payoutHoldDays: smallint("payout_hold_days").notNull().default(14),
    /** Platform commission in basis points (1200 = 12%). */
    commissionBps: smallint("commission_bps").notNull().default(1200),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [index("sellers_kind_idx").on(t.kind)],
);

export const sellerMembers = pgTable(
  "seller_members",
  {
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: sellerMemberRole("role").notNull().default("staff"),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.sellerId, t.userId] }), index("seller_members_user_idx").on(t.userId)],
);

/* ───────────────────────── Offers ───────────────────────── */

export const bookCondition = pgEnum("book_condition", [
  "new",
  "like_new",
  "very_good",
  "good",
  "acceptable",
]);
export const listingStatus = pgEnum("listing_status", [
  "draft",
  "active",
  "paused",
  "sold_out",
  "removed",
]);

export const listings = pgTable(
  "listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "restrict" }),
    condition: bookCondition("condition").notNull(),
    /** Money is always integer minor units (COP cents) + ISO 4217 currency. */
    priceMinor: bigint("price_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("COP"),
    stock: integer("stock").notNull().default(1),
    handlingDays: smallint("handling_days").notNull().default(2),
    hasMarginalia: boolean("has_marginalia").notNull().default(false),
    signed: boolean("signed").notNull().default(false),
    firstEdition: boolean("first_edition").notNull().default(false),
    conditionNotes: text("condition_notes"),
    /** The language of condition_notes ("en" or "es"), and the notes in the other one when there is a translation. */
    conditionNotesLanguage: text("condition_notes_language"),
    conditionNotesTranslated: text("condition_notes_translated"),
    status: listingStatus("status").notNull().default("draft"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("listings_edition_active_price_idx")
      .on(t.editionId, t.priceMinor)
      .where(sql`${t.status} = 'active'`),
    index("listings_seller_status_idx").on(t.sellerId, t.status),
    check("listings_price_positive", sql`${t.priceMinor} > 0`),
    check("listings_stock_non_negative", sql`${t.stock} >= 0`),
    check("listings_used_single_copy", sql`${t.condition} = 'new' OR ${t.stock} <= 1`),
  ],
);

export const copies = pgTable(
  "copies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    /** Changes on each sale; the copy travels with its notes. */
    ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "set null" }),
    conditionNotes: text("condition_notes"),
    photos: text("photos")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt,
  },
  (t) => [index("copies_listing_idx").on(t.listingId)],
);

export const noteVisibility = pgEnum("note_visibility", ["public", "private"]);
export const moderationStatus = pgEnum("moderation_status", ["pending", "approved", "rejected"]);

/**
 * Marginalia. The writer is kept for moderation only and is never exposed:
 * public views show "Reader 1, 2, 3" from reader_seq.
 */
export const marginNotes = pgTable(
  "margin_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    copyId: uuid("copy_id")
      .notNull()
      .references(() => copies.id, { onDelete: "cascade" }),
    writerUserId: text("writer_user_id").references(() => users.id, { onDelete: "set null" }),
    readerSeq: smallint("reader_seq").notNull(),
    page: integer("page"),
    body: text("body").notNull(),
    /** The language of body ("en" or "es"), and the note in the other one when there is a translation. */
    language: text("language"),
    bodyTranslated: text("body_translated"),
    writtenYear: smallint("written_year"),
    visibility: noteVisibility("visibility").notNull().default("public"),
    moderationStatus: moderationStatus("moderation_status").notNull().default("pending"),
    createdAt,
  },
  (t) => [
    index("margin_notes_copy_idx").on(t.copyId, t.page),
    check("margin_notes_body_length", sql`char_length(${t.body}) BETWEEN 1 AND 2000`),
  ],
);
