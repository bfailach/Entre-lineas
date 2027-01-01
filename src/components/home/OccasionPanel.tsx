import { useLocale, useTranslations } from "next-intl";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import type { HomeOccasion } from "@/lib/catalog/home";
import { inLocale } from "@/lib/catalog/localize";
import { formatMoney } from "@/lib/money";
import { Art, type ArtName } from "./Art";
import { Bow, Holly, StringLights } from "./Festive";
import { Bats, LoveLetter } from "./Illustrations";
import { OccasionNote } from "./OccasionNote";

/** Occasions with their own words; any other special day uses the general ones with its name. */
function copyKey(slug: string) {
  if (slug === "christmas") return "christmas";
  if (slug.startsWith("back-to-school")) return "school";
  return "other";
}

type Look = { art: ArtName | "letter" | "ruins"; position?: string; panel: string; accent: string };

/** Each special day's picture and colors, by the start of its slug (the year comes after it). */
const LOOKS: [slug: string, look: Look][] = [
  ["back-to-school", { art: "whip", position: "50% 62%", panel: "bg-ink-blue", accent: "text-sky" }],
  ["mothers-day", { art: "peach", position: "50% 32%", panel: "bg-[#3d5147]", accent: "text-[#f2d6d0]" }],
  ["childrens-day", { art: "holiday", position: "50% 30%", panel: "bg-[#1f5563]", accent: "text-butter" }],
  ["love-and-friendship", { art: "letter", panel: "bg-sale", accent: "text-[#f8ddd8]" }],
  ["halloween", { art: "ruins", panel: "bg-[#22313a]", accent: "text-butter" }],
];
/** World Book Day, the Bogotá book fair and any day without a picture of its own: a library. */
const LIBRARY: Look = { art: "yale", position: "50% 55%", panel: "bg-ink-blue", accent: "text-sky" };

function useOccasion(occasion: HomeOccasion) {
  const t = useTranslations("Home");
  const locale = useLocale();
  const key = copyKey(occasion.slug);
  return {
    title: t(`occasion.${key}Title`, { day: inLocale(locale, occasion.nameEn, occasion.nameEs) }),
    lead: t(`occasion.${key}Lead`),
  };
}

/** The home page's seasonal panel: books an admin picked for the nearest special day. */
export function OccasionPanel({ occasion, className }: { occasion: HomeOccasion; className?: string }) {
  return occasion.slug === "christmas" ? <ChristmasPanel occasion={occasion} className={className} /> : <ArtPanel occasion={occasion} className={className} />;
}

