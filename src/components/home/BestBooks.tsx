import { useLocale, useTranslations } from "next-intl";
import { Cover } from "@/components/book/Cover";
import { Rating } from "@/components/book/Rating";
import { Link } from "@/i18n/navigation";
import type { Home } from "@/lib/catalog/home";
import { inLocale } from "@/lib/catalog/localize";
import { formatMoney } from "@/lib/money";

/** The ranked shelf: best sellers of the last 30 days, or reader favorites while there are too few sales. */
export function BestBooks({ best }: { best: Home["best"] }) {
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const locale = useLocale();
  if (best.books.length === 0) return null;
  const sales = best.by === "sales";
  return (
    <section aria-labelledby="best" className="mt-14">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="best" className="text-[1.625rem] font-medium">{t(sales ? "bestSellers" : "favorites")}</h2>
        {!sales && <Link href={{ pathname: "/books", query: { sort: "rating" } }} className="text-sm">{t("seeAll")}</Link>}
      </div>
      <p className="mt-1 text-sm text-ink">{t(sales ? "bestSellersLead" : "favoritesLead")}</p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-5">
        {best.books.map((b, i) => (
          <li key={b.slug} className="relative flex gap-4 border border-hairline bg-paper p-3 text-xs text-ink sm:p-4">
            <div className="w-16 shrink-0 sm:w-24">
              <Cover size="xs" title={b.title} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
            </div>
            <div className="flex min-w-0 flex-col">
              <span aria-hidden="true" className="font-display text-[1.5rem] leading-none text-stamp sm:text-[2rem]">{i + 1}</span>
              <h3 className="mt-1.5 text-sm font-semibold">
                <Link href={`/books/${b.slug}`} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
                  {inLocale(locale, b.title, b.titleEs)}
                </Link>
              </h3>
              <p>{inLocale(locale, b.authors, b.authorsEs)}</p>
              <Rating avg={b.ratingAvg} count={b.ratingCount} className="mt-1.5" />
              {b.minPriceMinor != null && <p className="mt-auto pt-2 text-sm">{tc("from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
