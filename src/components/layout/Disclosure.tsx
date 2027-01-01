"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/**
 * A button in a bar that opens a small panel under it. A native <details>, so
 * it also works before the page's JavaScript loads; with it, Escape, a click
 * elsewhere, moving focus out or following a link closes the panel.
 */
export function Disclosure({ summary, children, className, summaryClassName, panelClassName }: { summary: ReactNode; children: ReactNode; className?: string; summaryClassName?: string; panelClassName?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const outside = (e: Event) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !el.open) return;
      el.open = false;
      el.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <details
      ref={ref}
      className={cx("group relative", className)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) e.currentTarget.open = false;
      }}
    >
      <summary className={cx("cursor-pointer list-none [&::-webkit-details-marker]:hidden", summaryClassName)}>{summary}</summary>
      <div className={cx("absolute top-full z-40 mt-2 border border-ink-blue bg-paper text-ink-blue shadow-[0_18px_40px_rgb(15_29_72/0.28)]", panelClassName)}>{children}</div>
    </details>
  );
}
