"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const UNITS = [
  ["d", 86_400_000],
  ["h", 3_600_000],
  ["m", 60_000],
  ["s", 1_000],
] as const;

/** Splits milliseconds into zero-padded days, hours, minutes and seconds. */
export function countdownParts(ms: number): string[] {
  let left = Math.max(0, Math.floor(ms / 1000) * 1000);
  return UNITS.map(([, size]) => {
    const n = Math.floor(left / size);
    left -= n * size;
    return String(n).padStart(2, "0");
  });
}

/**
 * "Ends in 08d 14h 05m 32s", ticking every second. Rendered on the client so
 * pages stay cacheable: the server and the first client render both draw a
 * hidden "00d 00h 00m 00s" of the same width, so nothing moves when the real
 * time appears, and tabular figures keep the width steady as it ticks.
 * The static demo has no React; its script ticks the same markup through
 * data-ends-at and data-part.
 */
export function Countdown({ endsAt }: { endsAt: string }) {
  const t = useTranslations("Header");
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const end = new Date(endsAt).getTime();
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ms = end - Date.now();
      setLeft(Math.max(0, ms));
      // Wake just after the next whole second, so the seconds never skip.
      if (ms > 0) id = setTimeout(tick, (ms % 1000) + 20);
    };
    tick();
    return () => clearTimeout(id);
  }, [endsAt]);
  const parts = countdownParts(left ?? 0);
  return (
    <span
      role="timer"
      data-ends-at={endsAt}
      className={`whitespace-nowrap border border-paper px-2 py-0.5 tabular-nums ${left === null ? "invisible" : ""}`}
    >
      {t("endsIn")}
      {UNITS.map(([unit], i) => (
        <span key={unit}>
          {" "}
          <span data-part={unit}>{parts[i]}</span>
          {unit}
        </span>
      ))}
    </span>
  );
}
