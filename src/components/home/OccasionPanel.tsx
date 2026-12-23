import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Cover } from "@/components/book/Cover";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import type { HomeOccasion } from "@/lib/catalog/home";
import { inLocale } from "@/lib/catalog/localize";
import { formatMoney } from "@/lib/money";
import { Bow, Holly, SnowDrift, StringLights } from "./Festive";

/** Occasions with their own words; any other special day uses the general ones with its name. */
function copyKey(slug: string) {
  if (slug === "christmas") return "christmas";
  if (slug.startsWith("back-to-school")) return "school";
  return "other";
}

/** The home page's seasonal panel: books an admin picked for the nearest special day. Christmas dresses up. */
export function OccasionPanel({ occasion }: { occasion: HomeOccasion }) {
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const format = useFormatter();
  const key = copyKey(occasion.slug);
  const festive = key === "christmas";
  const day = locale === "es" ? occasion.nameEs : occasion.nameEn;
  return (
    <section
      aria-labelledby="occasion"
      className={cx("on-dark relative isolate grid items-center gap-7 overflow-hidden p-6 text-paper md:grid-cols-[1fr_1.7fr] md:p-8 lg:max-xl:grid-cols-[1fr_2.1fr] lg:max-xl:gap-5 lg:max-xl:px-6", festive ? "festive pb-16 pt-16 md:pb-16 md:pt-[4.25rem]" : "bg-deep")}
    >
      {festive && (
        <>
          <StringLights />
          <SnowDrift />
        </>
      )}
      <div>
        <p className={cx("flex items-center gap-2 text-xs uppercase tracking-[0.16em]", festive ? "text-[#f6cf6b]" : "text-sky")}>
          {festive && <Holly />}
          {t("occasionEyebrow")}
        </p>
        <h2 id="occasion" className="mt-2 text-[2rem] font-medium leading-[1.08] text-balance xl:text-[2.375rem]">
          {t(`occasion.${key}Title`, { day })}
        </h2>
        <p className="mt-3 text-sm leading-relaxed">{t(`occasion.${key}Lead`)}</p>
        <Link
          href={{ pathname: "/books", query: { day: occasion.slug } }}
          className={cx(
            "mt-5 inline-flex min-h-11 items-center px-4 text-xs font-medium uppercase tracking-[0.12em] no-underline",
            festive ? "bg-[#f6cf6b] text-[#0f3325] hover:bg-paper hover:text-[#0f3325]" : "bg-paper text-deep hover:bg-sky hover:text-deep",
          )}
        >
          {t("occasionSeeAll")}
        </Link>
        {occasion.mayArriveLate && (
          <p className="mt-4 text-xs leading-relaxed">
            {t("occasionLate", { date: format.dateTime(new Date(`${occasion.date}T12:00:00Z`), { day: "numeric", month: "long", timeZone: "UTC" }) })}
          </p>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 xl:gap-x-5">
        {occasion.books.map((b, i) => {
          const title = inLocale(locale, b.title, b.titleEs);
          return (
            <li key={b.slug} className={cx("relative", festive && (i % 2 ? "sm:rotate-[1.2deg]" : "sm:-rotate-[1.2deg]"))}>
              <div className="relative">
                <Cover size="xs" title={title} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
                {festive && <Bow className="absolute -top-3 left-1/2 w-12 -translate-x-1/2" />}
              </div>
              <h3 className="mt-3 text-sm font-semibold leading-snug">
                <Link href={`/books/${b.slug}`} className="text-paper no-underline after:absolute after:inset-0 hover:text-paper hover:underline">{title}</Link>
              </h3>
              {b.minPriceMinor != null && (
                <p className={festive ? "gift-tag mt-1.5" : "mt-1 text-sm"}>{tc("from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
