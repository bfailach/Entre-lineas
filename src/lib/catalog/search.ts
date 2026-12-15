import { foldText } from "@/lib/text";

/** Prefix query over the folded search text: "marul casa" -> marul:* & casa:* */
export function toPrefixTsQuery(q: string): string | null {
  const tokens = foldText(q)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  return tokens.length ? tokens.map((t) => `${t}:*`).join(" & ") : null;
}
