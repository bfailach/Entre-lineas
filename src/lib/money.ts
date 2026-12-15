/** Money is stored as integer minor units (ISO 4217). COP is shown without decimals. */
const DISPLAY_FRACTION: Record<string, number> = { COP: 0, CLP: 0, USD: 2, MXN: 2 };
const MINOR_PER_UNIT: Record<string, number> = { COP: 100, CLP: 1, USD: 100, MXN: 100 };

export function minorPerUnit(currency: string): number {
  return MINOR_PER_UNIT[currency] ?? 100;
}

export function toMinor(units: number, currency = "COP"): number {
  return Math.round(units * minorPerUnit(currency));
}

export function fromMinor(minor: number, currency = "COP"): number {
  return minor / minorPerUnit(currency);
}

export function formatMoney(minor: number, currency: string, locale: string): string {
  const digits = DISPLAY_FRACTION[currency] ?? 2;
  return new Intl.NumberFormat(locale === "es" ? "es-CO" : "en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(fromMinor(minor, currency));
}
