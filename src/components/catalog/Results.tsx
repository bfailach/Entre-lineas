import { useLocale, useTranslations } from "next-intl";
import { Book3D } from "@/components/book/Book3D";
import { copyLabel } from "@/components/book/BookCard";
import { CardBuy } from "@/components/book/CardBuy";
import { Rating } from "@/components/book/Rating";
import { inLocale } from "@/lib/catalog/localize";
import { bookHref, type OfferPick } from "@/lib/catalog/offer-pick";
import { Tag } from "@/components/ui/Tag";
import { Link } from "@/i18n/navigation";
import type { CatalogItem } from "@/lib/catalog/queries";
import { formatMoney } from "@/lib/money";

export function CoverGrid({ items, saleFor, pick }: { items: CatalogItem[]; saleFor: (i: CatalogItem) => number | null; pick?: OfferPick }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 xl:grid-cols-4 2xl:grid-cols-5">
      {items.map((b) => {
        const sale = saleFor(b);
        const title = inLocale(locale, b.title, b.titleEs);
        const authors = inLocale(locale, b.authors, b.authorsEs);
        return (
          <li key={b.id}>
            <article className="relative flex h-full flex-col text-xs leading-normal text-ink">
              <div className="relative">
                <Book3D title={title} author={authors ?? undefined} publisher={b.publisher} style={b.coverStyle} imageUrl={b.coverFrontUrl} pages={b.pages} />
                {sale && <Tag tone="sale" className="absolute left-1 top-3 z-10">{t("Catalog.sale", { percent: sale })}</Tag>}
              </div>
              <h2 className="mt-2.5 text-sm font-semibold">
                <Link href={bookHref(b.slug, pick)} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
                  {title}
                </Link>
              </h2>
              {authors && <p>{authors}</p>}
              <Rating avg={b.ratingAvg} count={b.ratingCount} className="mt-1" />
              {(b.hasUsed || b.maxReaders > 0) && (
                <p className="mt-0.5 text-ink-blue">
                  {[b.hasUsed && t("Condition.used"), b.maxReaders > 0 && t("Catalog.notesMark", { count: b.maxReaders })].filter(Boolean).join(" · ")}
                </p>
              )}
              <p className="mt-1 text-[0.9375rem]">
                <b>{t("Common.from", { price: formatMoney(b.minPriceMinor, "COP", locale) })}</b>{" "}
                <span className="text-xs">{t("Common.offers", { count: b.offerCount })}</span>
              </p>
              <p>{t("Catalog.arrivesSoon", { days: Math.max(1, b.minDays) })}</p>
              <CardBuy listingId={b.offer.id} copy={copyLabel(t, locale, b.offer)} title={title} />
            </article>
          </li>
        );
      })}
    </ul>
  );
}
