import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

/** Lets crawlers into the catalog and keeps them out of private and server-only pages. */
export default function robots(): MetadataRoute.Robots {
  const privateSections = ["account", "admin", "cart", "checkout", "receipts", "saved", "sell", "sign-in"];
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", ...["en", "es"].flatMap((l) => privateSections.map((s) => `/${l}/${s}`))],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
