/**
 * Orders, money, shipping, promotions, reader card, discovery and operations.
 * Tables are defined now so the data model is reviewed as a whole; the flows
 * that write them land in phases 2 to 4.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { editions, works } from "./catalog";
import { addresses, copies, listings, sellers } from "./marketplace";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());
const money = (name: string) => bigint(name, { mode: "number" });

/* ───────────────────────── Reader card ───────────────────────── */

export const stampKind = pgEnum("stamp_kind", ["author", "genre", "event", "behavior"]);

export const stamps = pgTable("stamps", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  kind: stampKind("kind").notNull(),
  labelEn: text("label_en").notNull(),
  labelEs: text("label_es").notNull(),
  /** Machine-readable earning rule, e.g. {"type":"author","authorId":"…","count":3}. */
  rule: jsonb("rule").notNull().default(sql`'{}'::jsonb`),
  createdAt,
});

/* ───────────────────────── Promotions ───────────────────────── */

export const specialDays = pgTable("special_days", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  nameEn: text("name_en").notNull(),
  nameEs: text("name_es").notNull(),
  /** Recurring days use month/day; one-off events use on_date. */
  month: smallint("month"),
  day: smallint("day"),
  onDate: date("on_date"),
});

/** Books an admin picked for a special day; the home page shows them as the day comes near. */
export const occasionPicks = pgTable(
  "occasion_picks",
  {
    specialDayId: uuid("special_day_id")
      .notNull()
      .references(() => specialDays.id, { onDelete: "cascade" }),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "cascade" }),
    position: smallint("position").notNull().default(0),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.specialDayId, t.editionId] }), index("occasion_picks_edition_idx").on(t.editionId)],
);

export const discountType = pgEnum("discount_type", ["percent", "fixed"]);
export const promotionScope = pgEnum("promotion_scope", [
  "all",
  "new",
  "used",
  "category",
  "seller",
  "edition",
]);

export const promotions = pgTable(
  "promotions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    nameEn: text("name_en").notNull(),
    nameEs: text("name_es").notNull(),
    bannerEn: text("banner_en"),
    bannerEs: text("banner_es"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    discountType: discountType("discount_type").notNull(),
    /** Percent (1–90) or fixed amount in minor units. */
    discountValue: bigint("discount_value", { mode: "number" }).notNull(),
    scope: promotionScope("scope").notNull().default("all"),
    /** Category slug, seller id or edition id, depending on scope. */
    scopeRef: text("scope_ref"),
    /** Seller-run promotions; null for platform-wide ones. */
    sellerId: uuid("seller_id").references(() => sellers.id, { onDelete: "cascade" }),
    specialDayId: uuid("special_day_id").references(() => specialDays.id, { onDelete: "set null" }),
    stampId: uuid("stamp_id").references(() => stamps.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("promotions_window_idx").on(t.startsAt, t.endsAt).where(sql`${t.active}`),
    check("promotions_window_valid", sql`${t.endsAt} > ${t.startsAt}`),
    check(
      "promotions_discount_valid",
      sql`(${t.discountType} = 'percent' AND ${t.discountValue} BETWEEN 1 AND 90) OR (${t.discountType} = 'fixed' AND ${t.discountValue} > 0)`,
    ),
  ],
);

export const promotionRuleKind = pgEnum("promotion_rule_kind", [
  "min_subtotal",
  "max_uses_per_user",
  "first_order",
  "condition",
]);

export const promotionRules = pgTable(
  "promotion_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    promotionId: uuid("promotion_id")
      .notNull()
      .references(() => promotions.id, { onDelete: "cascade" }),
    kind: promotionRuleKind("kind").notNull(),
    value: jsonb("value").notNull(),
  },
  (t) => [index("promotion_rules_promotion_idx").on(t.promotionId)],
);

/* ───────────────────────── Commerce ───────────────────────── */

export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  updatedAt,
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    qty: smallint("qty").notNull().default(1),
    giftWrap: boolean("gift_wrap").notNull().default(false),
    addedAt: createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.cartId, t.listingId] }),
    check("cart_items_qty", sql`${t.qty} BETWEEN 1 AND 20`),
  ],
);

