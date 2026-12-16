/** Line icons for the phone tab bar, 22 px, drawn in the current text color. Decorative. */
const PATHS = {
  home: "M3 10.5 12 3l9 7.5M5.5 9v11h5v-6h3v6h5V9",
  browse: "M4 4.5h5.5a2.5 2.5 0 0 1 2.5 2.5v13a2 2 0 0 0-2-2H4zM20 4.5h-5.5A2.5 2.5 0 0 0 12 7v13a2 2 0 0 1 2-2h6z",
  saved: "M6.5 3.5h11v17L12 16l-5.5 4.5z",
  cart: "M3 4h2.5l2.2 11h10.6L20.5 7.5H6.4M9.5 19.5h.01M17 19.5h.01",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5",
} as const;

export type TabIconName = keyof typeof PATHS;

export function TabIcon({ name }: { name: TabIconName }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
