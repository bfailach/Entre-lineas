"use client";
import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/**
 * Front and back cover, flippable by button, keyboard (the buttons) or drag.
 * The hidden face is inert so assistive tech reads only the visible side;
 * the back cover is real text, not an image.
 */
export function FlipCover({ title, front, back }: { title: string; front: ReactNode; back: ReactNode }) {
  const t = useTranslations("Book");
  const [side, setSide] = useState<"front" | "back">("front");
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ x: number; base: number } | null>(null);
  const base = side === "back" ? 180 : 0;
  const angle = drag ?? base;

  const btn = (on: boolean) =>
    cx(
      "min-h-11 border border-ink-blue px-3 text-xs uppercase tracking-[0.1em] sm:px-4 sm:tracking-[0.12em]",
      on ? "bg-ink-blue text-paper" : "bg-paper text-ink-blue",
    );

  return (
    <div>
      <div
        className={cx("flip-stage mx-auto aspect-[2/3] w-full max-w-[340px] touch-pan-y select-none", drag === null ? "cursor-grab" : "cursor-grabbing")}
        // Images and text would otherwise start the browser's own drag and cancel ours.
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          start.current = { x: e.clientX, base };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const dx = e.clientX - start.current.x;
          if (Math.abs(dx) > 4) setDrag(start.current.base + dx * 0.6);
        }}
        onPointerUp={() => {
          if (start.current && drag !== null) {
            const norm = ((Math.round(drag / 180) % 2) + 2) % 2;
            setSide(norm === 1 ? "back" : "front");
          }
          start.current = null;
          setDrag(null);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
        }}
      >
        <div
          className={cx("flip-card relative h-full w-full shadow-[0_18px_40px_rgb(43_39_36/0.25)]", drag !== null && "!transition-none")}
          style={{ transform: `rotateY(${angle}deg)` }}
        >
          <div className="flip-face absolute inset-0" aria-hidden={side !== "front"} inert={side !== "front"} aria-label={t("frontCoverOf", { title })} role="img">
            {front}
          </div>
          <div
            className="flip-face absolute inset-0 [transform:rotateY(180deg)]"
            aria-hidden={side !== "back"}
            inert={side !== "back"}
            aria-label={t("backCoverOf", { title })}
            role="region"
          >
            {back}
          </div>
        </div>
      </div>
      <div role="group" aria-label={t("coverSide")} className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" aria-pressed={side === "front"} onClick={() => setSide("front")} className={btn(side === "front")}>
          {t("front")}
        </button>
        <button type="button" onClick={() => setSide((s) => (s === "front" ? "back" : "front"))} className={btn(false)}>
          {t("flip")}
        </button>
        <button type="button" aria-pressed={side === "back"} onClick={() => setSide("back")} className={btn(side === "back")}>
          {t("back")}
        </button>
      </div>
      <p className="mt-2.5 text-center text-[0.6875rem] text-ink">{t("flipHint")}</p>
    </div>
  );
}
