"use client";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { savePromotionAction, type PromotionFormState } from "@/app/[locale]/admin/actions";
import { Button } from "@/components/ui/Button";
import { Checkbox, FieldError, inputClass, labelClass, TextField } from "@/components/ui/Field";

export type PromotionFormValues = {
  id?: string;
  nameEn: string;
  nameEs: string;
  bannerEn: string;
  bannerEs: string;
  startDate: string;
  endDate: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  scope: "all" | "new" | "used" | "category" | "seller" | "edition";
  scopeRef: string;
  specialDayId: string;
  stamp: boolean;
  hasStamp: boolean;
  active: boolean;
};

type Option = { value: string; label: string };

export function PromotionForm({ initial, days, categories, sellers }: { initial: PromotionFormValues; days: Option[]; categories: Option[]; sellers: Option[] }) {
  const [state, action, pending] = useActionState<PromotionFormState, FormData>(savePromotionAction, { status: "idle" });
  // React resets the form after the action, so a failed save remounts it with what was sent as the defaults.
  return <Fields key={state.status === "error" ? state.at : "first"} initial={initial} days={days} categories={categories} sellers={sellers} state={state} action={action} pending={pending} />;
}

function Fields({ initial, days, categories, sellers, state, action, pending }: { initial: PromotionFormValues; days: Option[]; categories: Option[]; sellers: Option[]; state: PromotionFormState; action: (f: FormData) => void; pending: boolean }) {
  const t = useTranslations("Admin");
  const back = state.status === "error" ? state.values : null;
  const [scope, setScope] = useState((back?.scope as PromotionFormValues["scope"]) ?? initial.scope);
  const [type, setType] = useState((back?.discountType as PromotionFormValues["discountType"]) ?? initial.discountType);
  const [bannerEn, setBannerEn] = useState(back?.bannerEn ?? initial.bannerEn);
  const v = (k: keyof PromotionFormValues) => (back ? (back[k] ?? "") : String(initial[k] ?? ""));
  const err = (f: string) => (state.status === "error" && state.fields[f] ? t(`errors.${state.fields[f]}` as "errors.invalid") : undefined);

  return (
    <form action={action} className="grid gap-6" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {state.status === "error" && <FieldError>{t("errors.fixBelow")}</FieldError>}

      <fieldset className="grid gap-4 border border-ink-blue bg-paper p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">{t("promoName")}</legend>
        <TextField label={t("nameEn")} name="nameEn" required maxLength={80} defaultValue={v("nameEn")} error={err("nameEn")} />
        <TextField label={t("nameEs")} name="nameEs" required maxLength={80} defaultValue={v("nameEs")} error={err("nameEs")} />
        <TextField label={t("bannerEn")} name="bannerEn" maxLength={120} defaultValue={v("bannerEn")} onChange={(e) => setBannerEn(e.currentTarget.value)} hint={t("bannerHint")} />
        <TextField label={t("bannerEs")} name="bannerEs" maxLength={120} defaultValue={v("bannerEs")} />
        <div className="sm:col-span-2">
          <p className={labelClass}>{t("preview")}</p>
          <p aria-hidden="true" className="mt-1.5 bg-stamp px-3 py-2 text-center text-xs uppercase tracking-[0.14em] text-paper">
            {bannerEn || t("noBanner")}
          </p>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 border border-ink-blue bg-paper p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold">{t("when")}</legend>
        <label className={labelClass}>
          {t("specialDay")}
          <select name="specialDayId" defaultValue={v("specialDayId")} className={`${inputClass} mt-1.5`}>
            <option value="">{t("noSpecialDay")}</option>
            {days.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </label>
        <TextField label={t("startDate")} name="startDate" type="date" required defaultValue={v("startDate")} error={err("startDate")} />
        <TextField label={t("endDate")} name="endDate" type="date" required defaultValue={v("endDate")} error={err("endDate")} hint={t("datesHint")} />
      </fieldset>

      <fieldset className="grid gap-4 border border-ink-blue bg-paper p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold">{t("discount")}</legend>
        <label className={labelClass}>
          {t("discountType")}
          <select name="discountType" defaultValue={v("discountType")} onChange={(e) => setType(e.currentTarget.value as "percent")} className={`${inputClass} mt-1.5`}>
            <option value="percent">{t("percent")}</option>
            <option value="fixed">{t("fixed")}</option>
          </select>
        </label>
        <TextField
          label={type === "percent" ? t("percentValue") : t("fixedValue")}
          name="discountValue"
          type="number"
          inputMode="numeric"
          min={1}
          max={type === "percent" ? 90 : undefined}
          step={type === "percent" ? 1 : 100}
          required
          defaultValue={v("discountValue")}
          error={err("discountValue")}
        />
        <p className="self-end text-[0.6875rem]">{t("noStacking")}</p>
        <label className={labelClass}>
          {t("appliesTo")}
          <select name="scope" defaultValue={v("scope")} onChange={(e) => setScope(e.currentTarget.value as "all")} className={`${inputClass} mt-1.5`}>
            {(["all", "new", "used", "category", "seller", "edition"] as const).map((s) => (
              <option key={s} value={s}>{t(`scope.${s}`)}</option>
            ))}
          </select>
        </label>
        {scope === "category" && (
          <label className={`${labelClass} sm:col-span-2`}>
            {t("category")}
            <select name="scopeRef" defaultValue={v("scopeRef")} className={`${inputClass} mt-1.5`} aria-invalid={err("scopeRef") ? true : undefined}>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        )}
        {scope === "seller" && (
          <label className={`${labelClass} sm:col-span-2`}>
            {t("seller")}
            <select name="scopeRef" defaultValue={v("scopeRef")} className={`${inputClass} mt-1.5`}>
              {sellers.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        )}
        {scope === "edition" && (
          <TextField className="sm:col-span-2" label={t("edition")} name="scopeRef" defaultValue={v("scopeRef")} hint={t("editionHint")} error={err("scopeRef")} />
        )}
        {err("scopeRef") && scope !== "edition" && <FieldError>{err("scopeRef")}</FieldError>}
      </fieldset>

      <fieldset className="grid gap-2 border border-ink-blue bg-paper p-4">
        <legend className="px-1 text-sm font-semibold">{t("extras")}</legend>
        <Checkbox name="stamp" value="on" defaultChecked={back ? back.stamp === "on" : initial.stamp} disabled={initial.hasStamp} label={initial.hasStamp ? t("stampExists") : t("stampLabel")} />
        {initial.hasStamp && <input type="hidden" name="stamp" value="" />}
        <Checkbox name="active" value="on" defaultChecked={back ? back.active === "on" : initial.active} label={t("activeLabel")} />
      </fieldset>

      <div>
        <Button type="submit" disabled={pending}>{initial.id ? t("savePromo") : t("createPromo")}</Button>
      </div>
    </form>
  );
}
