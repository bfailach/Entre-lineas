import { useLocale, useTranslations } from "next-intl";
import { Cover } from "@/components/book/Cover";
import { coverColors } from "@/components/book/palette";
import { Tag } from "@/components/ui/Tag";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import type { CatalogItem } from "@/lib/catalog/queries";
import { formatMoney } from "@/lib/money";

/** Spine thickness follows page count (36 / 42 / 48 px). */
function spineHeight(pages: number | null) {
  const p = pages ?? 200;
  return p > 400 ? "h-12" : p > 250 ? "h-[2.625rem]" : "h-9";
}

export function StackView({ items, saleFor }: { items: CatalogItem[]; saleFor: (i: CatalogItem) => number | null }) {
  const t = useTranslations("Catalog");
  const tc = useTranslations("Condition");
  const tcom = useTranslations("Common");
  const locale = useLocale();
  const piles = [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)];
  return (
    <div className="border border-ink-blue bg-paper px-4 pt-6 md:px-6">
      <p id="stack-help" className="mb-4 text-xs leading-relaxed text-ink">{t("stackHelp")}</p>
      <div className="grid items-end gap-x-9 gap-y-5 pb-7 md:grid-cols-2">
        {piles.map((pile, pi) => (
          <ul key={pi} className="flex flex-col gap-0.5 border-b-[10px] border-deep pb-0.5">
            {pile.map((b, i) => {
              const c = coverColors[b.coverStyle];
              const price = formatMoney(b.minPriceMinor, "COP", locale);
              const sale = saleFor(b);
              return (
                <li key={b.id} style={{ marginLeft: [0, 10, 4][i % 3], width: `${82 + ((b.title.length * 7) % 12)}%` }} className="max-w-full">
                  <Link
                    href={`/books/${b.slug}`}
                    aria-describedby="stack-help"
                    className={cx("spine flex items-center gap-3 border border-ink-blue px-3.5 text-xs uppercase tracking-[0.06em] no-underline", spineHeight(b.pages))}
                    style={{ backgroundColor: c.bg, color: c.fg }}
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold">{b.title}</span>
                    <span className="hidden whitespace-nowrap text-[0.625rem] tracking-[0.04em] sm:inline">{b.authors}</span>
                    <span className="whitespace-nowrap border-l border-current pl-2.5 text-[0.625rem]">
                      {b.hasNew && b.hasUsed ? `${tc("new")} · ${tc("used")}` : b.hasNew ? tc("new") : tc("used")}
                      {b.maxReaders > 0 && ` ${t("notesMark", { count: b.maxReaders })}`}
                      {sale ? ` · −${sale}%` : ""}
                    </span>
                    <span className="sr-only">, {tcom("from", { price })}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </div>
  );
}

export function CoverGrid({ items, saleFor }: { items: CatalogItem[]; saleFor: (i: CatalogItem) => number | null }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 xl:grid-cols-4">
      {items.map((b) => {
        const sale = saleFor(b);
        return (
          <li key={b.id}>
            <article className="relative text-xs leading-normal text-ink">
              <div className="relative">
                <Cover title={b.title} author={b.authors ?? undefined} publisher={b.publisher} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
                {sale && <Tag tone="sale" className="absolute right-2 top-2">{t("Catalog.sale", { percent: sale })}</Tag>}
              </div>
              <h2 className="mt-2.5 text-sm font-semibold">
                <Link href={`/books/${b.slug}`} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
                  {b.title}
                </Link>
              </h2>
              {b.authors && <p>{b.authors}</p>}
              <p className="text-ink-blue" aria-label={t("Common.ratingAria", { rating: b.ratingAvg.toFixed(1), count: b.ratingCount })}>
                ★ {b.ratingAvg.toFixed(1)}
                {b.hasUsed && ` · ${t("Condition.used")}`}
                {b.maxReaders > 0 && ` ✎${b.maxReaders}`}
              </p>
              <p className="mt-1 text-[0.9375rem]">
                <b>{t("Common.from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</b>{" "}
                <span className="text-xs">{t("Common.offers", { count: b.offerCount })}</span>
              </p>
              <p>{t("Catalog.arrivesSoon", { days: Math.max(1, b.minDays) })}</p>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
