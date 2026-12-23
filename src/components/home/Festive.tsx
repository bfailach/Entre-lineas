/* Drawn decorations for the Christmas panel. All decorative: hidden from screen readers and clicks. */

const BULBS = ["#e5483d", "#f6cf6b", "#9cc3f5", "#fbf8f1"];
const SPAN = 120; // one swag of wire
const SWAGS = 12;

/** A string of lights along the top edge. */
export function StringLights() {
  const swags = Array.from({ length: SWAGS }, (_, i) => i * SPAN);
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 -z-10" width={SPAN * SWAGS} height="52" viewBox={`0 0 ${SPAN * SWAGS} 52`} fill="none">
      <path d={`M0 4 ${swags.map((x) => `Q${x + SPAN / 2} 38 ${x + SPAN} 4`).join(" ")}`} stroke="#0a2419" strokeWidth="2" />
      {swags.flatMap((x, s) =>
        [0.18, 0.5, 0.82].map((u, i) => {
          const n = s * 3 + i;
          const cx = x + SPAN * u;
          const cy = 4 + 34 * 2 * u * (1 - u);
          const color = BULBS[n % BULBS.length]!;
          return (
            <g key={n} className="festive-bulb" style={{ animationDelay: `${(n % 4) * 0.3}s` }}>
              <circle cx={cx} cy={cy + 10} r="13" fill={color} opacity="0.18" />
              <rect x={cx - 2.5} y={cy - 1} width="5" height="5" fill="#0a2419" />
              <path d={`M${cx} ${cy + 19}c-4-3-6-6-6-9a6 6 0 0 1 12 0c0 3-2 6-6 9z`} fill={color} />
            </g>
          );
        }),
      )}
    </svg>
  );
}

/** Snow along the bottom edge. */
export function SnowDrift() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-12 w-full" viewBox="0 0 1000 60" preserveAspectRatio="none">
      <path d="M0 34C120 4 230 12 360 32s230 22 350 2 200-22 290 4v22H0z" fill="#cfe0dc" opacity="0.55" />
      <path d="M0 48C150 20 280 28 420 42s260 10 360-4 160-10 220 4v18H0z" fill="var(--color-paper)" />
    </svg>
  );
}

export function Holly() {
  return (
    <svg aria-hidden="true" width="30" height="20" viewBox="0 0 30 20">
      <path d="M14 11C10 12 8 9 5 10 4 8 2 8 1 6c3 0 3-2 6-2 2-1 5 1 7 7z" fill="#6fbf8b" />
      <path d="M16 11c4 1 6-2 9-1 1-2 3-2 4-4-3 0-3-2-6-2-2-1-5 1-7 7z" fill="#8fd3a6" />
      <circle cx="13" cy="13" r="3" fill="#e5483d" />
      <circle cx="18" cy="13.5" r="3" fill="#e5483d" />
      <circle cx="15.5" cy="16.5" r="3" fill="#f0695f" />
    </svg>
  );
}

/** A red gift bow for the top of a cover. */
export function Bow({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 48 32">
      <path d="M22 14 12 31l5-1 3 2 6-16z" fill="#8f1d17" />
      <path d="m26 14 10 17-5-1-3 2-6-16z" fill="#a3221b" />
      <path d="M24 13C16 1 5-1 3 5s3 14 21 9z" fill="#d6382d" />
      <path d="M24 13C32 1 43-1 45 5s-3 14-21 9z" fill="#c42f25" />
      <rect x="19" y="8" width="10" height="10" rx="3" fill="#e5483d" />
    </svg>
  );
}
