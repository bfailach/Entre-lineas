"use server";
import { and, eq, sql } from "drizzle-orm";
import { refresh, revalidateTag } from "next/cache";
import { actionLocale } from "@/lib/action-locale";
import { z } from "zod";
import { db } from "@/db";
import { auditLog, listings } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { afterOrderChange } from "@/lib/commerce/after-commit";
import { ShipError, shipPackage } from "@/lib/commerce/orders";
import { CARRIERS, canEditListings, sellerContext } from "@/lib/commerce/seller";
import { after } from "next/server";
import { deliverQueuedEmails } from "@/lib/email/outbox";
import { toMinor } from "@/lib/money";
import { checkAlerts } from "@/lib/reader/alerts";
import { isValidIsbn13 } from "@/lib/text";

async function seller(form: FormData, needsEdit = false) {
  const session = await getSession();
  const locale = await actionLocale();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next: "/sell" } }, locale });
  const ctx = await sellerContext(session!.user.id, String(form.get("sellerId") ?? "") || undefined);
  if (!ctx || (needsEdit && !canEditListings(ctx.role))) redirect({ href: "/sell", locale });
  // Unverified, rejected and suspended sellers can't publish or change listings.
  if (needsEdit && !ctx!.verified) redirect({ href: { pathname: "/sell/listings", query: { error: "notVerified" } }, locale });
  return { user: session!.user, ctx: ctx!, locale };
}

const shipSchema = z.object({
  packageId: z.uuid(),
  carrier: z.enum(CARRIERS),
  trackingNumber: z.string().trim().regex(/^[A-Za-z0-9-]{4,40}$/),
});

export async function shipAction(form: FormData) {
  const { user, locale } = await seller(form);
  const parsed = shipSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return redirect({ href: { pathname: "/sell", query: { error: "tracking", pkg: String(form.get("packageId") ?? "") } }, locale });
  try {
    await shipPackage({ userId: user.id, ...parsed.data });
  } catch (err) {
    if (err instanceof ShipError) return redirect({ href: { pathname: "/sell", query: { error: "ship" } }, locale });
    throw err;
  }
  afterOrderChange();
  redirect({ href: { pathname: "/sell", query: { shipped: "1" } }, locale });
}

const statusEdit = z.enum(["active", "paused", "removed"]);
const updateSchema = z.object({
  listingId: z.uuid(),
  price: z.coerce.number().int().min(1000).max(50_000_000),
  stock: z.coerce.number().int().min(0).max(9999),
  status: statusEdit,
});

export async function updateListingAction(form: FormData) {
  const { user, ctx, locale } = await seller(form, true);
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return redirect({ href: { pathname: "/sell/listings", query: { error: "invalid" } }, locale });
  const { listingId, price, stock, status } = parsed.data;
  const current = await db.query.listings.findFirst({ where: and(eq(listings.id, listingId), eq(listings.sellerId, ctx.id)) });
  if (!current) return redirect({ href: "/sell/listings", locale });
  if (current.condition !== "new" && stock > 1) return redirect({ href: { pathname: "/sell/listings", query: { error: "usedStock" } }, locale });
  const nextStatus = status === "active" && stock === 0 ? "sold_out" : status;
  await db
    .update(listings)
    .set({ priceMinor: toMinor(price), stock, status: nextStatus, updatedAt: new Date() })
    .where(and(eq(listings.id, listingId), eq(listings.sellerId, ctx.id)));
  after(() => checkAlerts([current.editionId]).then(() => deliverQueuedEmails()).catch((e) => console.error("[alerts]", e)));
  await db.insert(auditLog).values({ actorUserId: user.id, action: "listing.update", subjectType: "listing", subjectId: listingId, metadata: { price, stock, status: nextStatus, before: { price: current.priceMinor, stock: current.stock, status: current.status } } });
  revalidateTag("catalog", "max");
  refresh();
}

const createSchema = z.object({
  isbn: z.string().trim().transform((s) => s.replace(/[-\s]/g, "")),
  condition: z.enum(["new", "like_new", "very_good", "good", "acceptable"]),
  price: z.coerce.number().int().min(1000).max(50_000_000),
  stock: z.coerce.number().int().min(1).max(9999),
  handlingDays: z.coerce.number().int().min(1).max(10),
  conditionNotes: z.string().trim().max(500).optional().default(""),
  signed: z.literal("on").optional(),
  firstEdition: z.literal("on").optional(),
});

export async function createListingAction(form: FormData) {
  const { user, ctx, locale } = await seller(form, true);
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  const fail = (error: string) => redirect({ href: { pathname: "/sell/listings", query: { error, new: "1" } }, locale });
  if (!parsed.success) return fail("invalid");
  const d = parsed.data;
  if (!isValidIsbn13(d.isbn)) return fail("isbn");
  const [edition] = await db.execute<{ id: string }>(sql`SELECT id FROM editions WHERE isbn13 = ${d.isbn}`);
  if (!edition) return fail("unknownIsbn");
  if (d.condition !== "new" && d.stock > 1) return fail("usedStock");
  const [row] = await db
    .insert(listings)
    .values({
      editionId: edition.id,
      sellerId: ctx.id,
      condition: d.condition,
      priceMinor: toMinor(d.price),
      stock: d.stock,
      handlingDays: d.handlingDays,
      conditionNotes: d.conditionNotes || null,
      conditionNotesLanguage: d.conditionNotes ? locale : null,
      signed: d.signed === "on",
      firstEdition: d.firstEdition === "on",
      status: "active",
    })
    .returning({ id: listings.id });
  after(() => checkAlerts([edition.id]).then(() => deliverQueuedEmails()).catch((e) => console.error("[alerts]", e)));
  await db.insert(auditLog).values({ actorUserId: user.id, action: "listing.create", subjectType: "listing", subjectId: row.id, metadata: { isbn: d.isbn, price: d.price } });
  revalidateTag("catalog", "max");
  redirect({ href: { pathname: "/sell/listings", query: { created: "1" } }, locale });
}
