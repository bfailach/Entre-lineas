import { cx } from "@/components/ui/cx";
import { coverColors, type CoverStyle } from "./palette";

/**
 * Grids and shelves show covers a few hundred pixels wide, so they offer the
 * 300px WebP made by scripts/cover-thumbs.ts and let the browser pick; the
 * 600px original stays for the book page and sharp screens.
 */
function smallCover(url: string, size: "xs" | "sm") {
  const m = url.match(/^\/covers\/([^/]+)\.jpg$/);
  if (!m) return {};
  return {
    srcSet: `/covers/sm/${m[1]}.webp 300w, ${url} 600w`,
    sizes: size === "xs" ? "80px" : "(min-width: 1024px) 200px, 45vw",
  };
}

/**
 * Covers show public-domain art with a title band when we have it, and are
 * drawn from the palette otherwise.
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
  /** xs: thumbnails (cart, lists, orders), the art alone under a thin band of the cover color. */
  size?: "xs" | "sm" | "lg";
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
    // Public-domain art with the title set on a band, like a classics series.
    return (
      <span
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : title}
        aria-hidden={decorative || undefined}
        className={cx(common, "flex flex-col bg-deep")}
      >
        {/* Local files in public/covers; a plain img keeps CSP simple. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          {...(size === "lg" ? {} : smallCover(imageUrl, size))}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
          loading="lazy"
        />
        {size === "xs" ? (
          <span className="relative mt-auto block h-[14%] border-t-2" style={{ backgroundColor: c.bg, borderColor: c.fg }} />
        ) : (
        <span
          className={cx(
            "relative mt-auto block border-t-4",
            size === "lg" ? "px-7 pb-7 pt-5" : "px-2.5 pb-2.5 pt-2",
          )}
          style={{ backgroundColor: c.bg, color: c.fg, borderColor: c.fg }}
        >
          <span
            className={cx(
              "block font-display font-semibold leading-[1.05]",
              size === "lg" ? "text-[2.1rem] tracking-[-0.01em]" : "line-clamp-2 text-[0.9375rem]",
            )}
          >
            {title}
          </span>
          {author && (
            <span
              className={cx(
                "block truncate uppercase",
                size === "lg" ? "mt-3 text-[0.75rem] tracking-[0.14em]" : "mt-1 text-[0.5rem] tracking-[0.1em]",
              )}
            >
              {author}
            </span>
          )}
        </span>
        )}
      </span>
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
