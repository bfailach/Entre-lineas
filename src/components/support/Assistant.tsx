"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant } from "@/app/[locale]/help/actions";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/money";
import type { BotReply } from "@/lib/support/rules";

type Turn = { id: number; role: "user" | "assistant" } & BotReply;

const MAX = 600;

/** The reader assistant: a conversation log, quick questions and a message box. */
export function Assistant({ initialQuestion = "" }: { initialQuestion?: string }) {
  const t = useTranslations("Bot");
  const ts = useTranslations("Status");
  const locale = useLocale();
  const [turns, setTurns] = useState<Turn[]>([{ id: 0, role: "assistant", text: t("welcome") }]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState(initialQuestion);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns, pending]);

  function send(text: string) {
    const q = text.trim().slice(0, MAX);
    if (!q || pending) return;
    setFailed(false);
    setTurns((all) => [...all, { id: nextId.current++, role: "user", text: q }]);
    setDraft("");
    start(async () => {
      try {
        const res = await askAssistant(conversationId, q);
        if ("error" in res) return;
        setConversationId(res.conversationId);
        setTurns((all) => [...all, { id: nextId.current++, role: "assistant", ...res.reply }]);
      } catch {
        setFailed(true);
      }
    });
  }

  const quick = [t("quick.order"), t("quick.recommend"), t("quick.returns"), t("quick.shipping")];
  const dateFmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { day: "numeric", month: "short", timeZone: "UTC" });
  const range = (from: string | null, to: string | null) =>
    from && to ? (from === to ? dateFmt.format(new Date(from)) : `${dateFmt.format(new Date(from))} – ${dateFmt.format(new Date(to))}`) : null;

  return (
    <section aria-labelledby="assistant-title" className="flex flex-col border border-ink-blue bg-paper">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink-blue px-4 py-3">
        <h2 id="assistant-title" className="text-lg font-medium">
          {t("title")}
        </h2>
        <p className="text-xs text-ink">{t("sources")}</p>
      </header>

      <div ref={logRef} role="log" aria-live="polite" aria-label={t("conversation")} tabIndex={0} className="flex max-h-[28rem] min-h-64 flex-col gap-4 overflow-y-auto p-4">
        {turns.map((turn) => (
          <div key={turn.id} className={turn.role === "user" ? "ml-auto max-w-[85%]" : "mr-auto max-w-[95%]"}>
            <p className="sr-only">{turn.role === "user" ? t("you") : t("assistantSays")}</p>
            <div className={turn.role === "user" ? "bg-ink-blue px-3.5 py-2.5 text-paper" : "border border-hairline bg-card px-3.5 py-2.5 text-ink"}>
              {turn.text.split(/\n{2,}/).map((para, i) => (
                <p key={i} className={i > 0 ? "mt-2 whitespace-pre-line text-[0.9375rem]" : "whitespace-pre-line text-[0.9375rem]"}>
                  {para}
                </p>
              ))}
            </div>

            {turn.orders?.map((o) => (
              <div key={o.number} className="mt-2 border border-ink-blue bg-paper p-3 text-sm">
                <p className="font-semibold">
                  {t("orderCard", { number: o.number })} · {ts(o.status)}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {o.packages.map((p, i) => (
                    <li key={i}>
                      {p.seller}: {ts(p.status)}
                      {range(p.etaFrom, p.etaTo) && <> · {t("arrives", { range: range(p.etaFrom, p.etaTo)! })}</>}
                      {p.carrier && p.tracking && <> · {t("tracking", { carrier: p.carrier, number: p.tracking })}</>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {turn.cards && turn.cards.length > 0 && (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {turn.cards.map((c) => (
                  <li key={c.slug} className="border border-ink-blue bg-paper p-3">
                    <Link href={`/books/${c.slug}`} className="font-semibold">
                      {c.title}
                    </Link>
                    {c.authors && <p className="text-xs text-ink">{c.authors}</p>}
                    {c.priceMinor !== null && (
                      <p className="mt-1 text-xs text-ink">
                        {t("from", { price: formatMoney(c.priceMinor, "COP", locale) })}
                        {c.hasUsed && <> · {t("usedAvailable")}</>}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {turn.links && turn.links.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {turn.links.map((l) => (
                  <Link key={l.href} href={l.href}>
                    {l.label}
                  </Link>
                ))}
              </p>
            )}
            {turn.handoff && <p className="mt-2 text-xs text-ink">{t("handedOff")}</p>}
          </div>
        ))}
        {pending && (
          <p className="mr-auto text-sm text-ink" aria-hidden="true">
            {t("thinking")}
          </p>
        )}
      </div>
      <p role="status" className="sr-only">
        {pending ? t("thinking") : ""}
      </p>
      {failed && (
        <p role="alert" className="border-t border-stamp px-4 py-2 text-sm text-stamp">
          {t("error")}
        </p>
      )}

      <div className="border-t border-ink-blue p-4">
        <div role="group" aria-label={t("quickLabel")} className="mb-3 flex flex-wrap gap-2">
          {quick.map((q) => (
            <button
              key={q}
              type="button"
              disabled={pending}
              onClick={() => send(q)}
              className="min-h-11 border border-ink-blue px-3 text-xs uppercase tracking-[0.08em] hover:bg-sky disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <label htmlFor="assistant-input" className="sr-only">
            {t("inputLabel")}
          </label>
          <input
            id="assistant-input"
            value={draft}
            maxLength={MAX}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("placeholder")}
            className="min-h-11 min-w-0 flex-1 border border-ink-blue bg-card px-3 text-[0.9375rem] text-ink placeholder:text-ink/60"
          />
          <button type="submit" disabled={pending || !draft.trim()} className="min-h-11 bg-ink-blue px-4 text-sm uppercase tracking-[0.08em] text-paper disabled:opacity-60">
            {t("send")}
          </button>
        </form>
      </div>
    </section>
  );
}
