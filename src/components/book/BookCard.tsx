import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { EditionCard } from "@/lib/catalog/book";
import { formatMoney } from "@/lib/money";
import { Cover } from "./Cover";

export function BookCard({ book, headingLevel = 3 }: { book: EditionCard; headingLevel?: 2 | 3 }) {
  const t = useTranslations();
  const locale = useLocale();
  const H = `h${headingLevel}` as const;
  return (
    <article className="relative text-xs leading-normal text-ink">
      <Cover title={book.title} author={book.authors ?? undefined} publisher={book.publisher} style={book.coverStyle} imageUrl={book.coverFrontUrl} />
      <H className="mt-2.5 text-sm font-semibold">
        <Link href={`/books/${book.slug}`} className="text-ink no-underline after:absolute after:inset-0 hover:underline">
          {book.title}
        </Link>
      </H>
      {book.authors && <p>{book.authors}</p>}
      <p className="mt-1 text-[0.8125rem]">
        {book.minPriceMinor != null ? t("Common.from", { price: formatMoney(book.minPriceMinor, "COP", locale) }) : "—"}
        {book.hasUsed && <span className="text-ink-blue"> · {t("Condition.used")}{book.readers > 0 ? ` ✎${book.readers}` : ""}</span>}
      </p>
    </article>
  );
}

export function BookShelf({ books, label }: { books: EditionCard[]; label?: string }) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {books.map((b) => (
        <li key={b.slug}>
          <BookCard book={b} />
        </li>
      ))}
    </ul>
  );
}
