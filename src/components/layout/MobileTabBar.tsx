import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AccountLink } from "./AccountLink";
import { TabIcon, type TabIconName } from "./TabIcon";

/**
 * Phones get a bottom tab bar (under 768 px): an icon over a short label for
 * each of five places, so the labels never run together on narrow screens.
 * It sits on its own compositing layer above everything (the 3D books
 * included) and clears the home indicator, so it stays put while the phone's
 * toolbars slide on scroll.
 */
export async function MobileTabBar() {
  const t = await getTranslations("TabBar");
  const item = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[0.625rem] leading-tight tracking-[0.02em] text-paper no-underline hover:text-sky";
  const tab = (href: "/" | "/books" | "/saved" | "/cart", icon: TabIconName, label: string) => (
    <Link href={href} className={item}>
      <TabIcon name={icon} />
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
  return (
    <nav aria-label={t("label")} className="tab-bar on-dark fixed inset-x-0 bottom-0 z-50 flex border-t border-paper/30 bg-deep pb-[env(safe-area-inset-bottom)] md:hidden">
      {tab("/", "home", t("home"))}
      {tab("/books", "browse", t("browse"))}
      {tab("/saved", "saved", t("saved"))}
      {tab("/cart", "cart", t("cart"))}
      <AccountLink className={item} tab />
    </nav>
  );
}
