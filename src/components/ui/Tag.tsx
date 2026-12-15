import type { ReactNode } from "react";
import { cx } from "./cx";

export type TagTone = "new" | "used" | "sale" | "draft" | "signed" | "found";

const tones: Record<TagTone, string> = {
  new: "bg-ink-blue text-paper",
  used: "border border-ink-blue text-ink-blue",
  sale: "bg-stamp text-paper",
  draft: "bg-sky text-deep",
  signed: "bg-deep text-paper",
  found: "bg-stamp text-paper",
};

/** Status always carries a word, never color alone. */
export function Tag({ tone, children, className }: { tone: TagTone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-block px-2 py-1 text-[0.6875rem] uppercase leading-none tracking-[0.1em]", tones[tone], className)}>
      {children}
    </span>
  );
}
