import type { Metadata } from "next";
import { routing } from "@/i18n/routing";

/** The public address of the site, for absolute links in metadata, sitemaps and feeds. */
export function siteUrl(): string {
  return (process.env.APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Canonical URL and hreflang links for a page that exists in every locale.
 * `path` is the part after the locale, starting with "/" (or "" for home).
 */
export function localeAlternates(locale: string, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = Object.fromEntries(routing.locales.map((l) => [l, `/${l}${path}`]));
  languages["x-default"] = `/${routing.defaultLocale}${path}`;
  return { canonical: `/${locale}${path}`, languages };
}
