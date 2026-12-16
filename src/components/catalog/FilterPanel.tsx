"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Filters fold away on phones so the books come first; from 768 px they are
 * always shown as a sidebar (CSS in globals.css, with this as the fallback for
 * browsers without ::details-content).
 */
export function FilterPanel({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      if (wide.matches && ref.current) ref.current.open = true;
    };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);
  return (
    <details ref={ref} className="filter-panel group border border-ink-blue bg-paper md:w-[280px] md:shrink-0">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-xs uppercase tracking-[0.14em] md:hidden">
        {summary}
      </summary>
      {children}
    </details>
  );
}
