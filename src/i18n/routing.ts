import { defineRouting } from "next-intl/routing";
import { secureCookies } from "@/lib/cookie-policy";

export const routing = defineRouting({
  locales: ["en", "es"],
  defaultLocale: "en",
  localePrefix: "always",
  // Remembers the reader's language for the bare "/" redirect. Not HttpOnly:
  // next-intl's language switcher rewrites it from the browser, and it only
  // holds "en" or "es".
  localeCookie: { name: "NEXT_LOCALE", sameSite: "lax", path: "/", secure: secureCookies },
});

export type AppLocale = (typeof routing.locales)[number];
