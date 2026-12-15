"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { SORTS, toQuery, type CatalogParams } from "@/lib/catalog/params";

const labels = {
  relevance: "sortRelevance",
  price_asc: "sortPriceAsc",
  price_desc: "sortPriceDesc",
  newest: "sortNewest",
  rating: "sortRating",
  notes: "sortNotes",
} as const;

export function SortSelect({ params }: { params: CatalogParams }) {
  const t = useTranslations("Catalog");
  const router = useRouter();
  return (
    <>
      <label htmlFor="sort" className="text-xs uppercase tracking-[0.1em]">
        {t("sort")}
      </label>
      <select
        id="sort"
        value={params.sort ?? "relevance"}
        onChange={(e) => router.push(`/books${toQuery({ ...params, sort: e.target.value as CatalogParams["sort"], page: 1 })}`)}
        className="min-h-11 border border-ink-blue bg-paper px-2.5 text-[0.8125rem] text-ink"
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {t(labels[s])}
          </option>
        ))}
      </select>
    </>
  );
}
