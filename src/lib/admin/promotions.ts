import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { nextOccurrence, type SpecialDayLike } from "@/lib/admin/special-days";

export type AdminPromotion = {
  id: string;
  slug: string;
  nameEn: string;
  nameEs: string;
  bannerEn: string | null;
  bannerEs: string | null;
  startsAt: string;
  endsAt: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  scope: "all" | "new" | "used" | "category" | "seller" | "edition";
  scopeRef: string | null;
  specialDayId: string | null;
  stampCode: string | null;
  active: boolean;
  state: "live" | "upcoming" | "paused" | "ended";
  ordersCount: number;
  discountGivenMinor: number;
};

export async function listPromotions(): Promise<AdminPromotion[]> {
  const rows = await db.execute<{
    id: string; slug: string; name_en: string; name_es: string; banner_en: string | null; banner_es: string | null;
    starts_at: string; ends_at: string; discount_type: "percent" | "fixed"; discount_value: number; scope: AdminPromotion["scope"];
    scope_ref: string | null; special_day_id: string | null; stamp_code: string | null; active: boolean; state: AdminPromotion["state"]; orders: number; given: number;
  }>(sql`
    SELECT p.id, p.slug, p.name_en, p.name_es, p.banner_en, p.banner_es, p.starts_at::text, p.ends_at::text,
      p.discount_type, p.discount_value::float8 AS discount_value, p.scope, p.scope_ref, p.special_day_id, st.code AS stamp_code, p.active,
      CASE WHEN p.ends_at <= now() THEN 'ended' WHEN NOT p.active THEN 'paused' WHEN p.starts_at > now() THEN 'upcoming' ELSE 'live' END AS state,
      (SELECT count(DISTINCT op.order_id) FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN orders o ON o.id = op.order_id
        WHERE oi.promotion_id = p.id AND o.status IN ('paid', 'partially_shipped', 'shipped', 'delivered'))::int AS orders,
      (SELECT COALESCE(sum(oi.discount_minor), 0) FROM order_items oi JOIN order_packages op ON op.id = oi.package_id JOIN orders o ON o.id = op.order_id
        WHERE oi.promotion_id = p.id AND o.status IN ('paid', 'partially_shipped', 'shipped', 'delivered'))::float8 AS given
    FROM promotions p LEFT JOIN stamps st ON st.id = p.stamp_id
    WHERE p.seller_id IS NULL
    ORDER BY (p.ends_at < now()), p.starts_at`);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    nameEn: r.name_en,
    nameEs: r.name_es,
    bannerEn: r.banner_en,
    bannerEs: r.banner_es,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    discountType: r.discount_type,
    discountValue: Number(r.discount_value),
    scope: r.scope,
    scopeRef: r.scope_ref,
    specialDayId: r.special_day_id,
    stampCode: r.stamp_code,
    active: r.active,
    state: r.state,
    ordersCount: r.orders,
    discountGivenMinor: Number(r.given),
  }));
}

export async function getPromotion(id: string): Promise<AdminPromotion | null> {
  return (await listPromotions()).find((p) => p.id === id) ?? null;
}

export type SpecialDay = SpecialDayLike & { id: string; slug: string; nameEn: string; nameEs: string };

export async function specialDays(): Promise<(SpecialDay & { next: string | null })[]> {
  const rows = await db.execute<{ id: string; slug: string; name_en: string; name_es: string; month: number | null; day: number | null; on_date: string | null }>(sql`
    SELECT id, slug, name_en, name_es, month, day, on_date::text FROM special_days`);
  const today = new Date();
  return rows
    .map((r) => {
      const d: SpecialDay = { id: r.id, slug: r.slug, nameEn: r.name_en, nameEs: r.name_es, month: r.month, day: r.day, onDate: r.on_date };
      return { ...d, next: nextOccurrence(d, today) };
    })
    .sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999"));
}

/** Form input for the builder. Dates are Bogotá calendar days; a promotion runs from 00:00 of the first to 23:59 of the last. */
export const promotionInput = z
  .object({
    nameEn: z.string().trim().min(3).max(80),
    nameEs: z.string().trim().min(3).max(80),
    bannerEn: z.string().trim().max(120).optional().default(""),
    bannerEs: z.string().trim().max(120).optional().default(""),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    discountType: z.enum(["percent", "fixed"]),
    discountValue: z.coerce.number().int().positive(),
    scope: z.enum(["all", "new", "used", "category", "seller", "edition"]),
    scopeRef: z.string().trim().max(80).optional().default(""),
    specialDayId: z.union([z.uuid(), z.literal("")]).optional().default(""),
    stamp: z.enum(["on", ""]).optional().default(""),
    active: z.enum(["on", ""]).optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.endDate < v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "endBeforeStart" });
    if (v.discountType === "percent" && (v.discountValue < 1 || v.discountValue > 90)) ctx.addIssue({ code: "custom", path: ["discountValue"], message: "percentRange" });
    if (["category", "seller", "edition"].includes(v.scope) && !v.scopeRef) ctx.addIssue({ code: "custom", path: ["scopeRef"], message: "scopeRefRequired" });
  });
export type PromotionInput = z.infer<typeof promotionInput>;

