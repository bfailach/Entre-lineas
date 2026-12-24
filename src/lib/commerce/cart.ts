import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { cartItems, carts } from "@/db/schema";
import { serverCookie } from "@/lib/cookie-policy";
import { getActivePromotions, loadActivePromotions } from "@/lib/catalog/queries";
import { buildQuote, type Quote, type QuoteLine } from "./quote";

/**
 * Carts. Signed-in readers keep their cart in Postgres; guests keep a small
 * cookie (listing ids and quantities only, nothing priced) that is merged
 * into their account cart when they sign in.
 */
export const GUEST_COOKIE = "el_cart";
export const MAX_LINES = 30;
export const MAX_QTY = 20;

const guestSchema = z
  .array(z.object({ l: z.uuid(), q: z.number().int().min(1).max(MAX_QTY) }))
  .max(MAX_LINES);
export type GuestLine = z.infer<typeof guestSchema>[number];

export async function readGuestCart(): Promise<GuestLine[]> {
  const raw = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = guestSchema.safeParse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function writeGuestCart(lines: GuestLine[]) {
  const jar = await cookies();
  if (lines.length === 0) {
    jar.delete(GUEST_COOKIE);
    return;
  }
  jar.set(GUEST_COOKIE, Buffer.from(JSON.stringify(lines.slice(0, MAX_LINES))).toString("base64url"), {
    ...serverCookie,
    maxAge: 60 * 60 * 24 * 30,
  });
}

async function cartIdFor(userId: string): Promise<string> {
  const [row] = await db
    .insert(carts)
    .values({ userId })
    .onConflictDoUpdate({ target: carts.userId, set: { updatedAt: new Date() } })
    .returning({ id: carts.id });
  return row.id;
}

/** Sets a line's quantity (0 removes it). `mode: "add"` adds to what is there. */
export async function setCartLine(userId: string | null, listingId: string, qty: number, mode: "set" | "add" = "set") {
  if (!z.uuid().safeParse(listingId).success) return;
  const clamp = (n: number) => Math.max(0, Math.min(MAX_QTY, Math.trunc(n)));

  if (!userId) {
    const lines = await readGuestCart();
    const i = lines.findIndex((l) => l.l === listingId);
    const next = clamp(mode === "add" ? (lines[i]?.q ?? 0) + qty : qty);
    if (i >= 0) {
      if (next === 0) lines.splice(i, 1);
      else lines[i].q = next;
    } else if (next > 0 && lines.length < MAX_LINES) {
      lines.push({ l: listingId, q: next });
    }
    await writeGuestCart(lines);
    return;
  }

  const cartId = await cartIdFor(userId);
  if (mode === "set" && clamp(qty) === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.listingId, listingId)));
    return;
  }
  const [{ n }] = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM cart_items WHERE cart_id = ${cartId}`);
  const exists = await db.query.cartItems.findFirst({
    where: and(eq(cartItems.cartId, cartId), eq(cartItems.listingId, listingId)),
  });
  if (!exists && n >= MAX_LINES) return;
  const next = clamp(mode === "add" ? (exists?.qty ?? 0) + qty : qty);
  if (next === 0) return;
  await db
    .insert(cartItems)
    .values({ cartId, listingId, qty: next })
    .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.listingId], set: { qty: next } });
}

/** Moves a guest cookie cart into the account cart, then clears the cookie. */
export async function mergeGuestCart(userId: string) {
  const guest = await readGuestCart();
  if (guest.length === 0) return;
  for (const g of guest) await setCartLine(userId, g.l, g.q, "add");
  await writeGuestCart([]);
}

type LineRow = {
  listing_id: string;
  qty: number;
  edition_id: string;
  edition_slug: string;
  title: string;
  title_es: string | null;
  cover_front_url: string | null;
  authors: string | null;
  cover_style: string;
  condition: string;
  price_minor: number;
  currency: string;
  stock: number;
  status: string;
  handling_days: number;
  category_slugs: string[];
  seller_id: string;
  seller_name: string;
  seller_city: string;
};

const lineSelect = sql`
  l.id AS listing_id, e.id AS edition_id, e.slug AS edition_slug, e.title, e.title_es, e.cover_front_url,
  e.cover_style::text AS cover_style,
  (SELECT string_agg(a.name, ', ' ORDER BY wa.position) FROM work_authors wa JOIN authors a ON a.id = wa.author_id
    WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors,
  l.condition::text AS condition, l.price_minor::float8 AS price_minor, l.currency, l.stock,
  -- A shop that is suspended or not yet verified can't sell, whatever its listings say.
  CASE WHEN s.verification_status = 'verified' THEN l.status::text ELSE 'paused' END AS status,
  l.handling_days, s.id AS seller_id, s.display_name AS seller_name, s.city AS seller_city,
  COALESCE((SELECT array_agg(c.slug) FROM work_categories wc JOIN categories c ON c.id = wc.category_id
    WHERE wc.work_id = e.work_id), '{}') AS category_slugs`;

function toLine(r: LineRow): QuoteLine {
  return {
    listingId: r.listing_id,
    editionId: r.edition_id,
    editionSlug: r.edition_slug,
    title: r.title,
    titleEs: r.title_es,
    coverFrontUrl: r.cover_front_url,
    authors: r.authors,
    coverStyle: r.cover_style,
    condition: r.condition,
    priceMinor: Number(r.price_minor),
    currency: r.currency,
    qty: r.qty,
    stock: r.stock,
    status: r.status,
    handlingDays: r.handling_days,
    categorySlugs: r.category_slugs ?? [],
    sellerId: r.seller_id,
    sellerName: r.seller_name,
    sellerCity: r.seller_city,
  };
}

type Executor = Pick<typeof db, "execute">;

export async function getCartLines(userId: string | null, exec: Executor = db): Promise<QuoteLine[]> {
  if (userId) {
    const rows = await exec.execute<LineRow>(sql`
      SELECT ${lineSelect}, ci.qty
      FROM carts ct
      JOIN cart_items ci ON ci.cart_id = ct.id
      JOIN listings l ON l.id = ci.listing_id
      JOIN editions e ON e.id = l.edition_id
      JOIN sellers s ON s.id = l.seller_id
      WHERE ct.user_id = ${userId}
      ORDER BY s.display_name, ci.created_at`);
    return rows.map(toLine);
  }
  const guest = await readGuestCart();
  if (guest.length === 0) return [];
  const ids = guest.map((g) => g.l);
  const rows = await db.execute<Omit<LineRow, "qty">>(sql`
    SELECT ${lineSelect}
    FROM listings l
    JOIN editions e ON e.id = l.edition_id
    JOIN sellers s ON s.id = l.seller_id
    WHERE l.id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
    ORDER BY s.display_name`);
  const qty = new Map(guest.map((g) => [g.l, g.q]));
  return rows.map((r) => toLine({ ...r, qty: qty.get(r.listing_id) ?? 1 }));
}

export async function promotionsForQuote({ fresh = false } = {}) {
  const promos = await (fresh ? loadActivePromotions() : getActivePromotions());
  return promos.map((p) => ({ ...p, startsAt: new Date(p.startsAt), endsAt: new Date(p.endsAt) }));
}

export async function getCartQuote(userId: string | null, buyerCity: string | null): Promise<Quote> {
  const [lines, promos] = await Promise.all([getCartLines(userId), promotionsForQuote()]);
  return buildQuote(lines, promos, buyerCity);
}

export async function cartCount(userId: string | null): Promise<number> {
  if (!userId) return (await readGuestCart()).reduce((a, l) => a + l.q, 0);
  const [{ n }] = await db.execute<{ n: number }>(sql`
    SELECT COALESCE(sum(ci.qty), 0)::int AS n FROM carts ct JOIN cart_items ci ON ci.cart_id = ct.id WHERE ct.user_id = ${userId}`);
  return n;
}
