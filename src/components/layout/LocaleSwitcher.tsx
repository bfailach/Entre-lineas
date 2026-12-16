"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cx } from "@/components/ui/cx";

function Switch({ query, pathname }: { query: string; pathname: string }) {
  const t = useTranslations("Header");
  const locale = useLocale();
  return (
    <div role="group" aria-label={t("language")} className="flex w-fit border border-current">
      {routing.locales.map((l, i) => (
        <Link
          key={l}
          href={`${pathname}${query}`}
          locale={l}
          lang={l}
          hrefLang={l}
          aria-current={l === locale ? "true" : undefined}
          className={cx(
            "flex min-h-9 min-w-9 items-center justify-center px-2.5 text-xs uppercase tracking-[0.1em] no-underline",
            i > 0 && "border-l border-current",
            l === locale ? "bg-ink-blue text-paper hover:text-paper" : "text-ink-blue",
          )}
        >
          {l}
        </Link>
      ))}
    </div>
  );
}

export function LocaleSwitcherWithQuery() {
  const sp = useSearchParams();
  const pathname = usePathname();
  const q = sp.toString();
  return <Switch pathname={pathname} query={q ? `?${q}` : ""} />;
}

/** Shell fallback before the URL is known: links to each locale's home. */
export function LocaleSwitcherPlain() {
  return <Switch pathname="/" query="" />;
}
