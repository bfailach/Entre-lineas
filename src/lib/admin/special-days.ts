/** A day on the promotions calendar: every year on month/day, or once on a date. */
export type SpecialDayLike = { month: number | null; day: number | null; onDate: string | null };

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The next date (YYYY-MM-DD, Bogotá calendar) the day falls on, today included; null once a one-off date has passed. */
export function nextOccurrence(d: SpecialDayLike, today: Date): string | null {
  const t = new Date(today.getTime() - 5 * 3_600_000).toISOString().slice(0, 10); // Bogotá is UTC−5
  if (d.onDate) return d.onDate >= t ? d.onDate : null;
  if (!d.month || !d.day) return null;
  const y = Number(t.slice(0, 4));
  const thisYear = iso(y, d.month, d.day);
  return thisYear >= t ? thisYear : iso(y + 1, d.month, d.day);
}

/** Suggested sale window around a special day: from a few days before through the day itself. */
export function suggestedWindow(date: string, leadDays = 3): { start: string; end: string } {
  const start = new Date(Date.parse(`${date}T12:00:00Z`) - leadDays * 86_400_000).toISOString().slice(0, 10);
  return { start, end: date };
}

/** How long before a special day the home page starts showing its books. */
export const OCCASION_LEAD_DAYS = 35;

/** First day (YYYY-MM-DD) the home page shows an occasion's books; the last is the day itself. */
export function occasionStart(date: string): string {
  return suggestedWindow(date, OCCASION_LEAD_DAYS).start;
}

/** The occasion the home page shows today: the nearest day that is close enough, or none. */
export function currentOccasion<T extends SpecialDayLike>(days: T[], today: Date): (T & { date: string }) | null {
  const bogotaToday = new Date(today.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
  const near = days
    .map((d) => ({ ...d, date: nextOccurrence(d, today) }))
    .filter((d): d is T & { date: string } => d.date !== null && occasionStart(d.date) <= bogotaToday)
    .sort((a, b) => a.date.localeCompare(b.date));
  return near[0] ?? null;
}
