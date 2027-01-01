import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ActiveFilterChips, Pagination } from "@/components/catalog/Chips";
import { FilterPanel } from "@/components/catalog/FilterPanel";
import { FiltersForm } from "@/components/catalog/FiltersForm";
import { CoverGrid } from "@/components/catalog/Results";
import { SortSelect } from "@/components/catalog/SortSelect";
import { Link } from "@/i18n/navigation";
import { parseCatalogParams, toQuery, type CatalogParams } from "@/lib/catalog/params";
import { getActivePromotions, getCategories, getSpecialDay, searchCatalog, type ActivePromotion, type CatalogItem, type CatalogResult } from "@/lib/catalog/queries";
import { didYouMean } from "@/lib/catalog/suggest";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { normalizeCity } from "@/lib/eta";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/books">): Promise<Metadata> {
  const t = await getTranslations("Catalog");
  return { title: t("title"), alternates: localeAlternates((await params).locale, "/books") };
}

export default function CatalogPage({ searchParams }: PageProps<"/[locale]/books">) {
  return (
    <main className="mx-auto max-w-[1680px] px-4 pb-20 pt-6 md:px-8">
      <Suspense fallback={<CatalogFallback />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/[locale]/books">["searchParams"] }) {
  const params = parseCatalogParams(await searchParams);
  const { city } = await getDeliverTo();
  const [result, categories, promotions, suggestion, day] = await Promise.all([
    searchCatalog(params, normalizeCity(city)),
    getCategories(),
    getActivePromotions(),
    params.q ? didYouMean(params.q) : null,
    params.day ? getSpecialDay(params.day) : null,
  ]);
  return <CatalogView params={params} city={city} result={result} categories={categories} promotions={promotions} suggestion={suggestion} day={day} />;
}

function saleFor(promotions: ActivePromotion[]) {
  return (b: CatalogItem): number | null => {
    for (const p of promotions) {
      if (p.discountType !== "percent") continue;
      if (p.scope === "all" || (p.scope === "used" && b.hasUsed) || (p.scope === "new" && b.hasNew)) return p.discountValue;
    }
    return null;
  };
}

function CatalogView({
  params,
  city,
  result,
  categories,
  promotions,
  suggestion,
  day,
}: {
  params: CatalogParams;
  city: string;
  result: CatalogResult;
  categories: Awaited<ReturnType<typeof getCategories>>;
  promotions: ActivePromotion[];
  suggestion: string | null;
  day: Awaited<ReturnType<typeof getSpecialDay>>;
}) {
  const t = useTranslations("Catalog");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const category = categories.find((c) => c.slug === params.cat);
  const categoryName = category ? (locale === "es" ? category.nameEs : category.nameEn) : undefined;
  const dayName = day ? (locale === "es" ? day.nameEs : day.nameEn) : undefined;
  const title = params.q ? t("searchTitle", { q: params.q }) : (categoryName ?? (dayName ? t("dayTitle", { day: dayName }) : t("title")));
  return (
    <>
      <nav aria-label={tc("breadcrumb")} className="text-xs tracking-[0.08em]">
        <Link href="/">{tc("home")}</Link> / <span className="text-ink">{tc("books")}</span>
      </nav>
      <div className="mb-5 mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[2.125rem] font-medium">{title}</h1>
          <p className="mt-1.5 text-[0.8125rem] text-ink" role="status">
            {t("results", { count: result.total })}
          </p>
          {suggestion && (
            <p className="mt-1.5 text-[0.9375rem]">
              {t.rich("didYouMean", {
                q: suggestion,
                link: (chunks) => (
                  <Link href={`/books${toQuery({ ...params, q: suggestion, page: 1 })}`} className="font-semibold">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SortSelect params={params} />
        </div>
      </div>

      <div className="flex flex-col gap-8 md:flex-row md:items-start">
        <FilterPanel summary={<>{t("showFilters")} <span aria-hidden="true" className="group-open:rotate-180">▾</span></>}>
          <FiltersForm params={params} city={city} categories={categories} />
        </FilterPanel>

        <section aria-label={t("results_region")} className="min-w-0 flex-1">
          <ActiveFilterChips params={params} categoryName={categoryName} dayName={dayName} />
          {result.items.length === 0 ? (
            <div className="border border-dashed border-ink-blue bg-paper p-8 text-center text-ink">
              <p className="text-base">{t("empty")}</p>
              <p className="mt-2 text-sm">{t("emptyHint")}</p>
            </div>
          ) : (
            <CoverGrid items={result.items} saleFor={saleFor(promotions)} pick={params.notes || params.sort === "notes" ? "notes" : params.type?.length === 1 && params.type[0] === "used" ? "used" : undefined} />
          )}
          <Pagination params={params} pageCount={result.pageCount} />
        </section>
      </div>
    </>
  );
}

function CatalogFallback() {
  const t = useTranslations("Catalog");
  return (
    <div aria-busy="true">
      <h1 className="mt-8 text-[2.125rem] font-medium">{t("title")}</h1>
      <div aria-hidden="true" className="mt-6 h-96 animate-pulse border border-ink-blue bg-paper" />
    </div>
  );
}
