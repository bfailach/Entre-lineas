/* Flat drawings in the store's colors, next to the public-domain paintings. */

/** An open book with a reader's notes in the margins. */
export function NotedBook({ label, className }: { label: string; className?: string }) {
  return (
    <svg viewBox="0 0 440 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} className={className}>
      <path d="M0 0h440v300H0z" fill="#bcd0f0"></path>
      <ellipse cx="220" cy="262" rx="178" ry="14" fill="#8fa9d6"></ellipse>
      <path d="M40 76c60-22 130-18 180 14 50-32 120-36 180-14v176c-60-20-130-16-180 12-50-28-120-32-180-12z" fill="#1e3a8a"></path>
      <path d="M52 64c56-20 120-16 168 14v172c-48-28-112-32-168-12z" fill="#fffdf8"></path>
      <path d="M388 64c-56-20-120-16-168 14v172c48-28 112-32 168-12z" fill="#f4ecda"></path>
      <path d="M220 78v172" stroke="#1e3a8a" strokeWidth="2"></path>
      <g stroke="#0f1d48" strokeWidth="4" strokeLinecap="round" opacity="0.5" fill="none">
      <path d="M98 86c36-6 70-1 100 12M98 108c36-6 70-1 100 12M98 130c36-6 70-1 100 12M98 152c36-6 70-1 100 12M98 174c36-6 70-1 100 12M98 196c36-6 46-5 70 3M242 98c30-13 64-18 100-12M242 120c30-13 64-18 100-12M242 142c30-13 64-18 100-12M242 186c30-13 64-18 100-12M242 208c30-13 40-16 66-16"></path></g>
      <path d="M98 139c36-6 70-1 100 12" stroke="#b3261e" strokeWidth="4" fill="none" strokeLinecap="round"></path>
      <path d="M66 124c8-6 12 4 4 7s-4 10 4 7 10 4 2 8" stroke="#b3261e" strokeWidth="3.5" fill="none" strokeLinecap="round"></path>
      <path d="M240 158c34-14 70-19 106-13" stroke="#f6cf6b" strokeWidth="13" fill="none"></path>
      <path d="M358 96l8 9 9-16M360 168c6-5 10-5 14 0M360 180c6-5 10-5 14 0" stroke="#b3261e" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round"></path>
      <g transform="rotate(-38 330 232)">
      <path d="M262 222h130v20H262z" fill="#f6cf6b"></path>
      <path d="M262 235h130v7H262z" fill="#dcae3f"></path>
      <path d="M262 222l-28 10 28 10z" fill="#f3e3c3"></path>
      <path d="M243 229l-9 3 9 3z" fill="#0f1d48"></path>
      <path d="M392 222h14v20h-14z" fill="#b3261e"></path></g></svg>
  );
}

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
