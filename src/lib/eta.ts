/**
 * Arrival estimates: seller handling days + carrier transit between cities,
 * counted in business days (Mon–Sat, no Colombian public holidays), with a
 * same-day cutoff. Phase 2 replaces the transit table with carrier quotes.
 */
export const DEFAULT_CUTOFF_HOUR = 14; // 2 pm Bogotá
const BOGOTA_OFFSET_HOURS = -5; // no daylight saving

const MAIN_CITIES = new Set(["bogota", "medellin", "cali", "barranquilla", "bucaramanga", "cartagena", "pereira", "manizales"]);

// Festivos (moved Mondays included). Extend yearly or load from a table.
const HOLIDAYS = new Set([
  "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18",
  "2026-06-08", "2026-06-15", "2026-06-29", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12",
  "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25",
  "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-10",
  "2027-05-31", "2027-06-07", "2027-07-05", "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18",
  "2027-11-01", "2027-11-15", "2027-12-08", "2027-12-25",
]);

export function normalizeCity(city: string): string {
  return city
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Carrier transit in business days. Mirrored in SQL by transitDaysSql(). */
export function transitDays(fromCity: string, toCity: string): number {
  const a = normalizeCity(fromCity);
  const b = normalizeCity(toCity);
  if (a === b) return 1;
  if (MAIN_CITIES.has(a) && MAIN_CITIES.has(b)) return 2;
  return 4;
}

/** Wall-clock parts in Bogotá for an instant. */
function bogotaParts(now: Date) {
  const local = new Date(now.getTime() + BOGOTA_OFFSET_HOURS * 3600_000);
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate(), h: local.getUTCHours(), min: local.getUTCMinutes() };
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isBusinessDay(d: Date): boolean {
  return d.getUTCDay() !== 0 && !HOLIDAYS.has(isoDate(d));
}

function addBusinessDays(start: Date, days: number): Date {
  const d = new Date(start);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isBusinessDay(d)) left--;
  }
  return d;
}

export type Eta = { from: string; to: string; cutoff: Date; minutesToCutoff: number };

export function estimateArrival(opts: {
  handlingDays: number;
  sellerCity: string;
  buyerCity: string;
  now?: Date;
  cutoffHour?: number;
}): Eta {
  const now = opts.now ?? new Date();
  const cutoffHour = opts.cutoffHour ?? DEFAULT_CUTOFF_HOUR;
  const p = bogotaParts(now);
  // "Ship day 0" is today if before cutoff on a business day, else the next business day.
  let day = new Date(Date.UTC(p.y, p.m, p.d));
  const beforeCutoff = p.h < cutoffHour;
  if (!isBusinessDay(day) || !beforeCutoff) day = addBusinessDays(day, 1);
  const shipBy = addBusinessDays(day, Math.max(0, opts.handlingDays - 1));
  const transit = transitDays(opts.sellerCity, opts.buyerCity);
  const from = addBusinessDays(shipBy, transit);
  const to = addBusinessDays(from, transit > 2 ? 2 : 1);

  const cutoffDay = new Date(Date.UTC(p.y, p.m, p.d));
  if (!beforeCutoff || !isBusinessDay(cutoffDay)) {
    const next = addBusinessDays(cutoffDay, 1);
    cutoffDay.setTime(next.getTime());
  }
  const cutoff = new Date(cutoffDay.getTime() + (cutoffHour - BOGOTA_OFFSET_HOURS) * 3600_000);
  return {
    from: isoDate(from),
    to: isoDate(to),
    cutoff,
    minutesToCutoff: Math.max(0, Math.round((cutoff.getTime() - now.getTime()) / 60000)),
  };
}
