"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { helpfulAction, reportAction } from "@/app/[locale]/books/[slug]/actions";

export function ReviewActions({ reviewId, slug, helpful }: { reviewId: string; slug: string; helpful: number }) {
  const t = useTranslations("Reviews");
  const [reported, report, pending] = useActionState(reportAction, false);
  const btn = "min-h-11 px-2 text-[0.6875rem] uppercase tracking-[0.1em] text-ink-blue underline";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <form action={helpfulAction}>
        <input type="hidden" name="reviewId" value={reviewId} />
        <input type="hidden" name="slug" value={slug} />
        <button type="submit" className={btn}>{t("helpful", { count: helpful })}</button>
      </form>
      {reported ? (
        <p role="status" className="text-[0.6875rem] text-ink-blue">{t("reported")}</p>
      ) : (
        <form action={report}>
          <input type="hidden" name="reviewId" value={reviewId} />
          <input type="hidden" name="slug" value={slug} />
          <button type="submit" disabled={pending} className={btn}>{t("report")}</button>
        </form>
      )}
    </div>
  );
}
