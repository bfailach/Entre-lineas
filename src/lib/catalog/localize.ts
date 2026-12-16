/** The Spanish form of a catalog text on /es when there is one, the original otherwise. */
export function inLocale(locale: string, original: string, es: string | null | undefined): string;
export function inLocale(locale: string, original: string | null, es: string | null | undefined): string | null;
export function inLocale(locale: string, original: string | null, es: string | null | undefined) {
  return locale === "es" && es ? es : original;
}
