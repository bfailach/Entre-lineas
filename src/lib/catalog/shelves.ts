/**
 * Picks a shelf from ranked candidates, leaving out works already on the page.
 * `sizes` are the lengths that fill a row, longest first: the shelf takes the
 * longest one that new books alone can fill. If they can't fill even the
 * shortest, repeats top it up to that length. Keeps the candidates' order.
 */
export function fillShelf<T extends { workId?: string }>(candidates: T[], shown: ReadonlySet<string | undefined>, sizes: number[]): T[] {
  const seen = new Set<string | undefined>();
  const works = candidates.filter((b) => {
    if (b.workId && seen.has(b.workId)) return false;
    seen.add(b.workId);
    return true;
  });
  const fresh = works.filter((b) => !b.workId || !shown.has(b.workId));
  const size = sizes.find((n) => fresh.length >= n) ?? sizes[sizes.length - 1]!;
  const chosen = new Set(fresh.slice(0, size));
  for (const b of works) if (chosen.size < size) chosen.add(b);
  return works.filter((b) => chosen.has(b));
}