export const orderStatus = pgEnum("order_status", [
  "pending_payment",
  "paid",
  "partially_shipped",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);
export const packageStatus = pgEnum("package_status", [
  "awaiting_payment",
  "preparing",
  "shipped",
  "in_transit",
  "delivered",
  "returned",
  "cancelled",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    shippingAddressId: uuid("shipping_address_id").references(() => addresses.id, {
      onDelete: "set null",
    }),
    currency: text("currency").notNull().default("COP"),
    subtotalMinor: money("subtotal_minor").notNull(),
    shippingMinor: money("shipping_minor").notNull().default(0),
    discountMinor: money("discount_minor").notNull().default(0),
    totalMinor: money("total_minor").notNull(),
    status: orderStatus("status").notNull().default("pending_payment"),
    isGift: boolean("is_gift").notNull().default(false),
    /** Language for receipts and emails. */
    locale: text("locale").notNull().default("en"),
    /** Stock is held until this moment; unpaid orders past it are cancelled and restocked. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    placedAt: timestamp("placed_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    index("orders_status_idx").on(t.status),
    index("orders_pending_expiry_idx").on(t.expiresAt).where(sql`${t.status} = 'pending_payment'`),
    check(
      "orders_total_consistent",
      sql`${t.totalMinor} = ${t.subtotalMinor} + ${t.shippingMinor} - ${t.discountMinor} AND ${t.totalMinor} >= 0`,
    ),
  ],
);

/** One package per seller, so each has its own arrival estimate. */
export const orderPackages = pgTable(
  "order_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "restrict" }),
    status: packageStatus("status").notNull().default("awaiting_payment"),
    etaFrom: date("eta_from"),
    etaTo: date("eta_to"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("order_packages_order_seller_uq").on(t.orderId, t.sellerId),
    index("order_packages_seller_status_idx").on(t.sellerId, t.status),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => orderPackages.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "restrict" }),
    copyId: uuid("copy_id").references(() => copies.id, { onDelete: "restrict" }),
    qty: smallint("qty").notNull().default(1),
    /** Price frozen at purchase. */
    unitPriceMinor: money("unit_price_minor").notNull(),
    discountMinor: money("discount_minor").notNull().default(0),
    promotionId: uuid("promotion_id").references(() => promotions.id, { onDelete: "set null" }),
    giftWrap: boolean("gift_wrap").notNull().default(false),
  },
  (t) => [index("order_items_package_idx").on(t.packageId), check("order_items_qty", sql`${t.qty} >= 1`)],
);

/* ───────────────────────── Money ───────────────────────── */

export const paymentProvider = pgEnum("payment_provider", [
  "mercadopago",
  "wompi",
  "paypal",
  "store_credit",
  /** Local stand-in used in development and tests; refused in production. */
  "test",
]);
export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "authorized",
  "captured",
  "failed",
  "refunded",
  "partially_refunded",
  "expired",
]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    provider: paymentProvider("provider").notNull(),
    /** Provider's id for the payment. Card data never reaches our systems. */
    providerRef: text("provider_ref"),
    method: text("method").notNull(),
    amountMinor: money("amount_minor").notNull(),
    currency: text("currency").notNull(),
    status: paymentStatus("status").notNull().default("pending"),
    providerStatus: text("provider_status"),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("payments_provider_ref_uq").on(t.provider, t.providerRef),
    index("payments_order_idx").on(t.orderId),
    check("payments_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);

export const refundStatus = pgEnum("refund_status", ["requested", "processing", "completed", "failed"]);

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    packageId: uuid("package_id").references(() => orderPackages.id, { onDelete: "set null" }),
    amountMinor: money("amount_minor").notNull(),
    reason: text("reason").notNull(),
    status: refundStatus("status").notNull().default("requested"),
    providerRef: text("provider_ref"),
    createdAt,
    updatedAt,
  },
  (t) => [index("refunds_payment_idx").on(t.paymentId), check("refunds_amount_positive", sql`${t.amountMinor} > 0`)],
);

export const payoutStatus = pgEnum("payout_status", ["held", "scheduled", "paid", "failed", "reversed"]);

