import "server-only";
import { cookies, headers } from "next/headers";
import { routing } from "@/i18n/routing";

type Locale = (typeof routing.locales)[number];
const isLocale = (v: unknown): v is Locale => routing.locales.includes(v as Locale);

/**
 * Locale inside a Server Action. Root params aren't available there, so use
 * the page the action was posted from, then next-intl's cookie.
 */
export async function actionLocale(): Promise<Locale> {
  const h = await headers();
  const fromUrl = (u: string | null) => {
    try {
      return u ? new URL(u, "http://x").pathname.split("/")[1] : undefined;
    } catch {
      return undefined;
    }
  };
  const candidates = [fromUrl(h.get("referer")), fromUrl(h.get("next-url")), (await cookies()).get("NEXT_LOCALE")?.value];
  return candidates.find(isLocale) ?? routing.defaultLocale;
}
