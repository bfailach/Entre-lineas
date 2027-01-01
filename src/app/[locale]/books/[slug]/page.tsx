import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackCover } from "@/components/book/BackCover";
import { BookShelf } from "@/components/book/BookCard";
import { Cover } from "@/components/book/Cover";
import { coverCredit } from "@/lib/catalog/covers";
import { inLocale, inReadersLanguage } from "@/lib/catalog/localize";
import { initialOffer } from "@/lib/catalog/offer-pick";
import { Rating } from "@/components/book/Rating";
import { FlipCover } from "@/components/book/FlipCover";
import { TranslatedFrom } from "@/components/book/TranslatedFrom";
import { OfferPicker, type OfferView } from "@/components/book/OfferPicker";
import { ReaderTools, ReviewComposer } from "@/components/reader/ReaderTools";
import { ReviewActions } from "@/components/reader/ReviewActions";
import { Link } from "@/i18n/navigation";
import { getBook, type BookDetail } from "@/lib/catalog/book";
import { localeAlternates } from "@/lib/seo";
import { getActivePromotions, type ActivePromotion } from "@/lib/catalog/queries";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { estimateArrival } from "@/lib/eta";
import { formatMoney } from "@/lib/money";
import { bestPrice } from "@/lib/pricing";

export async function generateMetadata({ params }: PageProps<"/[locale]/books/[slug]">): Promise<Metadata> {
  const { slug, locale } = await params;
  const book = await getBook(slug);
  if (!book) return {};
  const authors = book.authors.filter((a) => a.role === "author").map((a) => inLocale(locale, a.name, a.nameEs)).join(", ");
  const title = inLocale(locale, book.title, book.titleEs);
  const description = (locale === "es" ? book.descriptionEs : book.descriptionEn) ?? undefined;
  return {
    title: `${title} · ${authors}`,
    description,
    alternates: localeAlternates(locale, `/books/${slug}`),
    openGraph: { type: "book", title, description, images: book.coverFrontUrl ? [{ url: book.coverFrontUrl, alt: title }] : undefined },
  };
}

