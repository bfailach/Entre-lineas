CREATE TABLE "occasion_picks" (
	"special_day_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "occasion_picks_special_day_id_edition_id_pk" PRIMARY KEY("special_day_id","edition_id")
);
--> statement-breakpoint
ALTER TABLE "occasion_picks" ADD CONSTRAINT "occasion_picks_special_day_id_special_days_id_fk" FOREIGN KEY ("special_day_id") REFERENCES "public"."special_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "occasion_picks" ADD CONSTRAINT "occasion_picks_edition_id_editions_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."editions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "occasion_picks_edition_idx" ON "occasion_picks" USING btree ("edition_id");--> statement-breakpoint
-- Christmas classics and the first occasion picks for catalogs that already hold the sample books
-- (scripts/seed.ts adds the same ones to new ones). Does nothing where the sample shops don't exist.
INSERT INTO authors (name, name_es, slug, country, born_year, bio_en, bio_es) SELECT 'Charles Dickens', NULL, 'charles-dickens', 'GB', 1812, 'English novelist and social critic, author of Oliver Twist, David Copperfield and Great Expectations.', 'Novelista inglés y crítico social, autor de Oliver Twist, David Copperfield y Grandes esperanzas.' WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO authors (name, name_es, slug, country, born_year, bio_en, bio_es) SELECT 'E. T. A. Hoffmann', NULL, 'e-t-a-hoffmann', 'DE', 1776, 'German Romantic writer, composer and jurist, known for his fantastic tales.', 'Escritor romántico, compositor y jurista alemán, conocido por sus cuentos fantásticos.' WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO authors (name, name_es, slug, country, born_year, bio_en, bio_es) SELECT 'Louisa May Alcott', NULL, 'louisa-may-alcott', 'US', 1832, 'American novelist who drew on her own three sisters in Concord, Massachusetts, for Little Women.', 'Novelista estadounidense que se inspiró en sus tres hermanas, en Concord (Massachusetts), para escribir Mujercitas.' WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') ON CONFLICT DO NOTHING;--> statement-breakpoint
WITH w AS (
  INSERT INTO works (title, original_language, description_en, description_es, subjects) SELECT 'A Christmas Carol', 'en', 'On Christmas Eve, the miser Ebenezer Scrooge is visited by the ghost of his old partner and then by three spirits. By morning he is another man. Dickens''s 1843 tale.', 'En Nochebuena, el avaro Ebenezer Scrooge recibe la visita del fantasma de su antiguo socio y luego la de tres espíritus. Al amanecer es otro hombre. El cuento de Dickens de 1843.', ARRAY['classic-novels']::text[]
  WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') AND NOT EXISTS (SELECT 1 FROM editions WHERE slug = 'a-christmas-carol' OR isbn13 = '9789581000197') RETURNING id
), wa AS (
  INSERT INTO work_authors (work_id, author_id, role, position) SELECT w.id, a.id, 'author', 0 FROM w JOIN authors a ON a.slug = 'charles-dickens'
), wc AS (
  INSERT INTO work_categories (work_id, category_id) SELECT w.id, c.id FROM w JOIN categories c ON c.slug IN ('classic-novels')
), e AS (
  INSERT INTO editions (work_id, publisher_id, isbn13, slug, title, title_es, language, format, pages, published_on, cover_style, cover_front_url, back_cover_text, back_cover_quote, back_cover_text_es, back_cover_quote_es, classification, rating_avg, rating_count, search_text)
  SELECT w.id, (SELECT id FROM publishers WHERE slug = 'vertice'), '9789581000197', 'a-christmas-carol', 'A Christmas Carol', 'Canción de Navidad', 'en', 'paperback', 144, '2026-10-20', 'deep', '/covers/a-christmas-carol.jpg', '“I will honour Christmas in my heart, and try to keep it all the year.”', NULL, '“Honraré la Navidad en mi corazón y procuraré conservarla todo el año.”', NULL, '823.8 DIC', 4.8, 312, 'a christmas carol charles dickens vertice 9789581000197 cancion de navidad' FROM w RETURNING id
)
INSERT INTO listings (edition_id, seller_id, condition, price_minor, stock, handling_days, status)
SELECT e.id, s.id, o.condition::book_condition, o.price, o.stock, o.days, 'active' FROM e
JOIN (VALUES ('libreria-la-lengua', 'new', 3600000, 6, 1), ('valen-lee', 'very_good', 1980000, 1, 2)) AS o (shop, condition, price, stock, days) ON TRUE
JOIN sellers s ON s.slug = o.shop;--> statement-breakpoint
WITH w AS (
  INSERT INTO works (title, original_language, description_en, description_es, subjects) SELECT 'Little Women', 'en', 'Meg, Jo, Beth and Amy March grow up in Massachusetts while their father is away at war. It opens on a Christmas without presents. First published in 1868.', 'Meg, Jo, Beth y Amy March crecen en Massachusetts mientras su padre está en la guerra. Empieza en una Navidad sin regalos. Publicada por primera vez en 1868.', ARRAY['classic-novels', 'children']::text[]
  WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') AND NOT EXISTS (SELECT 1 FROM editions WHERE slug = 'little-women' OR isbn13 = '9789581000203') RETURNING id
), wa AS (
  INSERT INTO work_authors (work_id, author_id, role, position) SELECT w.id, a.id, 'author', 0 FROM w JOIN authors a ON a.slug = 'louisa-may-alcott'
), wc AS (
  INSERT INTO work_categories (work_id, category_id) SELECT w.id, c.id FROM w JOIN categories c ON c.slug IN ('children', 'classic-novels')
), e AS (
  INSERT INTO editions (work_id, publisher_id, isbn13, slug, title, title_es, language, format, pages, published_on, cover_style, cover_front_url, back_cover_text, back_cover_quote, back_cover_text_es, back_cover_quote_es, classification, rating_avg, rating_count, search_text)
  SELECT w.id, (SELECT id FROM publishers WHERE slug = 'la-otra'), '9789581000203', 'little-women', 'Little Women', 'Mujercitas', 'en', 'hardcover', 528, '2026-10-12', 'red', '/covers/little-women.jpg', '“Christmas won''t be Christmas without any presents,” grumbled Jo, lying on the rug.', NULL, '“La Navidad no será Navidad sin regalos”, refunfuñó Jo, tendida en la alfombra.', NULL, '813.4 ALC', 4.6, 274, 'little women louisa may alcott la otra 9789581000203 mujercitas' FROM w RETURNING id
)
INSERT INTO listings (edition_id, seller_id, condition, price_minor, stock, handling_days, status)
SELECT e.id, s.id, o.condition::book_condition, o.price, o.stock, o.days, 'active' FROM e
JOIN (VALUES ('casa-tinta', 'new', 6200000, 6, 1)) AS o (shop, condition, price, stock, days) ON TRUE
JOIN sellers s ON s.slug = o.shop;--> statement-breakpoint
WITH w AS (
  INSERT INTO works (title, original_language, description_en, description_es, subjects) SELECT 'The Nutcracker', 'de', 'On Christmas Eve, Marie''s new nutcracker comes to life to fight the seven-headed Mouse King. The 1816 tale behind Tchaikovsky''s ballet.', 'En Nochebuena, el cascanueces nuevo de Marie cobra vida para luchar contra el Rey de los Ratones, el de las siete cabezas. El cuento de 1816 que inspiró el ballet de Chaikovski.', ARRAY['children']::text[]
  WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') AND NOT EXISTS (SELECT 1 FROM editions WHERE slug = 'the-nutcracker' OR isbn13 = '9789581000210') RETURNING id
), wa AS (
  INSERT INTO work_authors (work_id, author_id, role, position) SELECT w.id, a.id, 'author', 0 FROM w JOIN authors a ON a.slug = 'e-t-a-hoffmann'
), wc AS (
  INSERT INTO work_categories (work_id, category_id) SELECT w.id, c.id FROM w JOIN categories c ON c.slug IN ('children')
), e AS (
  INSERT INTO editions (work_id, publisher_id, isbn13, slug, title, title_es, language, format, pages, published_on, cover_style, cover_front_url, back_cover_text, back_cover_quote, back_cover_text_es, back_cover_quote_es, classification, rating_avg, rating_count, search_text)
  SELECT w.id, (SELECT id FROM publishers WHERE slug = 'ed-mare'), '9789581000210', 'the-nutcracker', 'The Nutcracker', 'El cascanueces', 'en', 'paperback', 112, '2026-10-05', 'blue', '/covers/the-nutcracker.jpg', 'On Christmas Eve, Marie''s new nutcracker comes to life to fight the seven-headed Mouse King. The 1816 tale behind Tchaikovsky''s ballet.', NULL, 'En Nochebuena, el cascanueces nuevo de Marie cobra vida para luchar contra el Rey de los Ratones, el de las siete cabezas. El cuento de 1816 que inspiró el ballet de Chaikovski.', NULL, '833.6 HOF', 4.5, 141, 'the nutcracker e. t. a. hoffmann ed. mare 9789581000210 el cascanueces' FROM w RETURNING id
)
INSERT INTO listings (edition_id, seller_id, condition, price_minor, stock, handling_days, status)
SELECT e.id, s.id, o.condition::book_condition, o.price, o.stock, o.days, 'active' FROM e
JOIN (VALUES ('ed-mare-direct', 'new', 2900000, 6, 1)) AS o (shop, condition, price, stock, days) ON TRUE
JOIN sellers s ON s.slug = o.shop;--> statement-breakpoint
INSERT INTO occasion_picks (special_day_id, edition_id, position) SELECT d.id, e.id, p.position FROM (VALUES ('christmas', 'a-christmas-carol', 0), ('christmas', 'little-women', 1), ('christmas', 'the-nutcracker', 2), ('christmas', 'alice-s-adventures-in-wonderland', 3), ('christmas', 'pride-and-prejudice', 4), ('christmas', 'los-miserables', 5), ('back-to-school-2027', 'maria', 0), ('back-to-school-2027', 'don-quijote-de-la-mancha', 1), ('back-to-school-2027', 'the-odyssey', 2), ('back-to-school-2027', 'hamlet', 3), ('back-to-school-2027', 'frankenstein', 4), ('back-to-school-2027', 'the-republic', 5)) AS p (day, book, position)
JOIN special_days d ON d.slug = p.day JOIN editions e ON e.slug = p.book WHERE EXISTS (SELECT 1 FROM sellers WHERE slug = 'libreria-la-lengua') AND EXISTS (SELECT 1 FROM editions WHERE slug = 'the-republic') ON CONFLICT DO NOTHING;
