-- Words that appear in titles, authors and publishers, for "Did you mean" suggestions.
-- Refreshed by the cron route and after seeding.
CREATE MATERIALIZED VIEW "search_lexicon" AS
SELECT word, ndoc::int AS n
FROM ts_stat('SELECT search_vector FROM editions')
WHERE length(word) >= 3 AND word !~ '^[0-9]+$';--> statement-breakpoint
CREATE UNIQUE INDEX "search_lexicon_word_uq" ON "search_lexicon" ("word");--> statement-breakpoint
CREATE INDEX "search_lexicon_trgm" ON "search_lexicon" USING gin ("word" gin_trgm_ops);
