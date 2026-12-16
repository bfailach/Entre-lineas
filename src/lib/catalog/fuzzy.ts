import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * How close a typed word must be to a word in the catalog for `<%` to match.
 * pg_trgm's default (0.6) misses one-letter slips in short words such as
 * "shakespere"; 0.5 catches them without matching unrelated titles.
 */
export const WORD_SIMILARITY = 0.5;

/** Runs queries with the typo-tolerant threshold, scoped to one transaction. */
export function fuzzy<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY)}, true)`);
    return run(tx);
  });
}

/**
 * Lower-case, accent-free text in SQL, matching foldText. Plain translate()
 * rather than the unaccent extension, which not every database has.
 */
export const foldSql = (col: SQL) => sql`lower(translate(${col}, 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ', 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC'))`;