/** A picture as wide as the page, with the books on a shelf in front of it. */
function ArtPanel({ occasion, className }: { occasion: HomeOccasion; className?: string }) {
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const { title, lead } = useOccasion(occasion);
  const look = LOOKS.find(([slug]) => occasion.slug.startsWith(slug))?.[1] ?? LIBRARY;
  return (
    <section aria-labelledby="occasion" className={cx("grid grid-cols-[minmax(0,1fr)] border border-ink-blue md:grid-cols-[17rem_minmax(0,1fr)] lg:grid-cols-[25rem_minmax(0,1fr)]", className)}>
      <div className={cx("on-dark flex flex-col items-start justify-center px-5 py-6 text-paper lg:px-9 lg:py-10", look.panel)}>
        <p className={cx("text-xs uppercase tracking-[0.16em]", look.accent)}>{t("occasionEyebrow")}</p>
        <h2 id="occasion" className="mt-2.5 text-[2rem] font-medium leading-[1.05] text-balance lg:text-[2.75rem]">{title}</h2>
        <p className="mt-3.5 text-[0.9375rem] leading-relaxed">{lead}</p>
        <Link
          href={{ pathname: "/books", query: { day: occasion.slug } }}
          className="mt-5 inline-flex min-h-11 items-center bg-butter px-[1.125rem] text-xs font-medium uppercase tracking-[0.12em] text-deep no-underline hover:bg-paper hover:text-deep"
        >
          {t("occasionSeeAll")}
        </Link>
        <Suspense fallback={null}>
          <OccasionNote occasion={occasion} className="mt-4 text-xs leading-relaxed" />
        </Suspense>
      </div>
      <div className="min-w-0 bg-card">
        <div className="relative h-60 overflow-hidden lg:h-[25rem]">
          {look.art === "letter" ? (
            <LoveLetter className="h-full w-full bg-[#f2c9c2]" />
          ) : look.art === "ruins" ? (
            <>
              {/* The same print as Dracula's cover. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/covers/dracula.jpg" alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-[50%_48%]" />
              <Bats />
            </>
          ) : (
            <Art name={look.art} position={look.position} sizes="(min-width: 1280px) 75vw, 100vw" />
          )}
        </div>
        {/* On phones the books scroll sideways; the last one is cut off, which shows there are more. */}
        <ul className="no-scrollbar relative -mt-14 flex gap-3.5 overflow-x-auto px-4 pb-5 md:max-lg:px-5 lg:gap-6 lg:px-9 lg:pb-7">
          {occasion.books.map((b) => {
            const name = inLocale(locale, b.title, b.titleEs);
            return (
              <li key={b.slug} className="relative w-[6.5rem] shrink-0 lg:w-auto lg:max-w-48 lg:flex-1">
                <Cover size="xs" title={name} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
                <h3 className="mt-3 text-sm font-semibold leading-snug">
                  <Link href={`/books/${b.slug}`} className="no-underline after:absolute after:inset-0 hover:underline">{name}</Link>
                </h3>
                {b.minPriceMinor != null && <p className="mt-1 text-[0.8125rem] text-ink">{tc("from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Christmas dresses up: green baize, string lights, bows and gift tags. */
function ChristmasPanel({ occasion, className }: { occasion: HomeOccasion; className?: string }) {
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const { title, lead } = useOccasion(occasion);
  return (
    <section aria-labelledby="occasion" className={cx("on-dark festive relative isolate grid items-center gap-7 overflow-hidden p-6 pt-16 text-paper md:grid-cols-[1fr_1.7fr] md:p-8 md:pt-[4.25rem] lg:grid-cols-[1fr_2.6fr]", className)}>
      <StringLights />
      <div>
        <p className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-butter">
          <Holly />
          {t("occasionEyebrow")}
        </p>
        <h2 id="occasion" className="mt-2 text-[2rem] font-medium leading-[1.08] text-balance xl:text-[2.375rem]">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed">{lead}</p>
        <Link
          href={{ pathname: "/books", query: { day: occasion.slug } }}
          className="mt-5 inline-flex min-h-11 items-center bg-butter px-4 text-xs font-medium uppercase tracking-[0.12em] text-[#0f3325] no-underline hover:bg-paper hover:text-[#0f3325]"
        >
          {t("occasionSeeAll")}
        </Link>
        <Suspense fallback={null}>
          <OccasionNote occasion={occasion} className="mt-4 text-xs leading-relaxed" />
        </Suspense>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-6 xl:gap-x-5">
        {occasion.books.map((b, i) => {
          const name = inLocale(locale, b.title, b.titleEs);
          return (
            <li key={b.slug} className={cx("relative", i % 2 ? "sm:rotate-[1.2deg]" : "sm:-rotate-[1.2deg]")}>
              <div className="relative w-[88%]">
                <Cover size="xs" title={name} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
                <Bow className="absolute -top-3 left-1/2 w-12 -translate-x-1/2" />
              </div>
              <h3 className="mt-3 text-sm font-semibold leading-snug">
                <Link href={`/books/${b.slug}`} className="text-paper no-underline after:absolute after:inset-0 hover:text-paper hover:underline">{name}</Link>
              </h3>
              {b.minPriceMinor != null && <p className="gift-tag mt-1.5">{tc("from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
