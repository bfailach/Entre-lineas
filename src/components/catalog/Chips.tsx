import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { toQuery, type CatalogParams } from "@/lib/catalog/params";

type Chip = { label: string; next: Partial<CatalogParams> };

export function ActiveFilterChips({ params, categoryName, dayName }: { params: CatalogParams; categoryName?: string; dayName?: string }) {
  const t = useTranslations("Catalog");
  const tc = useTranslations("Condition");
  const tk = useTranslations("SellerKind");
  const tl = useTranslations("Language");
  const p = { ...params, page: 1 };
  const chips: Chip[] = [
    ...p.type.map((x) => ({ label: x === "new" ? t("new") : t("used"), next: { ...p, type: p.type.filter((y) => y !== x) } })),
    ...(p.notes ? [{ label: t("marginalia"), next: { ...p, notes: false } }] : []),
    ...(p.signed ? [{ label: t("signed"), next: { ...p, signed: false } }] : []),
    ...p.cond.map((x) => ({ label: tc(x), next: { ...p, cond: p.cond.filter((y) => y !== x) } })),
    ...(p.arrives ? [{ label: p.arrives === "tomorrow" ? t("arrivesTomorrow") : t("arrives3"), next: { ...p, arrives: undefined } }] : []),
    ...(p.min ? [{ label: `≥ $${p.min.toLocaleString("es-CO")}`, next: { ...p, min: undefined } }] : []),
    ...(p.max ? [{ label: `≤ $${p.max.toLocaleString("es-CO")}`, next: { ...p, max: undefined } }] : []),
    ...(p.cat ? [{ label: categoryName ?? p.cat, next: { ...p, cat: undefined } }] : []),
    ...(p.day ? [{ label: dayName ?? p.day, next: { ...p, day: undefined } }] : []),
    ...p.seller.map((x) => ({ label: tk(x), next: { ...p, seller: p.seller.filter((y) => y !== x) } })),
    ...p.lang.map((x) => ({ label: tl(x), next: { ...p, lang: p.lang.filter((y) => y !== x) } })),
    ...(p.rating ? [{ label: p.rating === "4" ? t("rating4") : t("rating3"), next: { ...p, rating: undefined } }] : []),
  ];
  if (!chips.length) return null;
  return (
    <nav aria-label={t("activeFilters")} className="mb-4">
      <ul className="flex flex-wrap gap-2 text-xs">
        {chips.map((c) => (
          <li key={c.label}>
            <Link
              href={`/books${toQuery(c.next)}`}
              aria-label={t("removeFilter", { label: c.label })}
              className="inline-flex min-h-9 items-center gap-2 border border-ink-blue bg-paper px-2.5 no-underline"
            >
              {c.label} <span aria-hidden="true">✕</span>
            </Link>
          </li>
        ))}
        <li>
          <Link href={`/books${toQuery({ q: p.q, sort: p.sort, view: p.view })}`} className="inline-flex min-h-9 items-center px-1">
            {t("clearAll")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export function Pagination({ params, pageCount }: { params: CatalogParams; pageCount: number }) {
  const t = useTranslations("Catalog");
  if (pageCount <= 1) return null;
  const cur = params.page;
  const pages = [...new Set([1, cur - 1, cur, cur + 1, pageCount])].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  const cell = "inline-flex min-h-11 min-w-11 items-center justify-center px-3";
  return (
    <nav aria-label={t("pagination")} className="mt-7">
      <ul className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
        {cur > 1 && (
          <li><Link className={cell} href={`/books${toQuery({ ...params, page: cur - 1 })}`} rel="prev">{t("previous")}</Link></li>
        )}
        {pages.map((n, i) => (
          <li key={n} className="flex items-center gap-1.5">
            {i > 0 && n - pages[i - 1]! > 1 && <span aria-hidden="true">…</span>}
            {n === cur ? (
              <span aria-current="page" aria-label={t("currentPage", { page: n })} className={`${cell} bg-ink-blue text-paper`}>{n}</span>
            ) : (
              <Link className={cell} aria-label={t("page", { page: n })} href={`/books${toQuery({ ...params, page: n })}`}>{n}</Link>
            )}
          </li>
        ))}
        {cur < pageCount && (
          <li><Link className={cell} href={`/books${toQuery({ ...params, page: cur + 1 })}`} rel="next">{t("next")}</Link></li>
        )}
      </ul>
    </nav>
  );
}
