import { cx } from "@/components/ui/cx";
import { coverColors, type CoverStyle } from "./palette";

/**
 * Covers are drawn from the palette until a publisher uploads art.
 * Decorative by default: the title is always in text next to it.
 */
export function Cover({
  title,
  author,
  publisher,
  style,
  imageUrl,
  size = "sm",
  className,
  decorative = true,
}: {
  title: string;
  author?: string;
  publisher?: string | null;
  style: CoverStyle;
  imageUrl?: string | null;
  size?: "sm" | "lg";
  className?: string;
  decorative?: boolean;
}) {
  const c = coverColors[style];
  const common = cx(
    "relative block aspect-[2/3] w-full overflow-hidden shadow-[var(--shadow-cover)]",
    style === "sky" && "outline outline-1 -outline-offset-1 outline-ink-blue",
    className,
  );
  if (imageUrl) {
    return (
      // Publisher art comes from our image CDN in phase 2; plain img keeps CSP simple meanwhile.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={imageUrl} alt={decorative ? "" : title} className={cx(common, "object-cover")} loading="lazy" />
    );
  }
  return (
    <span
      aria-hidden={decorative || undefined}
      className={cx(
        common,
        c.dots === "light" ? "halftone" : "halftone-dark",
        "flex flex-col justify-between font-semibold uppercase",
        size === "lg" ? "p-7 text-[0.6875rem] tracking-[0.14em]" : "p-2.5 text-[0.5625rem] tracking-[0.08em]",
      )}
      style={{ backgroundColor: c.bg, color: c.fg }}
    >
      <span className="truncate">{publisher}</span>
      <span
        className={cx(
          "block normal-case",
          size === "lg" ? "text-[2.4rem] leading-none tracking-[-0.01em]" : "text-[0.9375rem] leading-[1.1]",
        )}
      >
        <span className="uppercase">{title}</span>
        {size === "lg" && author && (
          <span className="mt-4 block border-t border-current pt-2.5 text-[0.8125rem] font-normal uppercase tracking-[0.1em]">
            {author}
          </span>
        )}
      </span>
      <span className="truncate">{size === "sm" ? author : null}</span>
    </span>
  );
}
