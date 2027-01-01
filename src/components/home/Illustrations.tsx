/* Flat drawings in the store's colors, next to the public-domain paintings. */

/** A letter in a red envelope, for Love and Friendship Day. */
export function LoveLetter({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 340 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className={className}>
      <path d="M0 0h340v300H0z" fill="#f2c9c2"></path>
      <g transform="rotate(-6 170 160)">
      <path d="M70 118h200v130H70z" fill="#8e1d16"></path>
      <path d="M88 52h164v150H88z" fill="#fffdf8"></path>
      <path d="M104 78h120M104 96h132M104 114h104M104 132h126" stroke="#1e3a8a" strokeWidth="3" strokeLinecap="round" opacity="0.55"></path>
      <path d="M70 118l100 78 100-78v130H70z" fill="#b3261e"></path>
      <path d="M70 248l78-69M270 248l-78-69" stroke="#8e1d16" strokeWidth="3"></path>
      <circle cx="170" cy="196" r="20" fill="#f6cf6b"></circle>
      <path d="M170 207c-9-6-12-10-12-14a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 4-3 8-12 14z" fill="#b3261e"></path></g></svg>
  );
}

/** Bats over the ruins, for Halloween. */
export function Bats() {
  return [
    [18, 16, 64],
    [52, 8, 44],
    [64, 26, 80],
  ].map(([x, y, w]) => (
    <svg key={x} aria-hidden="true" width={w} height={w! / 2} viewBox="0 0 60 30" className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
      <path d="M30 10l3-5 2 4c6-5 14-7 23-6-5 4-6 8-6 12-5-2-9-1-11 2-4-3-8-1-11 6-3-7-7-9-11-6-2-3-6-4-11-2 0-4-1-8-6-12 9-1 17 1 23 6l2-4z" fill="#0f1d48" />
    </svg>
  ));
}
