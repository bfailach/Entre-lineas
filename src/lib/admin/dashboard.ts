import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

const PAID = sql`('paid', 'partially_shipped', 'shipped', 'delivered')`;

export type Dashboard = {
  sales7: { orders: number; gmvMinor: number; commissionMinor: number };
  salesPrev7: { orders: number; gmvMinor: number };
  awaitingShipment: number;
  lateShipments: number;
  openCases: number;
  payoutsDue: { count: number; netMinor: number };
  refundsPending: number;
  sellersPending: number;
  promotionsLive: number;
  promotionsUpcoming: number;
};

export async function dashboard(): Promise<Dashboard> {
  const [r] = await db.execute<{
    o7: number; g7: number; c7: number; op: number; gp: number; await_ship: number; late: number; cases: number;
    due_n: number; due_net: number; refunds: number; pending: number; live: number; upcoming: number;
  }>(sql`
    SELECT
      (SELECT count(*) FROM orders WHERE status IN ${PAID} AND created_at >= now() - interval '7 days')::int AS o7,
      (SELECT COALESCE(sum(total_minor), 0) FROM orders WHERE status IN ${PAID} AND created_at >= now() - interval '7 days')::float8 AS g7,
      (SELECT COALESCE(sum(p.commission_minor), 0) FROM payouts p JOIN order_packages op ON op.id = p.package_id JOIN orders o ON o.id = op.order_id
        WHERE o.status IN ${PAID} AND o.created_at >= now() - interval '7 days')::float8 AS c7,
      (SELECT count(*) FROM orders WHERE status IN ${PAID} AND created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days')::int AS op,
      (SELECT COALESCE(sum(total_minor), 0) FROM orders WHERE status IN ${PAID} AND created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days')::float8 AS gp,
      (SELECT count(*) FROM order_packages op JOIN orders o ON o.id = op.order_id WHERE o.status IN ${PAID} AND op.status = 'preparing')::int AS await_ship,
      (SELECT count(*) FROM order_packages op JOIN orders o ON o.id = op.order_id
        WHERE o.status IN ${PAID} AND op.status = 'preparing' AND o.created_at < now() - interval '3 days')::int AS late,
      (SELECT count(*) FROM moderation_cases WHERE status IN ('open', 'in_review'))::int AS cases,
      (SELECT count(*) FROM payouts WHERE status = 'scheduled' AND release_after <= now())::int AS due_n,
      (SELECT COALESCE(sum(net_minor), 0) FROM payouts WHERE status = 'scheduled' AND release_after <= now())::float8 AS due_net,
      (SELECT count(*) FROM refunds WHERE status = 'requested')::int AS refunds,
      (SELECT count(*) FROM sellers WHERE verification_status = 'pending')::int AS pending,
      (SELECT count(*) FROM promotions WHERE active AND seller_id IS NULL AND starts_at <= now() AND ends_at > now())::int AS live,
      (SELECT count(*) FROM promotions WHERE active AND seller_id IS NULL AND starts_at > now())::int AS upcoming`);
  return {
    sales7: { orders: r.o7, gmvMinor: Number(r.g7), commissionMinor: Number(r.c7) },
    salesPrev7: { orders: r.op, gmvMinor: Number(r.gp) },
    awaitingShipment: r.await_ship,
    lateShipments: r.late,
    openCases: r.cases,
    payoutsDue: { count: r.due_n, netMinor: Number(r.due_net) },
    refundsPending: r.refunds,
    sellersPending: r.pending,
    promotionsLive: r.live,
    promotionsUpcoming: r.upcoming,
  };
}
