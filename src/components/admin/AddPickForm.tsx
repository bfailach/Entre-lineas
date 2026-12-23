"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { addPickAction, type AddPickState } from "@/app/[locale]/admin/actions";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";

/** Adds a book to an occasion by title or ISBN, with the catalog's titles suggested while typing. */
export function AddPickForm({ day, suggestions }: { day: string; suggestions: { value: string }[] }) {
  const t = useTranslations("Admin");
  const [state, action, pending] = useActionState<AddPickState, FormData>(addPickAction, { status: "idle" });
  return (
    <form action={action} className="mt-5 flex max-w-xl flex-wrap items-start gap-3">
      <input type="hidden" name="day" value={day} />
      <TextField
        label={t("pickAddLabel")}
        name="book"
        list="pick-books"
        required
        autoComplete="off"
        className="min-w-60 flex-1"
        defaultValue={state.status === "error" ? state.book : ""}
        error={state.status === "error" ? t(`pickError.${state.reason}`) : undefined}
      />
      <datalist id="pick-books">
        {suggestions.map((s) => <option key={s.value} value={s.value} />)}
      </datalist>
      <Button type="submit" disabled={pending} className="mt-[1.375rem]">{t("pickAdd")}</Button>
    </form>
  );
}
