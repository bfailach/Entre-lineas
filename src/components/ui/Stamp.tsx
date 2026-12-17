import { useId, type ReactNode } from "react";
import { cx } from "./cx";

export type StampShape = "round" | "seal" | "postage" | "oval";

/** A shape and a mark for each stamp code, so a card full of them looks collected, not printed. */
const MARKS: Record<string, { shape: StampShape; mark: string }> = {
  "WELCOME-26": { shape: "round", mark: "✦" },
  "SECOND-LIFE": { shape: "seal", mark: "↻" },
  "BETWEEN-LINES": { shape: "postage", mark: "¶" },
  "MARGIN-WRITER": { shape: "oval", mark: "❦" },
  CRITIC: { shape: "seal", mark: "★" },
  POET: { shape: "postage", mark: "❧" },
};
const SHAPES: StampShape[] = ["round", "seal", "postage", "oval"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Shape and mark for a stamp code: events get a seal, the rest one of the shapes by code. */
export function stampLook(code: string, kind?: string): { shape: StampShape; mark: string } {
  if (MARKS[code]) return MARKS[code];
  if (kind === "event") return { shape: "seal", mark: "✦" };
  return { shape: SHAPES[hash(code) % SHAPES.length]!, mark: "✦" };
}

/** Scalloped edge for the seal shape, as an SVG path around (50, 50). */
function scallops(r: number, bumps: number, depth: number) {
  const pts: string[] = [];
  const steps = bumps * 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const rr = r - depth * (1 - Math.cos(((i % 8) / 8) * Math.PI * 2)) * 0.5;
    pts.push(`${(50 + rr * Math.cos(a)).toFixed(2)},${(50 + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}
const SEAL = scallops(48, 18, 3.4);

/**
 * A rubber stamp, inked on the page: a shape (round, scalloped seal, postage
 * stamp or oval) with a ring of small capitals, a mark and the label in the
 * middle, and worn ink. Red = a transaction moment (PAID, GIFTED). Blue =
 * earned on the reader card. Dashed and faded = not yet earned.
 * Rotation stays within ±12° and never covers text. Decorative frame; the
 * label is real text.
 */
export function Stamp({
  children,
  tone = "blue",
  dashed,
  rotate = 0,
  size = 92,
  shape = "round",
  ring = "ENTRE LÍNEAS ✦ BOGOTÁ ✦",
  mark,
  className,
}: {
  children: ReactNode;
  tone?: "blue" | "red";
  dashed?: boolean;
  rotate?: number;
  size?: number;
  shape?: StampShape;
  /** Small capitals around the edge (round and seal shapes). */
  ring?: string;
  /** A glyph above the label, like ¶ or ★. */
  mark?: string;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const r = Math.max(-12, Math.min(12, rotate));
  const wide = shape === "postage" || shape === "oval";
  const w = wide && shape === "oval" ? size * 1.3 : size;
  const h = shape === "postage" ? size * 1.15 : size;
  const dash = dashed ? "4 3" : undefined;
  const circular = shape === "round" || shape === "seal";
  // The ring text runs once round the circle: repeated to about the right
  // length, then spaced to close exactly (textLength).
  const ringR = shape === "seal" ? 36.5 : 41;
  const circumference = 2 * Math.PI * ringR;
  const ringText = ring ? Array.from({ length: Math.max(1, Math.round(circumference / 6.3 / ring.length)) }, () => ring).join(" ") : "";
  const label = typeof children === "string" ? children : "";
  const labelScale = label.length > 22 ? 0.08 : label.length > 11 ? 0.098 : 0.115;

  return (
    <div
      className={cx(
        "stamp inline-flex shrink-0 select-none items-center justify-center text-center",
        tone === "red" ? "text-stamp" : "text-ink-blue",
        dashed ? "opacity-60" : "stamp-inked",
        !className?.includes("absolute") && "relative",
        className,
      )}
      style={{ width: w, height: h, transform: `rotate(${r}deg)` }}
    >
      <svg aria-hidden="true" viewBox={shape === "postage" ? "0 0 100 115" : shape === "oval" ? "0 0 130 100" : "0 0 100 100"} className="absolute inset-0 h-full w-full overflow-visible" fill="none" stroke="currentColor">
        {shape === "round" && (
          <>
            <circle cx="50" cy="50" r="47" strokeWidth="2.6" strokeDasharray={dash} />
            <circle cx="50" cy="50" r="35" strokeWidth="1" strokeDasharray={dash} />
          </>
        )}
        {shape === "seal" && (
          <>
            <path d={SEAL} strokeWidth="2" strokeDasharray={dash} />
            <circle cx="50" cy="50" r="29.5" strokeWidth="1.2" strokeDasharray={dash ?? "1 2.2"} />
          </>
        )}
        {shape === "postage" && (
          <>
            {/* Perforated edge: a dotted outline, then the frame. */}
            <rect x="2" y="2" width="96" height="111" strokeWidth="3.2" strokeDasharray="0.1 5.4" strokeLinecap="round" />
            <rect x="9" y="9" width="82" height="97" strokeWidth="1.8" strokeDasharray={dash} />
            <path d="M9 92h82" strokeWidth="0.9" />
          </>
        )}
        {shape === "oval" && (
          <>
            <ellipse cx="65" cy="50" rx="62" ry="46" strokeWidth="2.6" strokeDasharray={dash} />
            <ellipse cx="65" cy="50" rx="54" ry="38" strokeWidth="0.9" strokeDasharray={dash} />
            <path d="M8 50h10M112 50h10" strokeWidth="1.4" />
          </>
        )}
        {circular && ringText && (
          <>
            <defs>
              <path id={`${id}-ring`} d={`M50,50 m-${ringR},0 a${ringR},${ringR} 0 1,1 ${ringR * 2},0 a${ringR},${ringR} 0 1,1 -${ringR * 2},0`} />
            </defs>
            <text fill="currentColor" stroke="none" fontSize="7.2" fontWeight="600" letterSpacing="1.6" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
              <textPath href={`#${id}-ring`} startOffset="0" textLength={circumference - 4} lengthAdjust="spacing">{ringText}</textPath>
            </text>
          </>
        )}
        {shape === "postage" && ring && (
          <text x="50" y="101" textAnchor="middle" fill="currentColor" stroke="none" fontSize="5.6" fontWeight="600" letterSpacing="0.6" style={{ fontFamily: "var(--font-inter), sans-serif" }}>
            {ring.split("✦")[0]!.trim()}
          </text>
        )}
      </svg>
      <div
        className={cx(
          "relative flex flex-col items-center justify-center font-semibold uppercase leading-[1.1] tracking-[0.04em]",
          shape === "postage" ? "mb-[14%]" : "",
        )}
        style={{ maxWidth: circular ? size * (shape === "seal" ? 0.56 : 0.62) : w * 0.7, fontSize: Math.max(8, Math.round(size * labelScale)) }}
      >
        {mark && (
          <span aria-hidden="true" className="mb-1 text-[1.5em] normal-case leading-none">
            {mark}
          </span>
        )}
        <span className="[overflow-wrap:break-word] [hyphens:auto]">{children}</span>
      </div>
    </div>
  );
}
