import "server-only";
import { sql } from "drizzle-orm";
import { foldText } from "@/lib/text";
import { foldSql, fuzzy } from "./fuzzy";
import { searchTokens, toPrefixTsQuery } from "./search";

export type Suggestions = {
  books: { slug: string; title: string; titleEs: string | null; authors: string | null; authorsEs: string | null }[];
  authors: { slug: string; name: string; nameEs: string | null }[];
  publishers: { slug: string; name: string }[];
};

export const EMPTY_SUGGESTIONS: Suggestions = { books: [], authors: [], publishers: [] };

/** As-you-type matches for the header search: prefixes and near spellings. */
export async function suggest(q: string): Promise<Suggestions> {
  const folded = foldText(q).slice(0, 80);
  const tsq = toPrefixTsQuery(folded);
  if (!tsq || folded.length < 2) return EMPTY_SUGGESTIONS;
  const like = `%${folded.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  return fuzzy(async (tx) => {
    const [books, authors, publishers] = await Promise.all([
      tx.execute<{ slug: string; title: string; titleEs: string | null; authors: string | null; authorsEs: string | null }>(sql`
        SELECT e.slug, e.title, e.title_es AS "titleEs",
          (SELECT string_agg(a.name, ', ' ORDER BY wa.position) FROM work_authors wa JOIN authors a ON a.id = wa.author_id
            WHERE wa.work_id = e.work_id AND wa.role = 'author') AS authors,
          (SELECT string_agg(COALESCE(a.name_es, a.name), ', ' ORDER BY wa.position) FROM work_authors wa JOIN authors a ON a.id = wa.author_id
            WHERE wa.work_id = e.work_id AND wa.role = 'author') AS "authorsEs"
        FROM editions e
        WHERE e.search_vector @@ to_tsquery('simple', ${tsq}) OR ${folded} <% e.search_text
        ORDER BY
          EXISTS (SELECT 1 FROM listings l WHERE l.edition_id = e.id AND l.status = 'active' AND l.stock > 0) DESC,
          ts_rank(e.search_vector, to_tsquery('simple', ${tsq})) + word_similarity(${folded}, e.search_text) DESC,
          e.rating_count DESC
        LIMIT 5`),
      tx.execute<{ slug: string; name: string; nameEs: string | null }>(sql`
        SELECT slug, name, name_es AS "nameEs" FROM authors
        WHERE ${foldSql(sql`name`)} LIKE ${like} OR word_similarity(${folded}, ${foldSql(sql`name`)}) >= 0.5
          OR ${foldSql(sql`COALESCE(name_es, '')`)} LIKE ${like}
        ORDER BY greatest(word_similarity(${folded}, ${foldSql(sql`name`)}), word_similarity(${folded}, ${foldSql(sql`COALESCE(name_es, '')`)})) DESC, name
        LIMIT 3`),
      tx.execute<{ slug: string; name: string }>(sql`
        SELECT slug, name FROM publishers
        WHERE ${foldSql(sql`name`)} LIKE ${like} OR word_similarity(${folded}, ${foldSql(sql`name`)}) >= 0.5
        ORDER BY word_similarity(${folded}, ${foldSql(sql`name`)}) DESC, name
        LIMIT 2`),
    ]);
    return { books: [...books], authors: [...authors], publishers: [...publishers] };
  });
}

/**
 * A corrected query when some typed words are not in the catalog but close to
 * words that are ("wutherng heights" -> "wuthering heights"), else null. Words
 * are corrected from the book the whole query matches best, so the other words
 * decide between near spellings (ciego, not Diego), then from all catalog words.
 */
export async function didYouMean(q: string): Promise<string | null> {
  const tokens = searchTokens(q);
  const check = tokens.filter((t) => t.length >= 3 && !/^\d+$/.test(t));
  if (check.length === 0) return null;
  const folded = tokens.join(" ");
  const rows = await fuzzy((tx) =>
    tx.execute<{ token: string; word: string | null }>(sql`
      WITH best AS (
        SELECT search_text FROM editions WHERE ${folded} <% search_text
        ORDER BY word_similarity(${folded}, search_text) DESC LIMIT 1
      )
      SELECT t.token, COALESCE(
        (SELECT w FROM best, unnest(string_to_array(best.search_text, ' ')) AS w
          WHERE similarity(w, t.token) >= 0.3 ORDER BY similarity(w, t.token) DESC LIMIT 1),
        (SELECT x.word FROM search_lexicon x WHERE x.word % t.token AND similarity(x.word, t.token) >= 0.4
          ORDER BY similarity(x.word, t.token) DESC, x.n DESC LIMIT 1)) AS word
      FROM unnest(ARRAY[${sql.join(check.map((t) => sql`${t}`), sql`, `)}]::text[]) AS t(token)
      WHERE NOT EXISTS (SELECT 1 FROM search_lexicon x WHERE x.word = t.token OR x.word LIKE t.token || '%')`),
  );
  const fix = new Map(rows.filter((r) => r.word && r.word !== r.token).map((r) => [r.token, r.word!]));
  if (fix.size === 0) return null;
  return tokens.map((t) => fix.get(t) ?? t).join(" ");
}