export default function BookPage({ params, searchParams }: PageProps<"/[locale]/books/[slug]">) {
  return (
    <main className="mx-auto max-w-[1680px] px-4 pb-20 pt-5 md:px-8">
      <Suspense fallback={<BookFallback />}>
        <BookLoader params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function BookLoader({ params, searchParams }: { params: PageProps<"/[locale]/books/[slug]">["params"]; searchParams: PageProps<"/[locale]/books/[slug]">["searchParams"] }) {
  const { slug } = await params;
  const search = await searchParams;
  const [book, promotions] = await Promise.all([getBook(slug), getActivePromotions()]);
  if (!book) notFound();
  const to = await getDeliverTo();
  await connection(); // arrival estimates depend on the current time
  const now = new Date();
  const locale = await getLocale();
  const t = await getTranslations();
  const fmtDay = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  const offers: OfferView[] = book.offers.map((o) => {
    const price = bestPrice({ priceMinor: o.priceMinor, condition: o.condition, sellerId: o.sellerId, editionId: book.id, categorySlugs: book.categories.map((c) => c.slug) }, promotions, now);
    const eta = estimateArrival({ handlingDays: o.handlingDays, sellerCity: o.sellerCity, buyerCity: to.city, now });
    const promo = price.promotion as ActivePromotion | null;
    const extras = [o.signed && t("Book.signedCopy"), o.firstEdition && t("Book.firstEdition"), o.conditionNotes && inReadersLanguage(locale, o.conditionNotesLanguage, o.conditionNotes, o.conditionNotesTranslated).text].filter(Boolean) as string[];
    return {
      id: o.id,
      kindLabel: o.condition === "new" ? t("Condition.new") : t("Condition.used"),
      conditionLabel: o.condition === "new" ? [t(`Format.${book.format}`), ...extras.slice(0, 1)].join(" · ") : [t(`Condition.${o.condition}`), o.readers > 0 ? t("Book.withNotes") : null].filter(Boolean).join(" · "),
      isUsed: o.condition !== "new",
      price: formatMoney(price.priceMinor, o.currency, locale),
      originalPrice: price.discountMinor > 0 ? formatMoney(o.priceMinor, o.currency, locale) : null,
      promoName: promo ? (locale === "es" ? promo.nameEs : promo.nameEn) : null,
      etaRange: fmtDay.formatRange(new Date(eta.from), new Date(eta.to)),
      minutesToCutoff: eta.minutesToCutoff,
      sellerName: o.sellerName,
      sellerKind: t(`SellerKind.${o.sellerKind}`),
      sellerRating: o.sellerRating.toFixed(1),
      readers: o.readers,
      extras,
    };
  });

  return <BookView book={book} offers={offers} place={[to.city, to.postalCode].filter(Boolean).join(" ")} initial={initialOffer(offers, search)} />;
}

function BookView({ book, offers, place, initial }: { book: BookDetail; offers: OfferView[]; place: string; initial: number }) {
  const t = useTranslations("Book");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const authors = book.authors.filter((a) => a.role === "author").map((a) => ({ ...a, name: inLocale(locale, a.name, a.nameEs) }));
  const title = inLocale(locale, book.title, book.titleEs);
  const es = locale === "es";
  const art = book.coverFrontUrl ? coverCredit(book.slug) : null;
  const translators = book.authors.filter((a) => a.role === "translator");
  const category = book.categories[0];
  const description = locale === "es" ? book.descriptionEs : book.descriptionEn;
  const totalReviews = book.reviews.histogram.reduce((s, h) => s + h.count, 0);
  const tf = useTranslations("Format");
  const tl = useTranslations("Language");
  const tcond = useTranslations("Condition");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: title,
    isbn: book.isbn13,
    author: authors.map((a) => ({ "@type": "Person", name: a.name })),
    publisher: book.publisher?.name,
    numberOfPages: book.pages ?? undefined,
    inLanguage: book.language,
    aggregateRating: book.ratingCount ? { "@type": "AggregateRating", ratingValue: book.ratingAvg, ratingCount: book.ratingCount } : undefined,
  };

  const header = (
    <>
      {book.classification && <p className="text-xs uppercase tracking-[0.14em]">{book.classification}</p>}
      <h1 id="book-title" className="mt-2 text-[2.25rem] font-medium leading-[1.05] md:text-[2.75rem]">
        {title}
      </h1>
      {book.subtitle && <p className="mt-1 text-lg text-ink">{book.subtitle}</p>}
      {title !== book.title && <p className="mt-1 text-sm italic text-ink/80">{t("editionTitle", { title: book.title, language: ((l) => (es ? l.toLowerCase() : l))(tl.has(book.language) ? tl(book.language as "es") : book.language) })}</p>}
      <p className="mt-1.5 text-sm text-ink">
        {tc("by")}{" "}
        {authors.map((a, i) => (
          <span key={a.id}>
            {i > 0 && ", "}
            <Link href={`/authors/${a.slug}`}>{a.name}</Link>
          </span>
        ))}
        {book.publisher && (
          <>
            {" · "}
            <Link href={`/publishers/${book.publisher.slug}`}>{book.publisher.name}</Link>
          </>
        )}
        {book.publishedOn && ` · ${book.publishedOn.slice(0, 4)}`}
      </p>
      <Rating avg={book.ratingAvg} count={book.ratingCount} size="md" className="mt-3" />
    </>
  );

  const footer = (
    <>
      <h2 className="mb-2 mt-7 text-xs font-medium uppercase tracking-[0.14em]">{t("about")}</h2>
      <p className="text-sm leading-relaxed text-ink">{description}</p>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
        {[
          [t("pages"), book.pages ?? "—"],
          [t("format"), tf(book.format)],
          [t("readTime"), book.pages ? t("readTimeValue", { hours: Math.max(1, Math.round(book.pages / 45)) }) : "—"],
          [t("language"), tl.has(book.language) ? tl(book.language as "es") : book.language],
          [t("isbn"), book.isbn13],
          [t("published"), book.publishedOn?.slice(0, 4) ?? "—"],
        ].map(([k, v]) => (
          <div key={String(k)} className="border-t border-ink-blue pt-2">
            <dt className="uppercase">{k}</dt>
            <dd className="mt-1 text-ink">{v}</dd>
          </div>
        ))}
        {translators.length > 0 && (
          <div className="border-t border-ink-blue pt-2">
            <dt className="uppercase">{locale === "es" ? "Traducción" : "Translation"}</dt>
            <dd className="mt-1 text-ink">{translators.map((a) => a.name).join(", ")}</dd>
          </div>
        )}
      </dl>
    </>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label={tc("breadcrumb")} className="text-xs tracking-[0.08em]">
        <Link href="/">{tc("home")}</Link> / <Link href="/books">{tc("books")}</Link>
        {category && (
          <>
            {" / "}
            <Link href={{ pathname: "/books", query: { cat: category.slug } }}>{locale === "es" ? category.nameEs : category.nameEn}</Link>
          </>
        )}{" "}
        / <span className="text-ink">{title}</span>
      </nav>

      <div className="mt-5 flex flex-wrap items-start gap-10">
        <section aria-label={t("cover")} className="min-w-[260px] flex-[0_1_360px]">
          <FlipCover
            title={title}
            front={<Cover size="lg" title={title} author={authors.map((a) => a.name).join(", ")} publisher={book.publisher?.name} style={book.coverStyle} imageUrl={book.coverFrontUrl} className="h-full shadow-none" />}
            back={<BackCover text={es ? (book.backCoverTextEs ?? book.backCoverText) : book.backCoverText} quote={es ? (book.backCoverQuoteEs ?? book.backCoverQuote) : book.backCoverQuote} isbn13={book.isbn13} publisher={book.publisher} imageUrl={book.coverBackUrl} />}
          />
          {art && (
            <p className="mt-2 text-center text-[0.6875rem] leading-snug text-ink">
              {t("coverArt", { title: art.title, artist: art.artist, license: es ? licenseEs(art.license) : art.license })}{" "}
              <a href={art.source} className="underline" rel="noopener noreferrer">
                {t("coverArtSource")}
              </a>
            </p>
          )}
        </section>
        <OfferPicker
          key={initial}
          offers={offers}
          place={place}
          initial={initial}
          header={header}
          footer={footer}
          readerSlot={
            <Suspense fallback={<div aria-hidden="true" className="mt-2 h-11 border border-dashed border-ink-blue" />}>
              <ReaderTools editionId={book.id} slug={book.slug} />
            </Suspense>
          }
        />
      </div>

      {book.offers.length > 0 && (
        <section aria-labelledby="offers" className="mt-14">
          <h2 id="offers" className="mb-3.5 text-[1.625rem] font-medium">{t("allOffers", { count: offers.length })}</h2>
          <ul className="grid gap-3 sm:hidden">
            {offers.map((o, i) => {
              const raw = book.offers[i]!;
              const notes = raw.notes > 0 ? t("readersNotes", { readers: raw.readers, notes: raw.notes }) : o.extras.join(" · ");
              return (
                <li key={o.id} className="border border-ink-blue bg-paper p-3.5 text-[0.8125rem] text-ink">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="font-medium text-ink-blue">{o.sellerName}</b>
                    <span className="text-base font-semibold text-ink-blue">{o.price}</span>
                  </div>
                  <p className="mt-0.5 text-[0.6875rem] text-ink-blue">{o.sellerKind} · ★ {o.sellerRating}</p>
                  <p className="mt-2">{o.kindLabel} · {o.conditionLabel}</p>
                  {notes && <p className="mt-0.5 text-xs">{notes}</p>}
                  <p className="mt-1.5 text-xs">{t("colArrives")}: {o.etaRange}</p>
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full border-separate border-spacing-0 border border-ink-blue bg-paper text-[0.8125rem] text-ink">
              <thead>
                <tr className="text-left text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">
                  {[t("colSeller"), t("colCopy"), t("colNotes"), t("colArrives"), t("colPrice")].map((h) => (
                    <th key={h} scope="col" className="border-b border-ink-blue/35 px-3.5 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {offers.map((o, i) => {
                  const raw = book.offers[i]!;
                  return (
                    <tr key={o.id}>
                      <th scope="row" className="border-b border-ink-blue/35 px-3.5 py-3 text-left align-top font-medium">
                        {o.sellerName}
                        <br />
                        <span className="text-[0.6875rem] text-ink-blue">{o.sellerKind} · ★ {o.sellerRating}</span>
                      </th>
                      <td className="border-b border-ink-blue/35 px-3.5 py-3 align-top">{o.kindLabel} · {o.conditionLabel}</td>
                      <td className="border-b border-ink-blue/35 px-3.5 py-3 align-top">
                        {raw.notes > 0 ? t("readersNotes", { readers: raw.readers, notes: raw.notes }) : o.extras.join(" · ") || "—"}
                      </td>
                      <td className="border-b border-ink-blue/35 px-3.5 py-3 align-top">{o.etaRange}</td>
                      <td className="border-b border-ink-blue/35 px-3.5 py-3 align-top text-ink-blue">{o.price}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {book.marginalia && (
        <section id="marginalia" aria-labelledby="mg" className="mt-14 flex scroll-mt-6 flex-wrap gap-8">
          <div className="flex-[1_1_320px]">
            <h2 id="mg" className="text-[1.625rem] font-medium">{t("marginaliaTitle", { seller: book.marginalia.sellerName })}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ink">{t("marginaliaLead", { count: book.marginalia.total })}</p>
          </div>
          <ol className="grid flex-[1_1_480px] gap-3">
            {book.marginalia.preview.map((n, i) => {
              const note = inReadersLanguage(locale, n.language, n.body, n.bodyTranslated);
              return (
                <li key={i} className="border border-ink-blue bg-paper px-4 py-3.5 text-[0.8125rem] leading-relaxed text-ink">
                  <span className="text-[0.6875rem] uppercase tracking-[0.1em] text-ink-blue">
                    {t("noteMeta", { page: n.page ?? "—", reader: n.readerSeq, year: n.writtenYear ?? "" })}
                  </span>
                  <br />“{note.text}”
                  {note.from && <TranslatedFrom from={note.from}>“{note.original}”</TranslatedFrom>}
                </li>
              );
            })}
            {book.marginalia.total > book.marginalia.preview.length && (
              <li className="border border-dashed border-ink-blue bg-paper px-4 py-3.5 text-[0.8125rem] text-ink-blue">
                {t("moreNotes", { count: book.marginalia.total - book.marginalia.preview.length })}
              </li>
            )}
          </ol>
        </section>
      )}

      <section aria-labelledby="rv" className="mt-14 flex flex-wrap gap-10">
        <div className="flex-[0_1_300px]">
          <h2 id="rv" className="text-[1.625rem] font-medium">{t("reviews")}</h2>
          {book.ratingCount > 0 && (
            <p className="mb-3.5 mt-1.5 text-[0.8125rem] text-ink">
              <span className="text-xl text-ink-blue">★ {book.ratingAvg.toFixed(1)}</span> {t("outOf5", { count: book.ratingCount })}
            </p>
          )}
          {totalReviews > 0 && (
            <ul className="grid gap-1.5 text-xs text-ink">
              {book.reviews.histogram.map((h) => {
                const pct = Math.round((h.count / totalReviews) * 100);
                return (
                  <li key={h.stars} className="grid grid-cols-[44px_1fr_40px] items-center gap-2.5">
                    <span aria-hidden="true">{h.stars} ★</span>
                    <span className="h-3 bg-ink-blue/15" aria-hidden="true">
                      <span className="block h-full bg-ink-blue" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="text-right" aria-hidden="true">{pct}%</span>
                    <span className="sr-only">{t("starsBar", { stars: h.stars, percent: pct })}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <ol className="grid flex-[1_1_480px] gap-3.5">
          {book.reviews.latest.length === 0 && <li className="text-sm text-ink">{t("noReviews")}</li>}
          {book.reviews.latest.map((r) => (
            <li key={r.id} className="border border-ink-blue bg-paper p-4 text-[0.8125rem] leading-relaxed text-ink">
              <div className="flex flex-wrap justify-between gap-1.5 text-[0.6875rem] uppercase tracking-[0.1em] text-ink-blue">
                <span>
                  <span aria-hidden="true">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  <span className="sr-only">{r.rating}/5</span> · {r.authorName}
                </span>
                {r.verifiedPurchase && (
                  <span>
                    {t("verified")}
                    {r.boughtCondition ? ` · ${r.boughtCondition === "new" ? tcond("new") : tcond("used")}` : ""}
                  </span>
                )}
              </div>
              <ReviewText locale={locale} review={r} />
              <ReviewActions reviewId={r.id} slug={book.slug} helpful={r.helpfulCount} />
            </li>
          ))}
          <li>
            <Suspense fallback={<div aria-hidden="true" className="h-11" />}>
              <ReviewComposer editionId={book.id} slug={book.slug} />
            </Suspense>
          </li>
        </ol>
      </section>

      {book.moreByAuthor.length > 0 && authors[0] && (
        <section aria-labelledby="more" className="mt-14 border-t border-dashed border-ink-blue pt-8">
          <h2 id="more" className="mb-5 text-[1.625rem] font-medium">{t("moreBy", { author: authors[0].name })}</h2>
          <BookShelf
            books={book.moreByAuthor}
          />
        </section>
      )}
    </>
  );
}

/** Cover-art licences are stored in English, as the museums give them. */
function licenseEs(license: string) {
  return license
    .replace(/^Public domain/i, "Dominio público")
    .replace("The Metropolitan Museum of Art", "Museo Metropolitano de Arte de Nueva York")
    .replace("Art Institute of Chicago", "Instituto de Arte de Chicago");
}

function BookFallback() {
  return (
    <div aria-busy="true" className="mt-5 flex flex-wrap gap-10">
      <div aria-hidden="true" className="aspect-[2/3] w-full max-w-[340px] animate-pulse bg-sky/60" />
      <div aria-hidden="true" className="h-96 flex-1 animate-pulse border border-ink-blue bg-paper" />
    </div>
  );
}

/** A review's title and body in the visitor's language when there is a translation, with the original one tap away. */
function ReviewText({ locale, review: r }: { locale: string; review: BookDetail["reviews"]["latest"][number] }) {
  const title = r.title ? inReadersLanguage(locale, r.language, r.title, r.titleTranslated) : null;
  const body = r.body ? inReadersLanguage(locale, r.language, r.body, r.bodyTranslated) : null;
  const from = title?.from ?? body?.from;
  return (
    <>
      {title && <h3 className="mt-1.5 font-semibold">{title.text}</h3>}
      {body && <p>{body.text}</p>}
      {from && (
        <TranslatedFrom from={from}>
          {r.title && <p className="font-semibold">{r.title}</p>}
          {r.body && <p>{r.body}</p>}
        </TranslatedFrom>
      )}
    </>
  );
}
