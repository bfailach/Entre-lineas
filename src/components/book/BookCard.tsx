import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { EditionCard } from "@/lib/catalog/book";
import { formatMoney } from "@/lib/money";
import { inLocale } from "@/lib/catalog/localize";
import { bookHref, type CardOffer, type OfferPick } from "@/lib/catalog/offer-pick";
import { CardBuy } from "./CardBuy";
import { Cover } from "./Cover";
import { Rating } from "./Rating";

/** With `buy`, the card carries Add to cart and Buy now (home shelves), and the cover is a little smaller; elsewhere it is a link only. */
export function BookCard({ book, headingLevel = 3, pick, buy = false }: { book: EditionCard; headingLevel?: 2 | 3; pick?: OfferPick; buy?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const H = `h${headingLevel}` as const;
  const title = inLocale(locale, book.title, book.titleEs);
  const authors = inLocale(locale, book.authors, book.authorsEs);
  return (
    <article className="relative flex h-full flex-col text-xs leading-normal text-ink">
      <div className={buy ? "w-[85%]" : undefined}>
        <Cover title={title} author={authors ?? undefined} publisher={book.publisher} style={book.coverStyle} imageUrl={book.coverFrontUrl} />
      </div>
      <H className="mt-2.5 text-sm font-semibold">
        <Link href={bookHref(book.slug, pick)} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
          {title}
        </Link>
      </H>
      {authors && <p>{authors}</p>}
      <Rating avg={book.ratingAvg} count={book.ratingCount} className="mt-1" />
      <p className="mt-1 text-[0.8125rem]">
        {book.minPriceMinor != null ? t("Common.from", { price: formatMoney(book.minPriceMinor, "COP", locale) }) : "—"}
        {book.hasUsed && <span className="text-ink-blue"> · {t("Condition.used")}{book.readers > 0 && !(buy && book.offer?.readers) ? ` · ${t("Catalog.notesMark", { count: book.readers })}` : ""}</span>}
      </p>
      {buy && <CardBuy listingId={book.offer?.id ?? null} copy={book.offer ? copyLabel(t, locale, book.offer) : null} title={title} />}
    </article>
  );
}

/** "Used, like new · $18.000 · notes from 2 readers": which copy the card's buttons buy. */
export function copyLabel(t: ReturnType<typeof useTranslations>, locale: string, offer: CardOffer) {
  const condition = offer.condition === "new" ? t("Condition.new") : `${t("Condition.used")}, ${t(`Condition.${offer.condition}`).toLowerCase()}`;
  const label = t("Book.cardCopy", { condition, price: formatMoney(offer.priceMinor, "COP", locale) });
  return offer.readers > 0 ? `${label} · ${t("Catalog.notesMark", { count: offer.readers })}` : label;
}

export function BookShelf({ books, label, pick, buy }: { books: EditionCard[]; label?: string; pick?: OfferPick; buy?: boolean }) {
  return (
    <ul aria-label={label} className={`grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-6 lg:max-2xl:[&>li:nth-child(n+7)]:hidden ${books.length > 6 ? "2xl:grid-cols-8" : ""}`}>
      {books.map((b) => (
        <li key={b.slug}>
          <BookCard book={b} pick={pick} buy={buy} />
        </li>
      ))}
    </ul>
  );
}
