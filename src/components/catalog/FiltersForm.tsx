import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/Field";
import { buttonClass } from "@/components/ui/Button";
import type { CatalogParams } from "@/lib/catalog/params";
import { LANGUAGES, SELLER_KINDS, USED_CONDITIONS } from "@/lib/catalog/params";

type Category = { slug: string; nameEn: string; nameEs: string; parentId: string | null; id: string };

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-hairline py-3.5 first:border-t-0">
      <legend className="float-left mb-2 w-full text-[0.6875rem] uppercase tracking-[0.14em]">{legend}</legend>
      <div className="clear-left">{children}</div>
    </fieldset>
  );
}

function Radio({ name, value, checked, label }: { name: string; value: string; checked: boolean; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 py-1 text-[0.8125rem] text-ink">
      <input type="radio" name={name} value={value} defaultChecked={checked} className="m-0 size-[18px] accent-ink-blue" />
      {label}
    </label>
  );
}

/**
 * Plain GET form: works without JavaScript and keeps every filter in the URL,
 * so results are shareable. Filters apply on submit, never while typing.
 */
export function FiltersForm({ params, city, categories }: { params: CatalogParams; city: string; categories: Category[] }) {
  const t = useTranslations("Catalog");
  const tc = useTranslations("Condition");
  const tk = useTranslations("SellerKind");
  const tl = useTranslations("Language");
  const locale = useLocale();
  const field = "mt-1 block w-full border border-ink-blue bg-card p-2 text-[0.8125rem] text-ink";

  return (
    <form action={`/${locale}/books`} method="get" aria-label={t("filters")} className="px-4 pb-4 pt-1">
      {params.q && <input type="hidden" name="q" value={params.q} />}
      {params.day && <input type="hidden" name="day" value={params.day} />}
      {params.sort && <input type="hidden" name="sort" value={params.sort} />}
      {params.view && <input type="hidden" name="view" value={params.view} />}

      <Group legend={t("format")}>
        <Checkbox name="type" value="new" label={t("new")} defaultChecked={params.type.includes("new")} />
        <Checkbox name="type" value="used" label={t("used")} defaultChecked={params.type.includes("used")} />
        <Checkbox name="notes" value="1" label={t("marginalia")} defaultChecked={params.notes} />
        <Checkbox name="signed" value="1" label={t("signed")} defaultChecked={params.signed} />
      </Group>

      <Group legend={t("conditionUsed")}>
        {USED_CONDITIONS.map((c) => (
          <Checkbox key={c} name="cond" value={c} label={tc(c)} defaultChecked={params.cond.includes(c)} />
        ))}
      </Group>

      <Group legend={t("arrivesBy", { city })}>
        <Radio name="arrives" value="tomorrow" checked={params.arrives === "tomorrow"} label={t("arrivesTomorrow")} />
        <Radio name="arrives" value="3d" checked={params.arrives === "3d"} label={t("arrives3")} />
        <Radio name="arrives" value="" checked={!params.arrives} label={t("arrivesAny")} />
      </Group>

      <Group legend={t("price")}>
        <div className="flex gap-2">
          <label className="block flex-1 text-[0.6875rem]">
            {t("min")}
            <input name="min" inputMode="numeric" autoComplete="off" defaultValue={params.min ?? ""} className={field} />
          </label>
          <label className="block flex-1 text-[0.6875rem]">
            {t("max")}
            <input name="max" inputMode="numeric" autoComplete="off" defaultValue={params.max ?? ""} className={field} />
          </label>
        </div>
      </Group>

      <Group legend={t("category")}>
        <label className="sr-only" htmlFor="f-cat">{t("category")}</label>
        <select id="f-cat" name="cat" defaultValue={params.cat ?? ""} className={field}>
          <option value="">{t("allCategories")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.parentId ? "— " : ""}
              {locale === "es" ? c.nameEs : c.nameEn}
            </option>
          ))}
        </select>
      </Group>

      <Group legend={t("seller")}>
        {SELLER_KINDS.map((k) => (
          <Checkbox key={k} name="seller" value={k} label={tk(k)} defaultChecked={params.seller.includes(k)} />
        ))}
      </Group>

      <Group legend={t("language")}>
        {LANGUAGES.map((l) => (
          <Checkbox key={l} name="lang" value={l} label={tl(l)} defaultChecked={params.lang.includes(l)} />
        ))}
      </Group>

      <Group legend={t("rating")}>
        <Radio name="rating" value="4" checked={params.rating === "4"} label={t("rating4")} />
        <Radio name="rating" value="3" checked={params.rating === "3"} label={t("rating3")} />
        <Radio name="rating" value="" checked={!params.rating} label={t("anyRating")} />
      </Group>

      <button type="submit" className={buttonClass("primary", "mt-2 w-full")}>
        {t("apply")}
      </button>
    </form>
  );
}
