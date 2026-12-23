import { z } from "zod";

export const SORTS = ["relevance", "price_asc", "price_desc", "newest", "rating", "notes"] as const;
export const USED_CONDITIONS = ["like_new", "very_good", "good", "acceptable"] as const;
export const SELLER_KINDS = ["bookshop", "reader", "publisher"] as const;
export const LANGUAGES = ["es", "en", "pt", "fr"] as const;
export const ARRIVES = ["tomorrow", "3d"] as const;
export const PAGE_SIZE = 24;

const list = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const arr = v === undefined ? [] : Array.isArray(v) ? v : v.split(",");
      return [...new Set(arr.filter((x): x is T[number] => (values as readonly string[]).includes(x)))];
    });

const flag = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (Array.isArray(v) ? v[0] : v) === "1");

const one = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const s = Array.isArray(v) ? v[0] : v;
      return s && (values as readonly string[]).includes(s) ? (s as T[number]) : undefined;
    });

/** Whole pesos in the URL; "15.000", "15,000" and "15000" all parse. */
const pesos = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => {
    const s = (Array.isArray(v) ? v[0] : v)?.replace(/[^\d]/g, "");
    if (!s) return undefined;
    const n = Number(s);
    return Number.isSafeInteger(n) && n > 0 && n < 100_000_000 ? n : undefined;
  });

const schema = z.object({
  q: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 120) || undefined),
  type: list(["new", "used"] as const),
  notes: flag,
  signed: flag,
  cond: list(USED_CONDITIONS),
  arrives: one(ARRIVES),
  min: pesos,
  max: pesos,
  seller: list(SELLER_KINDS),
  lang: list(LANGUAGES),
  rating: one(["3", "4"] as const),
  cat: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const s = Array.isArray(v) ? v[0] : v;
      return s && /^[a-z0-9-]{1,60}$/.test(s) ? s : undefined;
    }),
  /** A special day's slug: only the books picked for it. */
  day: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const s = Array.isArray(v) ? v[0] : v;
      return s && /^[a-z0-9-]{1,60}$/.test(s) ? s : undefined;
    }),
  sort: one(SORTS),
  view: one(["stack", "covers"] as const),
  page: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => {
      const n = Number(Array.isArray(v) ? v[0] : v);
      return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
    }),
});

export type CatalogParams = z.output<typeof schema>;
export type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseCatalogParams(raw: RawSearchParams): CatalogParams {
  return schema.parse(raw);
}

/** Serializes params back into a query string, dropping defaults. */
export function toQuery(p: Partial<CatalogParams>): string {
  const out = new URLSearchParams();
  if (p.q) out.set("q", p.q);
  if (p.type?.length) out.set("type", p.type.join(","));
  if (p.notes) out.set("notes", "1");
  if (p.signed) out.set("signed", "1");
  if (p.cond?.length) out.set("cond", p.cond.join(","));
  if (p.arrives) out.set("arrives", p.arrives);
  if (p.min) out.set("min", String(p.min));
  if (p.max) out.set("max", String(p.max));
  if (p.seller?.length) out.set("seller", p.seller.join(","));
  if (p.lang?.length) out.set("lang", p.lang.join(","));
  if (p.rating) out.set("rating", p.rating);
  if (p.cat) out.set("cat", p.cat);
  if (p.day) out.set("day", p.day);
  if (p.sort && p.sort !== "relevance") out.set("sort", p.sort);
  if (p.view && p.view !== "stack") out.set("view", p.view);
  if (p.page && p.page > 1) out.set("page", String(p.page));
  const s = out.toString();
  return s ? `?${s}` : "";
}
