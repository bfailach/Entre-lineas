import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { getActivePromotions } from "@/lib/catalog/queries";
import { AccountLink } from "./AccountLink";
import { CartLink, CartLinkFallback } from "./CartLink";
import { Countdown } from "./Countdown";
import { DeliverTo, DeliverToFallback } from "./DeliverTo";
import { HelpMenu } from "./HelpMenu";
import { LocaleSwitcherPlain, LocaleSwitcherWithQuery } from "./LocaleSwitcher";
import { LogoMark } from "./Logo";
import { PhoneMenu } from "./PhoneMenu";
import { SearchBox } from "./SearchBox";

export async function SiteHeader() {
  const t = await getTranslations("Header");
  const tc = await getTranslations("Common");
  const locale = await getLocale();
  const [promo] = await getActivePromotions();
  const navLink = "text-paper no-underline hover:text-sky hover:underline";
  const iconLink = "relative flex size-11 items-center justify-center text-ink-blue no-underline hover:bg-sky";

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
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 md:gap-x-6 border-b border-hairline px-4 py-3 md:gap-y-4 md:py-4 bar">
        <PhoneMenu />
        <Link href="/" className="-ml-2 flex items-center gap-2.5 no-underline md:ml-0" aria-label={`Entre líneas, ${tc("home")}`}>
          <LogoMark />
          <span className="text-base font-semibold tracking-[0.06em] md:text-lg">ENTRE LÍNEAS</span>
        </Link>
        <Suspense fallback={<DeliverToFallback view="menu" />}>
          <DeliverTo view="menu" />
        </Suspense>
        <form role="search" action={`/${locale}/books`} method="get" className="order-last flex min-w-0 flex-[1_1_100%] border border-ink-blue bg-paper md:order-none md:flex-[1_1_200px]">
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
        <nav aria-label={t("account")} className="ml-auto flex items-center gap-1 md:-mr-3 text-xs uppercase tracking-[0.1em] md:ml-0">
          {/* On phones the language switch lives in the menu. */}
          <div className="mr-3 hidden md:block">
            <Suspense fallback={<LocaleSwitcherPlain />}>
              <LocaleSwitcherWithQuery />
            </Suspense>
          </div>
          <Link href="/saved" title={t("saved")} aria-label={t("saved")} className={`${iconLink} max-md:hidden`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
            </svg>
          </Link>
          <AccountLink icon className={`${iconLink} max-md:hidden`} />
          <Suspense fallback={<CartLinkFallback className={iconLink} />}>
            <CartLink className={iconLink} />
          </Suspense>
        </nav>
      </header>
      <Suspense fallback={<DeliverToFallback view="bar" />}>
        <DeliverTo view="bar" />
      </Suspense>
      {/* On phones these are in the menu. */}
      <nav aria-label={t("categories")} className="on-dark hidden flex-wrap items-center gap-x-5 bar bg-deep text-xs uppercase tracking-[0.1em] md:flex">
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
        <div className="ml-auto">
          <HelpMenu />
        </div>
        <Link href="/sell" className="bg-butter px-2 py-0.5 text-deep no-underline hover:text-deep hover:underline">
          {t("sell")}
        </Link>
      </nav>
    </>
  );
}
