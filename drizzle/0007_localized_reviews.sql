ALTER TABLE "listings" ADD COLUMN "condition_notes_language" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "condition_notes_translated" text;--> statement-breakpoint
ALTER TABLE "margin_notes" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "margin_notes" ADD COLUMN "body_translated" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "title_translated" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "body_translated" text;--> statement-breakpoint
-- Translations of the sample reviews, margin notes and condition notes (src/lib/catalog/sample-translations.ts). Only rows the seed created are touched.
UPDATE "reviews" SET "language" = 'en', "title_translated" = 'Las notas lo hicieron mejor', "body_translated" = 'Mi ejemplar llegó con notas de dos lectores. Leer sus reacciones junto a las mías fue como un club de lectura a través de los años.' WHERE "title" = 'The notes made it better' AND "body" = 'My copy came with two readers'' notes. Reading their reactions next to mine felt like a book club across years.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "reviews" SET "language" = 'en', "title_translated" = 'Empieza lento, termina enorme', "body_translated" = 'El Libro I pide paciencia. Cuando llegué a la alegoría de la caverna ya no pude soltarlo.' WHERE "title" = 'Slow start, huge ending' AND "body" = 'Book I takes patience. By the allegory of the cave I could not put it down.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "reviews" SET "language" = 'es', "title_translated" = 'My favorite of the year', "body_translated" = 'I read it in school and now I understand it. The cave is still there.' WHERE "title" = 'Mi favorito del año' AND "body" = 'Lo leí en el colegio y ahora lo entiendo. La caverna sigue ahí.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Esta es la línea que me hizo llamar a mi hermana.' WHERE "body" = 'This is the line that made me call my sister.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Igual. Cinco años después.' WHERE "body" = 'Same. Five years later.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Subrayado dos veces. Sigue siendo cierto.' WHERE "body" = 'Underlined twice. Still true.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Aquí no estoy de acuerdo con el Lector 1.' WHERE "body" = 'I disagree with Reader 1 here.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Leí esto en un bus a Tunja.' WHERE "body" = 'Read this on a bus to Tunja.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Yo también, pero a Neiva.' WHERE "body" = 'So did I, but to Neiva.' AND "language" IS NULL;--> statement-breakpoint
UPDATE "margin_notes" SET "language" = 'en', "body_translated" = 'Nota ' || substr("body", 6) WHERE "body" ~ '^Note [0-9]+$' AND "language" IS NULL;--> statement-breakpoint
UPDATE "listings" SET "condition_notes_language" = 'en', "condition_notes_translated" = 'Marcas suaves de lápiz' WHERE "condition_notes" = 'Light pencil marks' AND "condition_notes_language" IS NULL;
