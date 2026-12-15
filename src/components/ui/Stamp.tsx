import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Red = a transaction moment (PAID, GIFTED). Blue = earned on the reader card.
 * Dashed = not yet earned. Rotation stays within ±12° and never covers text.
 */
export function Stamp({
  children,
  tone = "blue",
  dashed,
  rotate = 0,
  size = 92,
  className,
}: {
  children: ReactNode;
  tone?: "blue" | "red";
  dashed?: boolean;
  rotate?: number;
  size?: number;
  className?: string;
}) {
  const r = Math.max(-12, Math.min(12, rotate));
  return (
    <div
      className={cx(
        "flex items-center justify-center rounded-full border-2 text-center text-[0.6875rem] font-semibold uppercase leading-tight tracking-[0.08em]",
        tone === "red" ? "text-stamp" : "text-ink-blue",
        dashed && "border-dashed",
        className,
      )}
      style={{ width: size, height: size, transform: `rotate(${r}deg)` }}
    >
      {children}
    </div>
  );
}
