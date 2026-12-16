import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AccountLink } from "./AccountLink";

/**
 * Phones get a bottom tab bar (under 768 px). It sits on its own compositing
 * layer above everything (the 3D books included) and clears the home
 * indicator, so it stays put while iOS and Android toolbars slide on scroll.
 */
export async function MobileTabBar() {
  const t = await getTranslations("TabBar");
  const item = "flex min-h-14 flex-1 flex-col items-center justify-center text-[0.6875rem] uppercase tracking-[0.08em] text-paper no-underline hover:text-sky";
  return (
    <nav aria-label={t("label")} className="tab-bar on-dark fixed inset-x-0 bottom-0 z-50 flex border-t border-paper/30 bg-deep pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link href="/" className={item}>{t("home")}</Link>
      <Link href="/books" className={item}>{t("browse")}</Link>
      <Link href="/saved" className={item}>{t("saved")}</Link>
      <Link href="/cart" className={item}>{t("cart")}</Link>
      <AccountLink className={item} />
    </nav>
  );
}
