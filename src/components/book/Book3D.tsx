import type { ComponentProps, CSSProperties } from "react";
import { Cover } from "./Cover";

/** Page-block thickness follows page count. */
function thickness(pages: number | null) {
  const p = pages ?? 250;
  return p > 600 ? 24 : p > 350 ? 19 : p > 180 ? 15 : 11;
}

/**
 * A book standing at an angle, seen from above and to the right: the front
 * cover faces out and the page edges show on the right and on top.
 * Decorative: the title is always in text next to it.
 */
export function Book3D({ pages, ...cover }: ComponentProps<typeof Cover> & { pages: number | null }) {
  return (
    <div className="book3d" style={{ "--book-depth": `${thickness(pages)}px` } as CSSProperties} aria-hidden="true">
      <div className="book3d-body">
        <div className="book3d-front">
          <Cover {...cover} className="h-full shadow-none" />
        </div>
        <div className="book3d-pages" />
        <div className="book3d-top" />
        <div className="book3d-back" />
      </div>
    </div>
  );
}
