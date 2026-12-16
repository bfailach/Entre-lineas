import credits from "../../../public/covers/credits.json";

/** One public-domain picture used as a book's cover art, with where it came from. */
export type CoverCredit = {
  title: string; // the artwork's title
  artist: string;
  year: string;
  license: string; // e.g. "Public domain"
  source: string; // page the file was taken from
};

const all = credits as Record<string, CoverCredit>;

/** The cover art for an edition slug, if public/covers has one. */
export function coverFor(slug: string): string | null {
  return slug in all ? `/covers/${slug}.jpg` : null;
}

export function coverCredit(slug: string): CoverCredit | null {
  return all[slug] ?? null;
}

export function coverCredits(): [slug: string, credit: CoverCredit][] {
  return Object.entries(all);
}
