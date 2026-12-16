ALTER TABLE "authors" ADD COLUMN "name_es" text;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "title_es" text;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "back_cover_text_es" text;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "back_cover_quote_es" text;--> statement-breakpoint
-- Spanish names for the sample classics (src/lib/catalog/classics-es.ts). Only rows the seed created are touched.
UPDATE "authors" SET "name_es" = 'Platón' WHERE "slug" = 'plato' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "authors" SET "name_es" = 'Homero' WHERE "slug" = 'homer' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "authors" SET "name_es" = 'Marco Aurelio' WHERE "slug" = 'marcus-aurelius' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "authors" SET "name_es" = 'Fiódor Dostoievski' WHERE "slug" = 'fyodor-dostoevsky' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "authors" SET "name_es" = 'Nicolás Maquiavelo' WHERE "slug" = 'niccolo-machiavelli' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "authors" SET "name_es" = 'Víctor Hugo' WHERE "slug" = 'victor-hugo' AND "name_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'La República', "back_cover_text_es" = 'Sócrates y sus amigos pasan una larga noche preguntándose qué es la justicia. Su respuesta es una ciudad construida con palabras, la alegoría de la caverna y una pregunta que todo lector todavía tiene que responder.', "back_cover_quote_es" = '“El comienzo es la parte más importante de cualquier obra.” · Libro II', "search_text" = "search_text" || ' ' || 'la republica' WHERE "slug" = 'the-republic' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "back_cover_text_es" = '“Cuidado, porque no tengo miedo y, por lo tanto, soy poderoso.”' WHERE "slug" = 'frankenstein' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Meditaciones', "search_text" = "search_text" || ' ' || 'meditaciones' WHERE "slug" = 'meditations' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'El banquete', "search_text" = "search_text" || ' ' || 'el banquete' WHERE "slug" = 'symposium' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'La Odisea', "search_text" = "search_text" || ' ' || 'la odisea' WHERE "slug" = 'the-odyssey' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Orgullo y prejuicio', "search_text" = "search_text" || ' ' || 'orgullo y prejuicio' WHERE "slug" = 'pride-and-prejudice' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Cumbres borrascosas', "search_text" = "search_text" || ' ' || 'cumbres borrascosas' WHERE "slug" = 'wuthering-heights' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Moby Dick', "back_cover_text_es" = 'Llamadme Ismael.', "search_text" = "search_text" || ' ' || 'moby dick' WHERE "slug" = 'moby-dick' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'El gran Gatsby', "search_text" = "search_text" || ' ' || 'el gran gatsby' WHERE "slug" = 'the-great-gatsby' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Drácula', "search_text" = "search_text" || ' ' || 'dracula' WHERE "slug" = 'dracula' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Alicia en el país de las maravillas', "search_text" = "search_text" || ' ' || 'alicia en el pais de las maravillas' WHERE "slug" = 'alice-s-adventures-in-wonderland' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "back_cover_text_es" = 'Ser o no ser, esa es la cuestión.' WHERE "slug" = 'hamlet' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'La divina comedia', "search_text" = "search_text" || ' ' || 'la divina comedia' WHERE "slug" = 'the-divine-comedy' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'El príncipe', "search_text" = "search_text" || ' ' || 'el principe' WHERE "slug" = 'the-prince' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
UPDATE "editions" SET "title_es" = 'Crimen y castigo', "search_text" = "search_text" || ' ' || 'crimen y castigo' WHERE "slug" = 'crime-and-punishment' AND "title_es" IS NULL AND "back_cover_text_es" IS NULL;--> statement-breakpoint
-- English editions without their own back-cover copy use the Spanish description, as the seed does.
UPDATE "editions" e SET "back_cover_text_es" = w."description_es" FROM "works" w
  WHERE w."id" = e."work_id" AND e."language" = 'en' AND e."back_cover_text_es" IS NULL AND e."back_cover_text" = w."description_en";--> statement-breakpoint
-- Spanish author names are searchable too.
UPDATE "editions" e SET "search_text" = e."search_text" || ' ' || lower(translate(a."name_es", 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN')) FROM "work_authors" wa JOIN "authors" a ON a."id" = wa."author_id"
  WHERE wa."work_id" = e."work_id" AND a."name_es" IS NOT NULL AND position(lower(translate(a."name_es", 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN')) in e."search_text") = 0;--> statement-breakpoint
-- Alice's cover art was saved under a name that never matched the book's slug.
UPDATE "editions" SET "cover_front_url" = '/covers/alice-s-adventures-in-wonderland.jpg' WHERE "slug" = 'alice-s-adventures-in-wonderland' AND "cover_front_url" IS NULL;
--> statement-breakpoint
REFRESH MATERIALIZED VIEW "public"."search_lexicon";
