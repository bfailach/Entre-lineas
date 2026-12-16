/** The Spanish form of a catalog text on /es when there is one, the original otherwise. */
export function inLocale(locale: string, original: string, es: string | null | undefined): string;
export function inLocale(locale: string, original: string | null, es: string | null | undefined): string | null;
export function inLocale(locale: string, original: string | null, es: string | null | undefined) {
  return locale === "es" && es ? es : original;
}

export type InReadersLanguage = {
  /** What to show: the translation when the reader's locale differs from the original's, else the original. */
  text: string;
  /** The original text, set only when text is a translation of it. */
  original: string | null;
  /** The original's language, set only when text is a translation. */
  from: "en" | "es" | null;
};

/**
 * A reader-written text (review, margin note, condition notes) in the visitor's language when a
 * translation exists. Texts with no known language, or no translation, are shown as written.
 */
export function inReadersLanguage(locale: string, language: string | null | undefined, original: string, translated: string | null | undefined): InReadersLanguage {
  if (translated && (language === "en" || language === "es") && language !== locale) {
    return { text: translated, original, from: language };
  }
  return { text: original, original: null, from: null };
}
