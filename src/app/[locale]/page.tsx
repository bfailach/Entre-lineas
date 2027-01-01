import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { localeAlternates } from "@/lib/seo";
import { Suspense } from "react";
import { BookShelf } from "@/components/book/BookCard";
import { PicksShelf } from "@/components/reader/PicksShelf";
import { ButtonLink } from "@/components/ui/Button";
import { BestBooks } from "@/components/home/BestBooks";
import { Art } from "@/components/home/Art";
import { NotedBook } from "@/components/home/Illustrations";
import { OccasionPanel } from "@/components/home/OccasionPanel";
import { SellBanner } from "@/components/home/SellBanner";
import { SubjectWall } from "@/components/home/SubjectWall";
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
  return (
    <main className="mx-auto max-w-[1680px] px-4 pb-10 pt-8 md:px-8 md:pt-10">
      <Hero />
      <Suspense fallback={null}>
        <Occasion />
      </Suspense>

      <Suspense fallback={null}>
        <PicksShelf className="mt-14" buy />
      </Suspense>

      <Suspense fallback={<ShelfSkeleton />}>
        <Shelves />
      </Suspense>

      <SellBanner />
    </main>
  );
}

async function Occasion() {
  const { occasion } = await getHome();
  return occasion && <OccasionPanel occasion={occasion} className="mt-12" />;
}

/** The headline, next to a reader at work with a lion asleep, and two notes someone left on the picture. */
function Hero() {
  const t = useTranslations("Home");
  const note = "hand-note absolute bg-paper px-2.5 pb-1.5 pt-1 font-hand text-[1.1875rem] font-semibold leading-none text-sale md:text-[1.5625rem]";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-12">
      <section aria-labelledby="hero" className="self-center">
        <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("eyebrow")}</p>
        <h1 id="hero" className="mt-3 text-[2.375rem] font-medium leading-[1.04] text-balance lg:text-[3.625rem]">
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
      <div className="relative h-64 overflow-hidden border border-ink-blue md:h-auto md:min-h-[30rem]">
        <Art name="jerome" alt={t("heroAlt")} position="50% 84%" sizes="(min-width: 768px) 55vw, 100vw" eager />
        <span aria-hidden="true" className={`${note} left-4 top-4 -rotate-2`}>{t("heroNote1")}</span>
        <span aria-hidden="true" className={`${note} bottom-5 right-4 rotate-[1.5deg]`}>{t("heroNote2")}</span>
      </div>
    </div>
  );
}

async function Shelves() {
  const [home, categories] = await Promise.all([getHome(), getCategories()]);
  return <ShelvesView {...home} categories={categories} />;
}

function ShelvesView({ best, newest, withNotes, categories }: Omit<HomeData, "occasion"> & { categories: Awaited<ReturnType<typeof getCategories>> }) {
  const t = useTranslations("Home");
  const parents = new Set(categories.map((c) => c.parentId));
  return (
    <>
      <BestBooks best={best} />

      <SubjectWall categories={categories.filter((c) => !parents.has(c.id))} />

      <section aria-labelledby="new" className="mt-14">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="new" className="text-[1.625rem] font-medium">{t("newArrivals")}</h2>
          <Link href={{ pathname: "/books", query: { sort: "newest" } }} className="text-sm">{t("seeAll")}</Link>
        </div>
        <div className="mt-5"><BookShelf books={newest} buy /></div>
      </section>
      <section aria-labelledby="notes" className="mt-14 border border-ink-blue bg-paper p-6">
        <div className="-mx-6 -mt-6 grid border-b border-ink-blue sm:grid-cols-[1fr_16rem] md:grid-cols-[1fr_24rem]">
          <div className="self-center p-6 md:pr-10">
            <h2 id="notes" className="text-[1.625rem] font-medium">{t("marginalia")}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink">{t("marginaliaLead")}</p>
            <p className="mt-3 text-sm"><Link href={{ pathname: "/books", query: { notes: "1" } }}>{t("seeAll")}</Link></p>
          </div>
          <NotedBook label={t("notesAlt")} className="h-44 w-full max-sm:order-first md:h-52" />
        </div>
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