/** Escrow-style: released to the seller after shipment is confirmed. */
export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "restrict" }),
    packageId: uuid("package_id")
      .notNull()
      .unique()
      .references(() => orderPackages.id, { onDelete: "restrict" }),
    grossMinor: money("gross_minor").notNull(),
    commissionMinor: money("commission_minor").notNull(),
    netMinor: money("net_minor").notNull(),
    currency: text("currency").notNull(),
    status: payoutStatus("status").notNull().default("held"),
    releaseAfter: timestamp("release_after", { withTimezone: true }),
    providerRef: text("provider_ref"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("payouts_seller_status_idx").on(t.sellerId, t.status),
    check("payouts_net_consistent", sql`${t.netMinor} = ${t.grossMinor} - ${t.commissionMinor}`),
  ],
);

export const ledgerDirection = pgEnum("ledger_direction", ["debit", "credit"]);

/**
 * Double-entry ledger for store credit, gift cards, commissions and payouts.
 * Append-only and balanced per transaction (enforced by triggers in the
 * migration). Balances are always computed, never stored.
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    txnId: uuid("txn_id").notNull(),
    /** e.g. "platform:commission", "seller:<id>:payable", "user:<id>:credit". */
    account: text("account").notNull(),
    direction: ledgerDirection("direction").notNull(),
    amountMinor: money("amount_minor").notNull(),
    currency: text("currency").notNull(),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "restrict" }),
    memo: text("memo"),
    createdAt,
  },
  (t) => [
    index("ledger_entries_txn_idx").on(t.txnId),
    index("ledger_entries_account_idx").on(t.account, t.createdAt),
    check("ledger_entries_amount_positive", sql`${t.amountMinor} > 0`),
  ],
);

export const giftCards = pgTable("gift_cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** SHA-256 of the redemption code; the code itself is shown once. */
  codeHash: text("code_hash").notNull().unique(),
  initialMinor: money("initial_minor").notNull(),
  currency: text("currency").notNull().default("COP"),
  purchaserUserId: text("purchaser_user_id").references(() => users.id, { onDelete: "set null" }),
  redeemedByUserId: text("redeemed_by_user_id").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt,
});

/** Provider notifications already processed, so a retried webhook is applied once. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    provider: paymentProvider("provider").notNull(),
    eventId: text("event_id").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: createdAt,
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);

/* ───────────────────────── Email ───────────────────────── */

export const emailStatus = pgEnum("email_status", ["queued", "sent", "failed"]);

/**
 * Transactional email outbox. Rows are written in the same transaction as
 * the change they announce, then delivered after commit, so an email is
 * never sent for a change that rolled back.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    toEmail: text("to_email").notNull(),
    template: text("template").notNull(),
    locale: text("locale").notNull().default("en"),
    payload: jsonb("payload").notNull(),
    status: emailStatus("status").notNull().default("queued"),
    attempts: smallint("attempts").notNull().default(0),
    lastError: text("last_error"),
    providerRef: text("provider_ref"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("email_outbox_queued_idx").on(t.createdAt).where(sql`${t.status} = 'queued'`)],
);

/* ───────────────────────── Shipping ───────────────────────── */

export const trackingEvents = pgTable(
  "tracking_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => orderPackages.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    location: text("location"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    raw: jsonb("raw"),
    createdAt,
  },
  (t) => [index("tracking_events_package_idx").on(t.packageId, t.occurredAt)],
);

/* ───────────────────────── Receipts + stamps earned ───────────────────────── */

export const userStamps = pgTable(
  "user_stamps",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    stampId: uuid("stamp_id")
      .notNull()
      .references(() => stamps.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    earnedAt: createdAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.stampId] })],
);

export const orderSlips = pgTable("order_slips", {
  orderId: uuid("order_id")
    .primaryKey()
    .references(() => orders.id, { onDelete: "cascade" }),
  /** Reading stats frozen at print time. */
  statsSnapshot: jsonb("stats_snapshot").notNull(),
  stampIds: uuid("stamp_ids")
    .array()
    .notNull()
    .default(sql`'{}'::uuid[]`),
  /** Unguessable id for the public receipt page; only used when shared. */
  shareToken: text("share_token").notNull().unique(),
  shared: boolean("shared").notNull().default(false),
  printedAt: createdAt,
});

/* ───────────────────────── Discovery ───────────────────────── */

export const savedLists = pgTable(
  "saved_lists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt,
  },
  (t) => [
    index("saved_lists_user_idx").on(t.userId),
    // One default list per reader, even when two requests create it at once.
    uniqueIndex("saved_lists_one_default_uq").on(t.userId).where(sql`${t.isDefault}`),
  ],
);

