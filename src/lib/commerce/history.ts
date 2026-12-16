import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export type OrderListItem = { number: string; status: string; totalMinor: number; currency: string; createdAt: string; items: number; titles: string[] };

export async function listOrders(userId: string, limit = 50): Promise<OrderListItem[]> {
  const rows = await db.execute<{ number: string; status: string; total: number; currency: string; created_at: string; items: number; titles: string[] }>(sql`
    SELECT o.number, o.status::text AS status, o.total_minor::float8 AS total, o.currency, o.created_at::text AS created_at,
      COALESCE(SUM(oi.qty), 0)::int AS items,
      (array_agg(e.title ORDER BY e.title))[1:3] AS titles
    FROM orders o
    JOIN order_packages op ON op.order_id = o.id
    JOIN order_items oi ON oi.package_id = op.id
    JOIN listings l ON l.id = oi.listing_id JOIN editions e ON e.id = l.edition_id
    WHERE o.user_id = ${userId}
    GROUP BY o.id ORDER BY o.created_at DESC LIMIT ${limit}`);
  return rows.map((r) => ({ number: r.number, status: r.status, totalMinor: Number(r.total), currency: r.currency, createdAt: r.created_at, items: r.items, titles: r.titles ?? [] }));
}

export type OrderDetail = {
  number: string;
  status: string;
  currency: string;
  subtotalMinor: number;
  shippingMinor: number;
  discountMinor: number;
  totalMinor: number;
  createdAt: string;
  city: string | null;
  recipient: string | null;
  payment: { provider: string; method: string; status: string } | null;
  hasReceipt: boolean;
  packages: {
    id: string;
    sellerName: string;
    sellerCity: string;
    status: string;
    etaFrom: string | null;
    etaTo: string | null;
    carrier: string | null;
    trackingNumber: string | null;
    events: { status: string; location: string | null; at: string }[];
    items: { title: string; slug: string; qty: number; unitPriceMinor: number; discountMinor: number; condition: string; coverStyle: string; coverFrontUrl: string | null; copyId: string | null }[];
  }[];
};

export async function getOrder(userId: string, number: string): Promise<OrderDetail | null> {
  const [o] = await db.execute<{ id: string; number: string; status: string; currency: string; subtotal: number; shipping: number; discount: number; total: number; created_at: string; city: string | null; recipient: string | null }>(sql`
    SELECT o.id, o.number, o.status::text AS status, o.currency, o.subtotal_minor::float8 AS subtotal, o.shipping_minor::float8 AS shipping,
      o.discount_minor::float8 AS discount, o.total_minor::float8 AS total, o.created_at::text AS created_at, a.city, a.recipient_name AS recipient
    FROM orders o LEFT JOIN addresses a ON a.id = o.shipping_address_id
    WHERE o.number = ${number} AND o.user_id = ${userId}`);
  if (!o) return null;
  const [pkgs, items, events, pays, slip] = await Promise.all([
    db.execute<{ id: string; seller_name: string; seller_city: string; status: string; eta_from: string | null; eta_to: string | null; carrier: string | null; tracking_number: string | null }>(sql`
      SELECT op.id, s.display_name AS seller_name, s.city AS seller_city, op.status::text AS status, op.eta_from::text AS eta_from,
        op.eta_to::text AS eta_to, op.carrier, op.tracking_number
      FROM order_packages op JOIN sellers s ON s.id = op.seller_id WHERE op.order_id = ${o.id} ORDER BY s.display_name`),
    db.execute<{ package_id: string; title: string; slug: string; qty: number; unit: number; discount: number; condition: string; cover_style: string; cover_front_url: string | null; copy_id: string | null }>(sql`
      SELECT oi.package_id, oi.copy_id, e.title, e.slug, oi.qty, oi.unit_price_minor::float8 AS unit, oi.discount_minor::float8 AS discount,
        l.condition::text AS condition, e.cover_style::text AS cover_style, e.cover_front_url
      FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN listings l ON l.id = oi.listing_id
      JOIN editions e ON e.id = l.edition_id WHERE op.order_id = ${o.id} ORDER BY e.title`),
    db.execute<{ package_id: string; status: string; location: string | null; at: string }>(sql`
      SELECT te.package_id, te.status, te.location, te.occurred_at::text AS at FROM tracking_events te
      JOIN order_packages op ON op.id = te.package_id WHERE op.order_id = ${o.id} ORDER BY te.occurred_at`),
    db.execute<{ provider: string; method: string; status: string }>(sql`
      SELECT provider::text AS provider, method, status::text AS status FROM payments WHERE order_id = ${o.id} ORDER BY created_at DESC LIMIT 1`),
    db.execute<{ order_id: string }>(sql`SELECT order_id FROM order_slips WHERE order_id = ${o.id}`),
  ]);
  return {
    number: o.number,
    status: o.status,
    currency: o.currency,
    subtotalMinor: Number(o.subtotal),
    shippingMinor: Number(o.shipping),
    discountMinor: Number(o.discount),
    totalMinor: Number(o.total),
    createdAt: o.created_at,
    city: o.city,
    recipient: o.recipient,
    payment: pays[0] ?? null,
    hasReceipt: slip.length > 0,
    packages: pkgs.map((p) => ({
      id: p.id,
      sellerName: p.seller_name,
      sellerCity: p.seller_city,
      status: p.status,
      etaFrom: p.eta_from,
      etaTo: p.eta_to,
      carrier: p.carrier,
      trackingNumber: p.tracking_number,
      events: events.filter((e) => e.package_id === p.id).map((e) => ({ status: e.status, location: e.location, at: e.at })),
      items: items
        .filter((i) => i.package_id === p.id)
        .map((i) => ({ title: i.title, slug: i.slug, qty: i.qty, unitPriceMinor: Number(i.unit), discountMinor: Number(i.discount), condition: i.condition, coverStyle: i.cover_style, coverFrontUrl: i.cover_front_url, copyId: i.copy_id })),
    })),
  };
}
