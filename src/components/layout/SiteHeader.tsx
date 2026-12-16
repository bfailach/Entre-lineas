import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { getActivePromotions } from "@/lib/catalog/queries";
import { AccountLink } from "./AccountLink";
import { CartLink, CartLinkFallback } from "./CartLink";
import { Countdown } from "./Countdown";
import { LocaleSwitcherPlain, LocaleSwitcherWithQuery } from "./LocaleSwitcher";
import { LogoMark } from "./Logo";
import { SearchBox } from "./SearchBox";

export async function SiteHeader() {
  const t = await getTranslations("Header");
  const tc = await getTranslations("Common");
  const locale = await getLocale();
  const [promo] = await getActivePromotions();
  const navLink = "text-paper no-underline hover:text-sky hover:underline";
  // Phones reach the cart from the tab bar, so the header keeps it for wider screens.
  const cartClass = "hidden md:inline-block border border-ink-blue bg-ink-blue px-3 py-2 text-paper no-underline hover:bg-deep hover:text-paper";

  return (
    <>
      {promo && (
        <aside
          aria-label={t("promoBanner")}
          className="on-dark flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-sale px-4 py-1.5 text-center text-[0.625rem] uppercase tracking-[0.08em] text-paper md:gap-x-6 md:px-6 md:py-2 md:text-xs md:tracking-[0.12em]"
        >
          <span>{(locale === "es" ? promo.bannerEs : promo.bannerEn) ?? (locale === "es" ? promo.nameEs : promo.nameEn)}</span>
          <Countdown endsAt={promo.endsAt.toISOString()} />
        </aside>
      )}
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-hairline px-4 py-3 md:gap-y-4 md:px-8 md:py-4">
        <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={`Entre líneas, ${tc("home")}`}>
          <LogoMark />
          <span className="text-base font-semibold tracking-[0.06em] md:text-lg">ENTRE LÍNEAS</span>
        </Link>
        <p className="hidden text-[0.6875rem] uppercase leading-snug tracking-[0.1em] lg:block">
          <span className="text-ink">{t("deliverTo")}</span>
          <br />
          Bogotá 110111
        </p>
        <form role="search" action={`/${locale}/books`} method="get" className="order-last flex min-w-0 flex-[1_1_100%] border border-ink-blue bg-paper md:order-none md:flex-[1_1_360px]">
          <label htmlFor="hdr-type" className="sr-only">
            {t("searchIn")}
          </label>
          <select id="hdr-type" name="type" className="border-r border-ink-blue bg-transparent px-2.5 text-xs text-ink-blue" defaultValue="">
            <option value="">{t("all")}</option>
            <option value="new">{t("new")}</option>
            <option value="used">{t("used")}</option>
          </select>
          <SearchBox label={t("search")} placeholder={t("searchPlaceholder")} />
          <button type="submit" className="flex min-w-11 items-center justify-center bg-ink-blue px-4 text-paper" aria-label={t("search")}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="7.5" cy="7.5" r="5.5" />
              <path d="M12 12l5 5" />
            </svg>
          </button>
        </form>
        <nav aria-label={t("account")} className="ml-auto flex items-center gap-4 text-xs uppercase tracking-[0.1em] md:ml-0">
          <Suspense fallback={<LocaleSwitcherPlain />}>
            <LocaleSwitcherWithQuery />
          </Suspense>
          <Link href="/saved" className="hidden no-underline md:inline">{t("saved")}</Link>
          <AccountLink className="hidden no-underline md:inline" />
          <Suspense fallback={<CartLinkFallback className={cartClass} />}>
            <CartLink className={cartClass} />
          </Suspense>
        </nav>
      </header>
      {/* One line on phones, scrolling sideways if it must, instead of two rows. */}
      <nav aria-label={t("categories")} className="on-dark flex gap-x-4 overflow-x-auto whitespace-nowrap bg-deep px-4 py-2 text-[0.6875rem] uppercase tracking-[0.08em] [scrollbar-width:none] md:flex-wrap md:gap-x-5 md:gap-y-1.5 md:overflow-visible md:py-2.5 md:text-xs md:tracking-[0.1em] md:px-8">
        <Link href="/books" className={navLink}>
          ☰ {t("allBooks")}
        </Link>
        <Link href={{ pathname: "/books", query: { type: "new" } }} className={navLink}>
          {t("new")}
        </Link>
        <Link href={{ pathname: "/books", query: { type: "used" } }} className={navLink}>
          {t("used")}
        </Link>
        <Link href={{ pathname: "/books", query: { notes: "1" } }} className={navLink}>
          {t("withNotes")}
        </Link>
        <Link href="/sell" className="ml-auto hidden bg-sky px-2 py-0.5 text-deep no-underline hover:text-deep hover:underline md:inline">
          {t("sell")} →
        </Link>
      </nav>
    </>
  );
}
