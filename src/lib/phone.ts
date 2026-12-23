/**
 * Colombian mobile numbers, the only ones the store texts: 10 digits starting
 * with 3, with or without +57. Returns +573XXXXXXXXX, or null.
 */
export function normalizeMobile(input: string): string | null {
  const m = /^(?:(?:\+|00)?57)?(3\d{9})$/.exec(input.replace(/[\s().-]/g, ""));
  return m ? `+57${m[1]}` : null;
}

/** "+573001234567" as "••• 4567", enough to recognize your own number. */
export const maskPhone = (e164: string) => `••• ${e164.slice(-4)}`;
