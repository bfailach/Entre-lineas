import { getLocale, getTranslations } from "next-intl/server";
import { toggleSaveAction, saveAlertAction, deleteAlertAction } from "@/app/[locale]/saved/actions";
import { ReviewForm } from "@/components/reader/ReviewForm";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox, inputClass, labelClass } from "@/components/ui/Field";
import { getSession } from "@/lib/auth/session";
import { formatMoney, fromMinor } from "@/lib/money";
import { getAlert } from "@/lib/reader/alerts";
import { ownReview, purchaseOf } from "@/lib/reader/reviews";
import { isSaved } from "@/lib/reader/saved";

/** Save and alert controls in the buy box. Reads the session, so render inside <Suspense>. */
export async function ReaderTools({ editionId, slug }: { editionId: string; slug: string }) {
  const t = await getTranslations("Saved");
  const locale = await getLocale();
  const session = await getSession();
  if (!session) {
    return (
      <ButtonLink href={{ pathname: "/sign-in", query: { next: `/books/${slug}` } }} variant="ghost" className="mt-2 w-full">
        {t("signInToSave")}
      </ButtonLink>
    );
  }
  const [saved, alert] = await Promise.all([isSaved(session.user.id, editionId), getAlert(session.user.id, editionId)]);
  return (
    <div className="mt-2 grid gap-2">
      <form action={toggleSaveAction}>
        <input type="hidden" name="editionId" value={editionId} />
        <input type="hidden" name="back" value={`/books/${slug}`} />
        <Button type="submit" variant="ghost" className="w-full" aria-pressed={saved}>
          {saved ? `♥ ${t("savedButton")}` : `♡ ${t("saveButton")}`}
        </Button>
      </form>
      <details className="border border-dashed border-ink-blue px-3 py-2 text-xs" open={Boolean(alert) || undefined}>
        <summary className="min-h-8 cursor-pointer uppercase tracking-[0.1em] text-ink-blue">
          {alert ? t("alertOn", { price: alert.maxPriceMinor ? formatMoney(alert.maxPriceMinor, "COP", locale) : t("anyPrice") }) : t("alertMe")}
        </summary>
        <form action={saveAlertAction} className="mt-2 grid gap-2">
          <input type="hidden" name="editionId" value={editionId} />
          <input type="hidden" name="back" value={`/books/${slug}`} />
          <label className={labelClass}>
            {t("maxPrice")}
            <input name="maxPrice" type="number" min={1000} step={100} defaultValue={alert?.maxPriceMinor ? fromMinor(alert.maxPriceMinor) : ""} className={`${inputClass} mt-1`} />
          </label>
          <Checkbox name="usedOk" label={t("usedOk")} defaultChecked={alert ? alert.usedOk : true} />
          <Checkbox name="notesOnly" label={t("notesOnly")} defaultChecked={alert?.withMarginaliaOnly ?? false} />
          <Button type="submit" variant="ghost">{alert ? t("updateAlert") : t("createAlert")}</Button>
        </form>
        {alert && (
          <form action={deleteAlertAction} className="mt-1">
            <input type="hidden" name="editionId" value={editionId} />
            <input type="hidden" name="back" value={`/books/${slug}`} />
            <button type="submit" className="min-h-11 text-[0.6875rem] uppercase tracking-[0.1em] text-stamp underline">{t("removeAlert")}</button>
          </form>
        )}
      </details>
    </div>
  );
}

export async function ReviewComposer({ editionId, slug }: { editionId: string; slug: string }) {
  const t = await getTranslations("Reviews");
  const session = await getSession();
  if (!session) {
    return (
      <p className="text-sm">
        <ButtonLink href={{ pathname: "/sign-in", query: { next: `/books/${slug}` } }} variant="ghost">{t("signInToReview")}</ButtonLink>
      </p>
    );
  }
  const [mine, bought] = await Promise.all([ownReview(session.user.id, editionId), purchaseOf(session.user.id, editionId)]);
  return <ReviewForm editionId={editionId} initial={mine} verified={Boolean(bought)} />;
}
