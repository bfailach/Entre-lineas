import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { handedOffConversations } from "@/lib/support/bot";
import { markAnsweredAction } from "../actions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("supportTab") };
}

export default function SupportPage() {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Support />
    </Suspense>
  );
}

async function Support() {
  await adminOrExit("/admin/support");
  const [t, tb, locale, rows] = await Promise.all([getTranslations("Admin"), getTranslations("Bot"), getLocale(), handedOffConversations()]);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("supportTitle")}</h1>
      {rows.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("supportNone")}</p>
      ) : (
        <ol className="mt-6 grid gap-4">
          {rows.map((r) => {
            const headingId = `conv-${r.id}`;
            return (
              <li key={r.id} aria-labelledby={headingId} className="border border-ink-blue bg-paper p-4">
                <h2 id={headingId} className="text-base font-semibold">
                  {r.name ?? t("supportAnonymous")}
                  {r.email && <> · <a href={`mailto:${r.email}`}>{r.email}</a></>}
                </h2>
                <p className="mt-1 text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">
                  {t("supportWhen")} {fmt.format(new Date(r.updatedAt))} · {t("supportTurns")}: {r.turns} · {r.locale.toUpperCase()}
                </p>
                {r.lastQuestion && (
                  <blockquote className="mt-3 border-l-[3px] border-ink-blue pl-3 text-sm">
                    <p className="text-xs">{t("supportLast")}</p>
                    <p className="whitespace-pre-line break-words">{r.lastQuestion}</p>
                  </blockquote>
                )}
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer">{t("supportView")}</summary>
                  <ol className="mt-2 space-y-2">
                    {r.messages.map((m, i) => (
                      <li key={i} className={m.role === "user" ? "font-semibold" : ""}>
                        <span className="sr-only">{m.role === "user" ? tb("you") : tb("assistantSays")}</span>
                        <span aria-hidden="true">{m.role === "user" ? "› " : "‹ "}</span>
                        <span className="whitespace-pre-line break-words">{m.text}</span>
                      </li>
                    ))}
                  </ol>
                </details>
                <form action={markAnsweredAction} className="mt-4">
                  <input type="hidden" name="conversationId" value={r.id} />
                  <Button type="submit" variant="ghost">{t("supportResolve")}</Button>
                </form>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
