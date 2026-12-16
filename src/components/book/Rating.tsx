import { useLocale, useTranslations } from "next-intl";
import { cx } from "@/components/ui/cx";

/**
 * A book's reader score: five stars filled to the average, the number and how
 * many readers rated it. Renders nothing until someone has rated the book.
 */
export function Rating({
  avg,
  count,
  size = "sm",
  showCount = true,
  className,
}: {
  avg: number;
  count: number;
  size?: "sm" | "md";
  showCount?: boolean;
  className?: string;
}) {
  const t = useTranslations("Common");
  const locale = useLocale();
  if (!count || !avg) return null;
  const pct = Math.max(0, Math.min(100, (avg / 5) * 100));
  return (
    <p className={cx("flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-none text-ink", size === "md" ? "text-[0.8125rem]" : "text-[0.6875rem]", className)}>
      <span className="sr-only">{t("ratingAria", { rating: avg.toFixed(1), count })}</span>
      <span aria-hidden="true" className={cx("relative inline-block whitespace-nowrap tracking-[0.06em]", size === "md" ? "text-base" : "text-[0.8125rem]")}>
        <span className="text-ink-blue/25">★★★★★</span>
        <span className="absolute inset-y-0 left-0 overflow-hidden text-stamp" style={{ width: `${pct}%` }}>★★★★★</span>
      </span>
      <b aria-hidden="true" className="font-semibold text-ink-blue">{avg.toFixed(1)}</b>
      {showCount && (
        <span aria-hidden="true" className="text-ink/70">({count.toLocaleString(locale === "es" ? "es-CO" : "en-US")})</span>
      )}
    </p>
  );
}