export const savedItems = pgTable(
  "saved_items",
  {
    listId: uuid("list_id")
      .notNull()
      .references(() => savedLists.id, { onDelete: "cascade" }),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "cascade" }),
    addedAt: createdAt,
  },
  (t) => [primaryKey({ columns: [t.listId, t.editionId] })],
);

export const priceAlerts = pgTable(
  "price_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "cascade" }),
    maxPriceMinor: money("max_price_minor"),
    usedOk: boolean("used_ok").notNull().default(true),
    withMarginaliaOnly: boolean("with_marginalia_only").notNull().default(false),
    active: boolean("active").notNull().default(true),
    lastTriggeredAt: timestamp("last_triggered_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("price_alerts_edition_active_idx").on(t.editionId).where(sql`${t.active}`),
    unique("price_alerts_user_edition_uq").on(t.userId, t.editionId),
  ],
);

export const followTarget = pgEnum("follow_target", ["author", "publisher", "seller"]);

export const follows = pgTable(
  "follows",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: followTarget("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.targetType, t.targetId] }),
    index("follows_target_idx").on(t.targetType, t.targetId),
  ],
);

export const reviewStatus = pgEnum("review_status", ["published", "hidden", "pending"]);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    editionId: uuid("edition_id")
      .notNull()
      .references(() => editions.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    title: text("title"),
    body: text("body"),
    /** The language the reader wrote in ("en" or "es"), and the review in the other one when there is a translation. */
    language: text("language"),
    titleTranslated: text("title_translated"),
    bodyTranslated: text("body_translated"),
    verifiedPurchase: boolean("verified_purchase").notNull().default(false),
    boughtCondition: text("bought_condition"),
    helpfulCount: integer("helpful_count").notNull().default(0),
    status: reviewStatus("status").notNull().default("published"),
    createdAt,
    updatedAt,
  },
  (t) => [
    unique("reviews_user_edition_uq").on(t.userId, t.editionId),
    index("reviews_edition_idx").on(t.editionId, t.createdAt),
    check("reviews_rating_range", sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

/** One helpful vote per reader per review. */
export const reviewVotes = pgTable(
  "review_votes",
  {
    reviewId: uuid("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.reviewId, t.userId] })],
);

export const recommendationReason = pgEnum("recommendation_reason", [
  "bought_together",
  "similar",
  "same_author",
  "same_publisher",
  "stamp_affinity",
  "has_marginalia",
]);

/** Precomputed nightly. */
export const recommendations = pgTable(
  "recommendations",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    score: real("score").notNull(),
    reason: recommendationReason("reason").notNull(),
    computedAt: createdAt,
  },
  (t) => [primaryKey({ columns: [t.userId, t.workId] }), index("recommendations_user_score_idx").on(t.userId, t.score)],
);

/* ───────────────────────── Operations ───────────────────────── */

export const botConversations = pgTable(
  "bot_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    locale: text("locale").notNull().default("en"),
    messages: jsonb("messages").notNull().default(sql`'[]'::jsonb`),
    handedOff: boolean("handed_off").notNull().default(false),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("bot_conversations_user_idx").on(t.userId),
    index("bot_conversations_handed_off_idx").on(t.updatedAt).where(sql`${t.handedOff}`),
  ],
);

export const caseStatus = pgEnum("case_status", ["open", "in_review", "resolved", "dismissed"]);

export const moderationCases = pgTable(
  "moderation_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    reason: text("reason").notNull(),
    status: caseStatus("status").notNull().default("open"),
    assignedTo: text("assigned_to").references(() => users.id, { onDelete: "set null" }),
    resolution: text("resolution"),
    createdAt,
    updatedAt,
  },
  (t) => [index("moderation_cases_status_idx").on(t.status, t.createdAt)],
);

/** Every admin and seller action is logged. Append-only (trigger in migration). */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorUserId: text("actor_user_id"),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    subjectType: text("subject_type"),
    subjectId: text("subject_id"),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    metadata: jsonb("metadata"),
    createdAt,
  },
  (t) => [
    index("audit_log_actor_idx").on(t.actorUserId, t.createdAt),
    index("audit_log_subject_idx").on(t.subjectType, t.subjectId),
  ],
);

export type ListingCondition = (typeof listings.$inferSelect)["condition"];
