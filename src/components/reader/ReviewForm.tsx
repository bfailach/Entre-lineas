"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { saveReviewAction, type ReviewState } from "@/app/[locale]/books/[slug]/actions";
import { Button } from "@/components/ui/Button";
import { inputClass, labelClass } from "@/components/ui/Field";

export function ReviewForm({ editionId, initial, verified }: { editionId: string; initial: { rating: number; title: string | null; body: string | null } | null; verified: boolean }) {
  const t = useTranslations("Reviews");
  const [state, action, pending] = useActionState<ReviewState, FormData>(saveReviewAction, { status: "idle" });
  return (
    <form action={action} className="grid gap-3 border border-ink-blue bg-card p-4">
      <h3 className="text-base font-semibold">{initial ? t("editYours") : t("writeOne")}</h3>
      <input type="hidden" name="editionId" value={editionId} />
      <fieldset>
        <legend className={labelClass}>{t("rating")}</legend>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 border border-ink-blue/60 bg-paper px-2 text-sm has-[:checked]:border-2 has-[:checked]:border-ink-blue has-[:checked]:bg-sky">
              <input type="radio" name="rating" value={n} required defaultChecked={initial?.rating === n} className="sr-only" />
              <span aria-hidden="true">{n} ★</span>
              <span className="sr-only">{t("stars", { count: n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className={labelClass}>
        {t("title")}
        <input name="title" maxLength={120} defaultValue={initial?.title ?? ""} className={`${inputClass} mt-1.5`} />
      </label>
      <label className={labelClass}>
        {t("body")}
        <textarea name="body" maxLength={4000} rows={4} defaultValue={initial?.body ?? ""} className={`${inputClass} mt-1.5`} />
      </label>
      <p className="text-[0.6875rem]">{verified ? t("willBeVerified") : t("notVerified")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{t("publish")}</Button>
        <p role="status" className="text-xs text-ink-blue">
          {state.status === "published" && t("published")}
          {state.status === "pending" && t("pending")}
          {state.status === "error" && <span className="text-stamp">{t("error")}</span>}
        </p>
      </div>
    </form>
  );
}
