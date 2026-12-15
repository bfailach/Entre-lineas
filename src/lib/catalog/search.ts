import { foldText } from "@/lib/text";

/** Folded words of a query, at most eight: "Marulanda, Casa!" -> ["marulanda", "casa"]. */
export function searchTokens(q: string): string[] {
  return foldText(q)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
}

/** Prefix query over the folded search text: "marul casa" -> marul:* & casa:* */
export function toPrefixTsQuery(q: string): string | null {
  const tokens = searchTokens(q);
  return tokens.length ? tokens.map((t) => `${t}:*`).join(" & ") : null;
}
