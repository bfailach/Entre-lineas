import type { MetadataRoute } from "next";
import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/seo";

/** Every public page in both languages, with hreflang links between them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // read the catalog at request time, not at build time
  const base = siteUrl();
  const [books, authors, publishers] = await Promise.all([
    db.execute<{ slug: string; updated: string }>(sql`SELECT slug, updated_at::text AS updated FROM editions ORDER BY slug`),
    db.execute<{ slug: string }>(sql`SELECT slug FROM authors ORDER BY slug`),
    db.execute<{ slug: string }>(sql`SELECT slug FROM publishers ORDER BY slug`),
  ]);
  const entry = (path: string, opts: Partial<MetadataRoute.Sitemap[number]> = {}): MetadataRoute.Sitemap =>
    routing.locales.map((locale) => ({
      url: `${base}/${locale}${path}`,
      alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, `${base}/${l}${path}`])) },
      ...opts,
    }));
  return [
    ...entry("", { changeFrequency: "daily", priority: 1 }),
    ...entry("/books", { changeFrequency: "daily", priority: 0.9 }),
    ...entry("/help", { changeFrequency: "monthly", priority: 0.3 }),
    ...books.flatMap((b) => entry(`/books/${b.slug}`, { lastModified: new Date(b.updated), changeFrequency: "weekly", priority: 0.8 })),
    ...authors.flatMap((a) => entry(`/authors/${a.slug}`, { changeFrequency: "monthly", priority: 0.5 })),
    ...publishers.flatMap((p) => entry(`/publishers/${p.slug}`, { changeFrequency: "monthly", priority: 0.4 })),
  ];
}
