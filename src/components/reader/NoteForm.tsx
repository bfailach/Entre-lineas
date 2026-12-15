"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { addNoteAction, type NoteState } from "@/app/[locale]/account/reader-actions";
import { Button } from "@/components/ui/Button";
import { inputClass, labelClass } from "@/components/ui/Field";

export function NoteForm({ copyId, seq }: { copyId: string; seq: number }) {
  const t = useTranslations("Copies");
  const [state, action, pending] = useActionState<NoteState, FormData>(addNoteAction, { status: "idle" });
  return (
    <form action={action} className="grid gap-3 border border-ink-blue bg-card p-4">
      <h2 className="text-base font-semibold">{t("writeTitle", { seq })}</h2>
      <input type="hidden" name="copyId" value={copyId} />
      <label className={labelClass}>
        {t("page")}
        <input name="page" type="number" min={1} max={5000} className={`${inputClass} mt-1.5 w-32`} />
      </label>
      <label className={labelClass}>
        {t("note")}
        <textarea name="body" required maxLength={2000} rows={3} className={`${inputClass} mt-1.5`} />
      </label>
      <p className="text-[0.6875rem]">{t("anonymous")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{t("add")}</Button>
        <p role="status" className="text-xs text-ink-blue">
          {state.status === "approved" && t("added")}
          {state.status === "pending" && t("pending")}
          {state.status === "error" && <span className="text-stamp">{t("error")}</span>}
        </p>
      </div>
    </form>
  );
}
