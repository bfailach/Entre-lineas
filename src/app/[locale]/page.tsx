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
import { Link } from "@/i18n/navigation";
import { getHomeShelves } from "@/lib/catalog/book";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  return { alternates: localeAlternates((await params).locale, "") };
}

export default function HomePage() {
  return <Home />;
}

function Home() {
  const t = useTranslations("Home");
  const es = useLocale() === "es";
  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-10 pt-10 md:px-8">
      <section aria-labelledby="hero" className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("eyebrow")}</p>
          <h1 id="hero" className="mt-3 text-[2.25rem] font-medium leading-[1.05] md:text-[2.75rem]">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink">{t("lead")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/books">{t("browse")}</ButtonLink>
            <ButtonLink href={{ pathname: "/books", query: { notes: "1" } }} variant="ghost">
              {t("withNotes")}
            </ButtonLink>
          </div>
        </div>
        <div aria-hidden="true" className="relative mx-auto flex w-full max-w-sm items-end gap-3">
          <div className="w-1/3 -rotate-3"><Cover title={es ? "La República" : "The Republic"} publisher="Ed. Maré" author={es ? "Platón" : "Plato"} style="blue" imageUrl={coverFor("the-republic")} /></div>
          <div className="w-1/3"><Cover title="Frankenstein" publisher="Ed. Maré" author="Mary Shelley" style="red" imageUrl={coverFor("frankenstein")} /></div>
          <div className="w-1/3 rotate-2"><Cover title="Don Quijote de la Mancha" publisher="La Otra" author="Miguel de Cervantes" style="sky" imageUrl={coverFor("don-quijote-de-la-mancha")} /></div>
          <Stamp tone="red" rotate={-10} size={86} shape="seal" mark="❦" className="absolute -bottom-10 -left-8">
            Ex libris
          </Stamp>
        </div>
      </section>

      <Suspense fallback={null}>
        <PicksShelf className="mt-16" buy />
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

async function Shelves() {
  const { newest, withNotes } = await getHomeShelves();
  return <ShelvesView newest={newest} withNotes={withNotes} />;
}

function ShelvesView({ newest, withNotes }: Awaited<ReturnType<typeof getHomeShelves>>) {
  const t = useTranslations("Home");
  return (
    <>
      <section aria-labelledby="new" className="mt-16">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="new" className="text-[1.625rem] font-medium">{t("newArrivals")}</h2>
          <Link href={{ pathname: "/books", query: { sort: "newest" } }} className="text-sm">{t("seeAll")}</Link>
        </div>
        <div className="mt-5"><BookShelf books={newest} buy /></div>
      </section>
      <section aria-labelledby="notes" className="mt-16 border border-ink-blue bg-paper p-6">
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
