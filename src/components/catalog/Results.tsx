import { useLocale, useTranslations } from "next-intl";
import { Book3D } from "@/components/book/Book3D";
import { Tag } from "@/components/ui/Tag";
import { Link } from "@/i18n/navigation";
import type { CatalogItem } from "@/lib/catalog/queries";
import { formatMoney } from "@/lib/money";

export function CoverGrid({ items, saleFor }: { items: CatalogItem[]; saleFor: (i: CatalogItem) => number | null }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 xl:grid-cols-4">
      {items.map((b) => {
        const sale = saleFor(b);
        return (
          <li key={b.id}>
            <article className="relative text-xs leading-normal text-ink">
              <div className="relative">
                <Book3D title={b.title} author={b.authors ?? undefined} publisher={b.publisher} style={b.coverStyle} imageUrl={b.coverFrontUrl} pages={b.pages} />
                {sale && <Tag tone="sale" className="absolute left-1 top-3 z-10">{t("Catalog.sale", { percent: sale })}</Tag>}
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
