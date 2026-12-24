import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { inputClass, labelClass } from "@/components/ui/Field";
import { Link } from "@/i18n/navigation";
import { moderationQueue } from "@/lib/admin/moderation";
import { moderateAction } from "../actions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("moderationTab") };
}

export default function ModerationPage() {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Moderation />
    </Suspense>
  );
}

async function Moderation() {
  await adminOrExit("/admin/moderation");
  const [t, locale, queue] = await Promise.all([getTranslations("Admin"), getLocale(), moderationQueue()]);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("moderationTitle")}</h1>
      <p className="mt-1 text-sm">{t("moderationLead")}</p>
      {queue.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("queueEmpty")}</p>
      ) : (
        <ol className="mt-6 grid gap-4">
          {queue.map((q) => {
            const headingId = `case-${q.subjectId}`;
            const kind = q.subjectType === "review" ? t("aReview") : t("aNote");
            return (
              <li key={q.subjectId} aria-labelledby={headingId} className="border border-ink-blue bg-paper p-4">
                <h2 id={headingId} className="text-base font-semibold">
                  {kind} · <Link href={`/books/${q.bookSlug}`}>{q.bookTitle}</Link>
                </h2>
                <p className="mt-1 text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">
                  {q.reasons.map((r) => (r.kind === "reported" ? t("reportedTimes", { count: r.count }) : r.kind === "edited_after_hidden" ? t("editedAfterHidden") : t("heldForLinks"))).join(" · ")}
                  {" · "}
                  {t("currently", { status: t(`subjectStatus.${q.status}` as "subjectStatus.pending") })}
                  {" · "}
                  {fmt.format(new Date(q.firstAt))}
                </p>
                <blockquote className="mt-3 border-l-[3px] border-ink-blue pl-3 text-sm">
                  {q.rating != null && <p aria-label={t("ratingOf", { rating: q.rating })}>{"★".repeat(q.rating)}{"☆".repeat(5 - q.rating)}</p>}
                  {q.title && <p className="font-semibold">{q.title}</p>}
                  {q.page != null && <p className="text-xs">{t("page", { page: q.page })}</p>}
                  <p className="whitespace-pre-line break-words">{q.text || t("noText")}</p>
                  <footer className="mt-1 text-xs">— {q.authorName}</footer>
                </blockquote>
                <form action={moderateAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <input type="hidden" name="subjectType" value={q.subjectType} />
                  <input type="hidden" name="subjectId" value={q.subjectId} />
                  <label className={labelClass}>
                    {t("decisionNote")}
                    <input name="note" maxLength={500} className={`${inputClass} mt-1.5`} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" name="decision" value="publish" aria-label={t(q.status === "published" ? "keepFor" : "publishFor", { kind: kind.toLowerCase(), book: q.bookTitle })}>{q.status === "published" ? t("keep") : t("publish")}</Button>
                    <Button type="submit" name="decision" value="hide" variant="ghost" aria-label={t("hideFor", { kind: kind.toLowerCase(), book: q.bookTitle })}>{t("hide")}</Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
