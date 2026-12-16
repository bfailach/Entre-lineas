import { useTranslations } from "next-intl";

/**
 * A small "Translated from English · Show original" line under a translated reader text.
 * Built on details/summary so it works without JavaScript.
 */
export function TranslatedFrom({ from, children, className = "" }: { from: "en" | "es"; children: React.ReactNode; className?: string }) {
  const t = useTranslations("Translation");
  return (
    <details className={`translated-from mt-1 text-[0.6875rem] text-ink/80 ${className}`}>
      <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1 uppercase tracking-[0.1em] [&::-webkit-details-marker]:hidden">
        {t(from === "en" ? "fromEn" : "fromEs")} · <span className="underline">{t("showOriginal")}</span>
      </summary>
      <div lang={from} className="mt-1 border-l-2 border-ink-blue/30 pl-2.5 text-[0.8125rem] normal-case tracking-normal text-ink">
        {children}
      </div>
    </details>
  );
}
