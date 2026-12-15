import { foldText } from "@/lib/text";

/** Folded words of a query, at most eight: "Brontë, Heights!" -> ["bronte", "heights"]. */
export function searchTokens(q: string): string[] {
  return foldText(q)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
}

/** Prefix query over the folded search text: "bront height" -> bront:* & height:* */
export function toPrefixTsQuery(q: string): string | null {
  const tokens = searchTokens(q);
  return tokens.length ? tokens.map((t) => `${t}:*`).join(" & ") : null;
}
