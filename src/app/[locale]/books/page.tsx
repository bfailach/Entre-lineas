import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ActiveFilterChips, Pagination } from "@/components/catalog/Chips";
import { FiltersForm } from "@/components/catalog/FiltersForm";
import { CoverGrid, StackView } from "@/components/catalog/Results";
import { SortSelect } from "@/components/catalog/SortSelect";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";
import { parseCatalogParams, toQuery, type CatalogParams } from "@/lib/catalog/params";
import { getActivePromotions, getCategories, searchCatalog, type ActivePromotion, type CatalogItem, type CatalogResult } from "@/lib/catalog/queries";
import { didYouMean } from "@/lib/catalog/suggest";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Catalog");
  return { title: t("title") };
}

export default function CatalogPage({ searchParams }: PageProps<"/[locale]/books">) {
  return (
    <main className="mx-auto max-w-[1360px] px-4 pb-20 pt-6 md:px-8">
      <Suspense fallback={<CatalogFallback />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/[locale]/books">["searchParams"] }) {
  const params = parseCatalogParams(await searchParams);
  const [result, categories, promotions, suggestion] = await Promise.all([
    searchCatalog(params),
    getCategories(),
    getActivePromotions(),
    params.q ? didYouMean(params.q) : null,
  ]);
  return <CatalogView params={params} result={result} categories={categories} promotions={promotions} suggestion={suggestion} />;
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
  result,
  categories,
  promotions,
  suggestion,
}: {
  params: CatalogParams;
  result: CatalogResult;
  categories: Awaited<ReturnType<typeof getCategories>>;
  promotions: ActivePromotion[];
  suggestion: string | null;
}) {
  const t = useTranslations("Catalog");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const view = params.view ?? "stack";
  const category = categories.find((c) => c.slug === params.cat);
  const categoryName = category ? (locale === "es" ? category.nameEs : category.nameEn) : undefined;
  const title = params.q ? t("searchTitle", { q: params.q }) : (categoryName ?? t("title"));
  const toggle = (v: "stack" | "covers", label: string, first: boolean) => (
    <Link
      href={`/books${toQuery({ ...params, view: v })}`}
      aria-current={view === v ? "true" : undefined}
      className={cx(
        "inline-flex min-h-11 items-center px-3.5 text-xs uppercase tracking-[0.1em] no-underline",
        !first && "border-l border-ink-blue",
        view === v ? "bg-ink-blue text-paper hover:text-paper" : "bg-paper",
      )}
    >
      {label}
    </Link>
  );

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
          <div role="group" aria-label={t("view")} className="flex border border-ink-blue">
            {toggle("stack", t("viewStack"), true)}
            {toggle("covers", t("viewCovers"), false)}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-8 md:flex-row md:items-start">
        <details className="group border border-ink-blue bg-paper md:w-[280px] md:shrink-0" open>
          <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-xs uppercase tracking-[0.14em] md:hidden">
            {t("showFilters")} <span aria-hidden="true" className="group-open:rotate-180">▾</span>
          </summary>
          <FiltersForm params={params} categories={categories} />
        </details>

        <section aria-label={t("results_region")} className="min-w-0 flex-1">
          <ActiveFilterChips params={params} categoryName={categoryName} />
          {result.items.length === 0 ? (
            <div className="border border-dashed border-ink-blue bg-paper p-8 text-center text-ink">
              <p className="text-base">{t("empty")}</p>
              <p className="mt-2 text-sm">{t("emptyHint")}</p>
            </div>
          ) : view === "stack" ? (
            <StackView items={result.items} saleFor={saleFor(promotions)} />
          ) : (
            <CoverGrid items={result.items} saleFor={saleFor(promotions)} />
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
