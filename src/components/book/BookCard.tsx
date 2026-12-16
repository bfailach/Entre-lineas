import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { EditionCard } from "@/lib/catalog/book";
import { formatMoney } from "@/lib/money";
import { inLocale } from "@/lib/catalog/localize";
import { bookHref, type OfferPick } from "@/lib/catalog/offer-pick";
import { Cover } from "./Cover";
import { Rating } from "./Rating";

export function BookCard({ book, headingLevel = 3, pick }: { book: EditionCard; headingLevel?: 2 | 3; pick?: OfferPick }) {
  const t = useTranslations();
  const locale = useLocale();
  const H = `h${headingLevel}` as const;
  const title = inLocale(locale, book.title, book.titleEs);
  const authors = inLocale(locale, book.authors, book.authorsEs);
  return (
    <article className="relative text-xs leading-normal text-ink">
      <Cover title={title} author={authors ?? undefined} publisher={book.publisher} style={book.coverStyle} imageUrl={book.coverFrontUrl} />
      <H className="mt-2.5 text-sm font-semibold">
        <Link href={bookHref(book.slug, pick)} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
          {title}
        </Link>
      </H>
      {authors && <p>{authors}</p>}
      <Rating avg={book.ratingAvg} count={book.ratingCount} className="mt-1" />
      <p className="mt-1 text-[0.8125rem]">
        {book.minPriceMinor != null ? t("Common.from", { price: formatMoney(book.minPriceMinor, "COP", locale) }) : "—"}
        {book.hasUsed && <span className="text-ink-blue"> · {t("Condition.used")}{book.readers > 0 ? ` ✎${book.readers}` : ""}</span>}
      </p>
    </article>
  );
}

export function BookShelf({ books, label, pick }: { books: EditionCard[]; label?: string; pick?: OfferPick }) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-6">
      {books.map((b) => (
        <li key={b.slug}>
          <BookCard book={b} pick={pick} />
        </li>
      ))}
    </ul>
  );
}