/** Bogotá is UTC−5 all year (no daylight saving). */
export const bogotaStart = (date: string) => `${date}T05:00:00.000Z`;
export const bogotaEndExclusive = (date: string) => new Date(Date.parse(`${date}T05:00:00.000Z`) + 86_400_000).toISOString();

export class PromotionError extends Error {
  constructor(public code: "scopeRef" | "slugTaken") {
    super(code);
  }
}

/** Creates or updates a platform promotion. Returns its id. */
export async function savePromotion(adminId: string, input: PromotionInput, id?: string): Promise<string> {
  return db.transaction(async (tx) => {
    // Scope refs are stored as the ids the pricing code compares against.
    let scopeRef: string | null = null;
    if (input.scope === "category") {
      const [c] = await tx.execute<{ slug: string }>(sql`SELECT slug FROM categories WHERE slug = ${input.scopeRef}`);
      if (!c) throw new PromotionError("scopeRef");
      scopeRef = c.slug;
    } else if (input.scope === "seller") {
      const [s] = await tx.execute<{ id: string }>(sql`SELECT id FROM sellers WHERE slug = ${input.scopeRef} OR id::text = ${input.scopeRef}`);
      if (!s) throw new PromotionError("scopeRef");
      scopeRef = s.id;
    } else if (input.scope === "edition") {
      const [e] = await tx.execute<{ id: string }>(sql`SELECT id FROM editions WHERE slug = ${input.scopeRef} OR isbn13 = ${input.scopeRef} OR id::text = ${input.scopeRef}`);
      if (!e) throw new PromotionError("scopeRef");
      scopeRef = e.id;
    }
    const value = input.discountType === "fixed" ? input.discountValue * 100 : input.discountValue; // fixed amounts are typed in pesos
    const startsAt = bogotaStart(input.startDate);
    const endsAt = bogotaEndExclusive(input.endDate);
    const year = input.startDate.slice(0, 4);
    const baseSlug = `${input.nameEn}-${year}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    const fields = sql`
      name_en = ${input.nameEn}, name_es = ${input.nameEs}, banner_en = ${input.bannerEn || null}, banner_es = ${input.bannerEs || null},
      starts_at = ${startsAt}, ends_at = ${endsAt}, discount_type = ${input.discountType}, discount_value = ${value},
      scope = ${input.scope}, scope_ref = ${scopeRef}, special_day_id = ${input.specialDayId || null}, active = ${input.active === "on"}, updated_at = now()`;

    let promoId = id;
    if (promoId) {
      const [row] = await tx.execute<{ id: string }>(sql`UPDATE promotions SET ${fields} WHERE id = ${promoId} AND seller_id IS NULL RETURNING id`);
      if (!row) throw new PromotionError("scopeRef");
    } else {
      let slug = baseSlug;
      for (let n = 2; (await tx.execute(sql`SELECT 1 FROM promotions WHERE slug = ${slug}`)).length; n++) slug = `${baseSlug}-${n}`;
      const [row] = await tx.execute<{ id: string }>(sql`
        INSERT INTO promotions (slug, name_en, name_es, starts_at, ends_at, discount_type, discount_value, scope)
        VALUES (${slug}, ${input.nameEn}, ${input.nameEs}, ${startsAt}, ${endsAt}, ${input.discountType}, ${value}, ${input.scope}) RETURNING id`);
      promoId = row.id;
      await tx.execute(sql`UPDATE promotions SET ${fields} WHERE id = ${promoId}`);
    }

    // An event stamp for buying during the promotion: created once, kept if switched off later.
    if (input.stamp === "on") {
      const [has] = await tx.execute<{ stamp_id: string | null; slug: string }>(sql`SELECT stamp_id, slug FROM promotions WHERE id = ${promoId}`);
      if (!has.stamp_id) {
        const code = has.slug.toUpperCase().slice(0, 40);
        const [st] = await tx.execute<{ id: string }>(sql`
          INSERT INTO stamps (code, kind, label_en, label_es, rule) VALUES (${code}, 'event', ${`${input.nameEn} ${year}`}, ${`${input.nameEs} ${year}`}, '{"type":"promotion"}'::jsonb)
          ON CONFLICT (code) DO UPDATE SET label_en = EXCLUDED.label_en RETURNING id`);
        await tx.execute(sql`UPDATE promotions SET stamp_id = ${st.id} WHERE id = ${promoId}`);
      }
    }
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', ${id ? "promotion.update" : "promotion.create"}, 'promotion', ${promoId}, ${JSON.stringify({ ...input, scopeRef })}::jsonb)`);
    return promoId!;
  });
}

export async function setPromotionActive(adminId: string, id: string, active: boolean) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE promotions SET active = ${active}, updated_at = now() WHERE id = ${id} AND seller_id IS NULL`);
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id)
      VALUES (${adminId}, 'admin', ${active ? "promotion.activate" : "promotion.pause"}, 'promotion', ${id})`);
  });
}

/** Other live-or-upcoming promotions whose windows overlap. Promotions don't stack: the best one wins per book. */
export async function overlapping(startsAt: string, endsAt: string, exceptId?: string) {
  return db.execute<{ id: string; name_en: string; name_es: string }>(sql`
    SELECT id, name_en, name_es FROM promotions
    WHERE seller_id IS NULL AND active AND starts_at < ${endsAt} AND ends_at > ${startsAt} ${exceptId ? sql`AND id <> ${exceptId}` : sql``}`);
}
