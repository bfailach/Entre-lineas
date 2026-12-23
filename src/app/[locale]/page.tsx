import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { localeAlternates } from "@/lib/seo";
import { Suspense } from "react";
import { BookShelf } from "@/components/book/BookCard";
import { Cover } from "@/components/book/Cover";
import { coverFor } from "@/lib/catalog/covers";
import { PicksShelf } from "@/components/reader/PicksShelf";
import { ButtonLink } from "@/components/ui/Button";
import { Stamp } from "@/components/ui/Stamp";
import { BestBooks } from "@/components/home/BestBooks";
import { OccasionPanel } from "@/components/home/OccasionPanel";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import { getHome, type Home as HomeData } from "@/lib/catalog/home";
import { getCategories } from "@/lib/catalog/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  return { alternates: localeAlternates((await params).locale, "") };
}

export default function HomePage() {
  return <Home />;
}

function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto max-w-[1680px] px-4 pb-10 pt-8 md:px-8 md:pt-10">
      <Suspense fallback={<Top occasion={null} />}>
        <TopLoader />
      </Suspense>

      <Suspense fallback={null}>
        <PicksShelf className="mt-14" buy />
      </Suspense>

      <Suspense fallback={<ShelfSkeleton />}>
        <Shelves />
      </Suspense>

      <section aria-labelledby="unique" className="mt-16 border-t border-dashed border-ink-blue pt-10">
        <h2 id="unique" className="text-[1.625rem] font-medium">{t("uniqueTitle")}</h2>
        <ul className="mt-6 grid gap-5 md:grid-cols-3">
          {(["1", "2", "3"] as const).map((n) => (
            <li key={n} className="border border-ink-blue bg-paper p-5 text-sm leading-relaxed text-ink">
              <h3 className="text-xs uppercase tracking-[0.14em] text-ink-blue">{t(`unique${n}Title`)}</h3>
              <p className="mt-2">{t(`unique${n}`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

async function TopLoader() {
  return <Top occasion={(await getHome()).occasion} />;
}

/** The headline, next to the occasion's books when a special day is near and to three covers otherwise. */
function Top({ occasion }: { occasion: HomeData["occasion"] }) {
  const t = useTranslations("Home");
  const es = useLocale() === "es";
  return (
    <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-8", occasion ? "lg:grid-cols-[2fr_3fr] xl:gap-10" : "items-center md:grid-cols-[1.3fr_1fr]")}>
      <section aria-labelledby="hero" className="self-center">
        <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("eyebrow")}</p>
        <h1 id="hero" className="mt-3 text-[2.25rem] font-medium leading-[1.05] text-balance md:text-[3.25rem]">
          {t("title")}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink md:text-base">{t("lead")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/books">{t("browse")}</ButtonLink>
          <ButtonLink href={{ pathname: "/books", query: { notes: "1" } }} variant="ghost">
            {t("withNotes")}
          </ButtonLink>
        </div>
      </section>
      {occasion ? (
        <OccasionPanel occasion={occasion} />
      ) : (
        <div aria-hidden="true" className="relative mx-auto flex w-full max-w-sm items-end gap-3">
          <div className="w-1/3 -rotate-3"><Cover title={es ? "La República" : "The Republic"} publisher="Ed. Maré" author={es ? "Platón" : "Plato"} style="blue" imageUrl={coverFor("the-republic")} /></div>
          <div className="w-1/3"><Cover title="Frankenstein" publisher="Ed. Maré" author="Mary Shelley" style="red" imageUrl={coverFor("frankenstein")} /></div>
          <div className="w-1/3 rotate-2"><Cover title="Don Quijote de la Mancha" publisher="La Otra" author="Miguel de Cervantes" style="sky" imageUrl={coverFor("don-quijote-de-la-mancha")} /></div>
          <Stamp tone="red" rotate={-10} size={86} shape="seal" mark="❦" className="absolute -bottom-10 -left-8">
            Ex libris
          </Stamp>
        </div>
      )}
    </div>
  );
}

async function Shelves() {
  const [home, categories] = await Promise.all([getHome(), getCategories()]);
  return <ShelvesView {...home} categories={categories} />;
}

function ShelvesView({ best, newest, withNotes, categories }: Omit<HomeData, "occasion"> & { categories: Awaited<ReturnType<typeof getCategories>> }) {
  const t = useTranslations("Home");
  const es = useLocale() === "es";
  const parents = new Set(categories.map((c) => c.parentId));
  return (
    <>
      <BestBooks best={best} />

      <nav aria-labelledby="subjects" className="mt-14">
        <h2 id="subjects" className="text-[1.625rem] font-medium">{t("subjects")}</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
          {categories.filter((c) => !parents.has(c.id)).map((c) => (
            <li key={c.id}>
              <Link
                href={{ pathname: "/books", query: { cat: c.slug } }}
                className="flex h-full min-h-14 items-center justify-center border border-hairline bg-paper px-3 py-2 text-center text-sm font-medium text-ink-blue no-underline hover:border-ink-blue hover:text-deep hover:underline"
              >
                {es ? c.nameEs : c.nameEn}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="new" className="mt-14">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="new" className="text-[1.625rem] font-medium">{t("newArrivals")}</h2>
          <Link href={{ pathname: "/books", query: { sort: "newest" } }} className="text-sm">{t("seeAll")}</Link>
        </div>
        <div className="mt-5"><BookShelf books={newest} buy /></div>
      </section>
      <section aria-labelledby="notes" className="mt-14 border border-ink-blue bg-paper p-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="notes" className="text-[1.625rem] font-medium">{t("marginalia")}</h2>
          <Link href={{ pathname: "/books", query: { notes: "1" } }} className="text-sm">{t("seeAll")}</Link>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink">{t("marginaliaLead")}</p>
        <div className="mt-5"><BookShelf books={withNotes} pick="notes" buy /></div>
      </section>
    </>
  );
}

function ShelfSkeleton() {
  return (
    <div aria-hidden="true" className="mt-16 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-6">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="aspect-[2/3] animate-pulse bg-sky/60" />
      ))}
    </div>
  );
}
