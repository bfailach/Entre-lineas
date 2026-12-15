/**
 * Development seed: a small, hand-written catalog that matches the mockups,
 * plus an optional synthetic bulk load for performance checks.
 *
 *   npm run db:seed                 # demo catalog
 *   npm run db:seed -- --bulk=20000 # + 20,000 synthetic editions
 *
 * All names are fictional. Refuses to run when NODE_ENV=production.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "../src/db/schema";
import { foldText, isbn13CheckDigit, slugify } from "../src/lib/text";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}
const client = postgres(process.env.DATABASE_URL!, { max: 4, onnotice: () => {} });
const db = drizzle(client, { schema: s });
const bulk = Number(process.argv.find((a) => a.startsWith("--bulk="))?.split("=")[1] ?? 0);

let rand = 42;
const rnd = () => ((rand = (rand * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;
let isbnSeq = 100000;
const nextIsbn = () => {
  const first12 = `978958${String(isbnSeq++).padStart(6, "0")}`;
  return first12 + isbn13CheckDigit(first12);
};
const pesos = (n: number) => n * 100;

async function reset() {
  const keep = new Set(["ledger_entries", "audit_log"]);
  const tables = Object.values(s)
    .filter((t): t is typeof s.users => typeof t === "object" && t !== null && Symbol.for("drizzle:Name") in t)
    .map((t) => (t as unknown as Record<symbol, string>)[Symbol.for("drizzle:Name")])
    .filter((n) => !keep.has(n));
  // Append-only tables refuse TRUNCATE; a dev reset lifts that guard inside one transaction.
  await client.begin(async (tx) => {
    await tx.unsafe(`ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_no_truncate`);
    await tx.unsafe(`ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_truncate`);
    await tx.unsafe(`TRUNCATE ${[...tables, ...keep].map((n) => `"${n}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await tx.unsafe(`ALTER TABLE ledger_entries ENABLE TRIGGER ledger_entries_no_truncate`);
    await tx.unsafe(`ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_truncate`);
  });
}

async function main() {
  await reset();

  /* Categories */
  const cat = async (slug: string, nameEn: string, nameEs: string, position: number, parentId?: string) =>
    (await db.insert(s.categories).values({ slug, nameEn, nameEs, position, parentId }).returning())[0]!;
  const fiction = await cat("fiction", "Fiction", "Ficción", 1);
  const colFiction = await cat("colombian-fiction", "Colombian fiction", "Ficción colombiana", 1, fiction.id);
  const latamFiction = await cat("latin-american-fiction", "Latin American fiction", "Ficción latinoamericana", 2, fiction.id);
  const poetry = await cat("poetry", "Poetry", "Poesía", 2);
  const essays = await cat("essays", "Essays", "Ensayo", 3);
  const children = await cat("children", "Children's books", "Infantil", 4);
  await cat("history", "History", "Historia", 5);

  /* Publishers */
  const pub = async (name: string, city: string, aboutEn: string, aboutEs: string) =>
    (await db.insert(s.publishers).values({ name, slug: slugify(name), city, aboutEn, aboutEs }).returning())[0]!;
  const mare = await pub("Ed. Maré", "Bogotá", "Independent press for Caribbean and Andean fiction, founded 2009.", "Editorial independiente de ficción caribe y andina, fundada en 2009.");
  const otra = await pub("La Otra", "Medellín", "Small press publishing debut novelists and translated poetry.", "Pequeña editorial de primeras novelas y poesía traducida.");
  const vertice = await pub("Vértice", "Cali", "Essays, chronicles and fiction from the Pacific.", "Ensayo, crónica y ficción del Pacífico.");

  /* Authors */
  const author = async (name: string, country: string, bornYear: number, bioEn: string, bioEs: string) =>
    (await db.insert(s.authors).values({ name, slug: slugify(name), country, bornYear, bioEn, bioEs }).returning())[0]!;
  const A = {
    ines: await author("Inés Marulanda", "CO", 1978, "Novelist from Santa Marta. Her books follow families along the Caribbean coast.", "Novelista de Santa Marta. Sus libros siguen a familias en la costa caribe."),
    tomas: await author("Tomás Echeverri", "CO", 1985, "Writer and cartographer from Manizales.", "Escritor y cartógrafo de Manizales."),
    lucia: await author("Lucía Prado", "CO", 1990, "Writes about astronomy, grief and small towns.", "Escribe sobre astronomía, duelo y pueblos pequeños."),
    andres: await author("Andrés Quiroga", "CO", 1972, "Chronicler of Bogotá's nights.", "Cronista de las noches de Bogotá."),
    camila: await author("Camila Ruiz", "CO", 1994, "Poet and novelist from Cali.", "Poeta y novelista caleña."),
    julian: await author("Julián Mesa", "CO", 1968, "Historical novelist.", "Novelista histórico."),
    paula: await author("Paula Gil", "CO", 1988, "Short story writer.", "Cuentista."),
    diego: await author("Diego Rojas", "CO", 1981, "Novelist of migration.", "Novelista de la migración."),
    elena: await author("Elena Vidal", "CO", 1975, "Essayist.", "Ensayista."),
    mario: await author("Mario Lugo", "CO", 1979, "Crime novelist from Cartagena.", "Novelista negro de Cartagena."),
    sofia: await author("Sofía Arce", "CO", 1986, "Travel writer.", "Escritora de viajes."),
    ivan: await author("Iván Soto", "CO", 1970, "Playwright and novelist.", "Dramaturgo y novelista."),
    rosa: await author("Rosa Mena", "CO", 1965, "Award-winning novelist.", "Novelista premiada."),
    hugo: await author("Hugo Paz", "CO", 1983, "Photographer and writer.", "Fotógrafo y escritor."),
    nora: await author("Nora Díaz", "CO", 1992, "Writes for young readers.", "Escribe para lectores jóvenes."),
    ana: await author("Ana Restrepo", "CO", 1987, "Translator.", "Traductora."),
  };

  /* Sellers */
  const seller = async (displayName: string, kind: "bookshop" | "reader" | "publisher", city: string, ratingAvg: number, ratingCount: number, defaultHandlingDays = 1) =>
    (await db.insert(s.sellers).values({ displayName, slug: slugify(displayName), kind, city, verificationStatus: "verified", ratingAvg, ratingCount, defaultHandlingDays }).returning())[0]!;
  const S = {
    lengua: await seller("Librería La Lengua", "bookshop", "Bogotá", 4.9, 2210),
    tinta: await seller("Casa Tinta", "bookshop", "Medellín", 4.8, 980, 2),
    valen: await seller("valen.lee", "reader", "Bogotá", 4.7, 63, 2),
    relibros: await seller("Re-Libros Medellín", "bookshop", "Medellín", 4.6, 1430, 3),
    mareDirect: await seller("Ed. Maré (direct)", "publisher", "Bogotá", 4.8, 310, 1),
    pacho: await seller("pacho.reads", "reader", "Leticia", 4.5, 12, 3),
  };
  // A new shop that signed up and waits for an admin to verify it.
  await db.insert(s.sellers).values({ displayName: "Librería El Faro", slug: "libreria-el-faro", kind: "bookshop", city: "Cartagena", verificationStatus: "pending" });
  await db.update(s.publishers).set({ sellerId: S.mareDirect.id }).where(eq(s.publishers.id, mare.id));

  /* Users for reviews and marginalia (no credentials: they cannot sign in). */
  const people = ["Camila Rincón", "Andrés Morales", "Laura Gómez", "Felipe Ortiz", "Valentina Lee", "Juan Pérez"];
  const users = await db
    .insert(s.users)
    .values(people.map((name, i) => ({ id: randomUUID(), name, email: `reader${i + 1}@example.test`, emailVerified: true })))
    .returning();

  /* Works + editions */
  type BookSeed = {
    title: string;
    authors: (typeof A)[keyof typeof A][];
    publisher: typeof mare;
    style: "blue" | "red" | "sky" | "deep" | "ink";
    pages: number;
    year: number;
    cats: (typeof fiction)[];
    descEn: string;
    descEs: string;
    back?: string;
    quote?: string;
    format?: "paperback" | "hardcover" | "pocket";
    lang?: string;
    rating: [number, number];
  };
  const books: BookSeed[] = [
    { title: "La casa de arena", authors: [A.ines], publisher: mare, style: "blue", pages: 412, year: 2025, cats: [colFiction], rating: [4.6, 1284],
      descEn: "A family builds a house facing the sea, grain by grain, out of everything they never said to each other. When the tide comes in, each of them has to decide what to save. Marulanda's second novel follows three generations along the Colombian Caribbean coast.",
      descEs: "Una familia construye una casa frente al mar, grano a grano, con todo lo que nunca se dijeron. Cuando sube la marea, cada uno debe decidir qué salvar. La segunda novela de Marulanda sigue a tres generaciones en la costa del Caribe colombiano.",
      back: "Una familia construye su casa frente al mar, grano a grano, con todo lo que nunca se dijeron. Cuando la marea sube, cada uno debe decidir qué salvar.",
      quote: "“Marulanda escribe como quien desentierra.” · Revista Arcadia Sur" },
    { title: "Mapas del sur", authors: [A.tomas], publisher: otra, style: "sky", pages: 220, year: 2021, cats: [colFiction], rating: [4.2, 311],
      descEn: "A cartographer redraws the coffee region after a landslide erases a town from every map.", descEs: "Un cartógrafo redibuja la región cafetera después de que un deslave borra un pueblo de todos los mapas.",
      back: "Hay pueblos que existen solo mientras alguien los dibuja." },
    { title: "El año del cometa", authors: [A.lucia], publisher: mare, style: "red", pages: 350, year: 2024, cats: [colFiction], rating: [4.8, 902],
      descEn: "In 1986 a girl and her grandfather wait for Halley's comet on a rooftop in Villa de Leyva.", descEs: "En 1986 una niña y su abuelo esperan el cometa Halley en una azotea de Villa de Leyva.",
      back: "Volverá en 2061. Ella hizo la cuenta: tendrá ochenta y cinco años." },
    { title: "Ciudad sin domingos", authors: [A.andres], publisher: vertice, style: "deep", pages: 180, year: 2019, cats: [essays], rating: [4.0, 140],
      descEn: "Chronicles of the people who keep Bogotá running while it sleeps.", descEs: "Crónicas de quienes mantienen a Bogotá en marcha mientras duerme." },
    { title: "Nadie en la orilla", authors: [A.ines], publisher: mare, style: "sky", pages: 298, year: 2021, cats: [colFiction], rating: [4.5, 512],
      descEn: "Marulanda's first novel: a fisherman's daughter and the summer the boats did not come back.", descEs: "La primera novela de Marulanda: la hija de un pescador y el verano en que los botes no volvieron." },
    { title: "Salitre", authors: [A.ines], publisher: mare, style: "blue", pages: 164, year: 2018, cats: [poetry], rating: [4.3, 98], format: "pocket",
      descEn: "Poems written on the backs of tide tables.", descEs: "Poemas escritos al reverso de tablas de mareas." },
    { title: "Tres veranos", authors: [A.camila], publisher: otra, style: "blue", pages: 160, year: 2022, cats: [latamFiction], rating: [4.3, 220],
      descEn: "Three summers, three cities, one friendship.", descEs: "Tres veranos, tres ciudades, una amistad." },
    { title: "El cartógrafo ciego", authors: [A.julian], publisher: vertice, style: "red", pages: 510, year: 2020, cats: [latamFiction], rating: [4.7, 640], format: "hardcover",
      descEn: "A blind mapmaker charts the Magdalena river for a king who will never see it.", descEs: "Un cartógrafo ciego traza el río Magdalena para un rey que nunca lo verá." },
    { title: "Agua dulce", authors: [A.paula], publisher: mare, style: "deep", pages: 240, year: 2017, cats: [latamFiction], rating: [3.9, 75],
      descEn: "Stories from the swamps of La Mojana.", descEs: "Cuentos de las ciénagas de La Mojana." },
    { title: "Los que se quedan", authors: [A.diego], publisher: otra, style: "sky", pages: 330, year: 2023, cats: [colFiction], rating: [4.4, 330],
      descEn: "When everyone in the family emigrates, the youngest stays with the house and the dog.", descEs: "Cuando toda la familia emigra, el menor se queda con la casa y el perro." },
    { title: "Hojas de té", authors: [A.elena], publisher: vertice, style: "blue", pages: 200, year: 2016, cats: [essays], rating: [4.1, 120],
      descEn: "Essays on rituals, slowness and reading.", descEs: "Ensayos sobre rituales, lentitud y lectura." },
    { title: "Puerto escondido", authors: [A.mario], publisher: mare, style: "red", pages: 380, year: 2022, cats: [latamFiction], rating: [4.2, 410],
      descEn: "A detective in Cartagena looks for a ship that left no wake.", descEs: "Un detective en Cartagena busca un barco que no dejó estela." },
    { title: "Volver al norte", authors: [A.sofia], publisher: otra, style: "deep", pages: 270, year: 2025, cats: [essays], rating: [4.6, 88],
      descEn: "A walk from Bogotá to La Guajira, one town a day.", descEs: "Una caminata de Bogotá a La Guajira, un pueblo por día." },
    { title: "La última función", authors: [A.ivan], publisher: vertice, style: "sky", pages: 190, year: 2015, cats: [latamFiction], rating: [4.0, 65],
      descEn: "A cinema in Pereira screens its last film.", descEs: "Un cine de Pereira proyecta su última película." },
    { title: "Polvo de oro", authors: [A.rosa], publisher: mare, style: "blue", pages: 440, year: 2024, cats: [colFiction], rating: [4.8, 1530], format: "hardcover",
      descEn: "Gold, rivers and three women in the Chocó of the 1950s.", descEs: "Oro, ríos y tres mujeres en el Chocó de los años cincuenta." },
    { title: "Cuarto oscuro", authors: [A.hugo], publisher: otra, style: "red", pages: 230, year: 2020, cats: [essays], rating: [3.8, 44],
      descEn: "A photographer's notebook.", descEs: "El cuaderno de un fotógrafo." },
    { title: "Brújula", authors: [A.nora], publisher: vertice, style: "deep", pages: 310, year: 2023, cats: [children], rating: [4.5, 205],
      descEn: "A girl inherits a compass that points to lost things.", descEs: "Una niña hereda una brújula que apunta a las cosas perdidas." },
    { title: "The Salt House", authors: [A.ines, A.ana], publisher: mare, style: "ink", pages: 398, year: 2026, cats: [colFiction], rating: [4.4, 57], lang: "en",
      descEn: "English translation of La casa de arena.", descEs: "Traducción al inglés de La casa de arena.", back: "A family builds a house facing the sea, out of everything they never said." },
  ];

  const editionsBySlug: Record<string, { id: string; workId: string }> = {};
  for (const b of books) {
    const [w] = await db
      .insert(s.works)
      .values({ title: b.title, originalLanguage: "es", descriptionEn: b.descEn, descriptionEs: b.descEs, subjects: b.cats.map((c) => c.slug) })
      .returning();
    await db.insert(s.workAuthors).values(
      b.authors.map((a, i) => ({ workId: w!.id, authorId: a.id, role: a === A.ana ? ("translator" as const) : ("author" as const), position: i })),
    );
    await db.insert(s.workCategories).values(b.cats.map((c) => ({ workId: w!.id, categoryId: c.id })));
    const slug = slugify(b.title);
    const authorNames = b.authors.map((a) => a.name).join(" ");
    const isbn = nextIsbn();
    const [e] = await db
      .insert(s.editions)
      .values({
        workId: w!.id,
        publisherId: b.publisher.id,
        isbn13: isbn,
        slug,
        title: b.title,
        language: b.lang ?? "es",
        format: b.format ?? "paperback",
        pages: b.pages,
        publishedOn: `${b.year}-0${1 + Math.floor(rnd() * 9)}-15`,
        coverStyle: b.style,
        backCoverText: b.back ?? b.descEs,
        backCoverQuote: b.quote,
        classification: `FIC ${b.authors[0]!.name.split(" ").pop()!.slice(0, 3).toUpperCase()} 863.7`,
        ratingAvg: b.rating[0],
        ratingCount: b.rating[1],
        searchText: foldText(`${b.title} ${authorNames} ${b.publisher.name} ${isbn}`),
      })
      .returning();
    editionsBySlug[slug] = { id: e!.id, workId: w!.id };
  }

  /* Listings: the book page mockup's 4 offers for La casa de arena, then a spread for the rest. */
  const casa = editionsBySlug["la-casa-de-arena"]!;
  const L = async (editionId: string, sellerId: string, condition: "new" | "like_new" | "very_good" | "good" | "acceptable", price: number, extra: Partial<typeof s.listings.$inferInsert> = {}) =>
    (await db.insert(s.listings).values({ editionId, sellerId, condition, priceMinor: pesos(price), stock: condition === "new" ? 6 : 1, status: "active", ...extra }).returning())[0]!;

  await L(casa.id, S.lengua.id, "new", 58000, { handlingDays: 1 });
  await L(casa.id, S.tinta.id, "new", 84000, { signed: true, handlingDays: 2 });
  const valenCasa = await L(casa.id, S.valen.id, "very_good", 39000, { hasMarginalia: true, handlingDays: 2 });
  await L(casa.id, S.relibros.id, "good", 31000, { handlingDays: 3, conditionNotes: "Light pencil marks" });

  const notedListings: string[] = [valenCasa.id];
  for (const [slug, ed] of Object.entries(editionsBySlug)) {
    if (slug === "la-casa-de-arena") continue;
    const base = 20000 + Math.round(rnd() * 45) * 1000;
    await L(ed.id, pick([S.lengua, S.tinta, S.mareDirect]).id, "new", base, { handlingDays: 1 + Math.floor(rnd() * 2) });
    if (rnd() > 0.3) {
      const used = await L(ed.id, pick([S.valen, S.relibros, S.pacho]).id, pick(["like_new", "very_good", "good", "acceptable"] as const), Math.round(base * (0.45 + rnd() * 0.25) / 100) * 100, { handlingDays: 2 + Math.floor(rnd() * 2) });
      if (rnd() > 0.5) notedListings.push(used.id);
    }
  }

  /* Copies + marginalia */
  const noteBodies = [
    ["This is the line that made me call my sister.", "Same. Five years later."],
    ["Underlined twice. Still true.", "I disagree with Reader 1 here."],
    ["Read this on a bus to Tunja.", "So did I, but to Neiva."],
  ];
  for (const [i, listingId] of notedListings.entries()) {
    const [copy] = await db.insert(s.copies).values({ listingId, ownerUserId: users[4]!.id, conditionNotes: "Pencil notes in the margins" }).returning();
    const pair = noteBodies[i % noteBodies.length]!;
    const total = i === 0 ? 14 : 2 + Math.floor(rnd() * 6);
    await db.insert(s.marginNotes).values(
      Array.from({ length: total }, (_, n) => ({
        copyId: copy!.id,
        writerUserId: users[n % 2 === 0 ? 2 : 3]!.id,
        readerSeq: (n % 2) + 1,
        page: n < 2 ? 37 : 40 + n * 17,
        body: n < 2 ? pair[n]! : `Note ${n + 1}`,
        writtenYear: n % 2 === 0 ? 2019 : 2024,
        visibility: "public" as const,
        moderationStatus: "approved" as const,
      })),
    );
  }

  /* Reviews for La casa de arena */
  await db.insert(s.reviews).values([
    { userId: users[0]!.id, editionId: casa.id, rating: 5, title: "The notes made it better", body: "My copy came with two readers' notes. Reading their reactions next to mine felt like a book club across years.", verifiedPurchase: true, boughtCondition: "used", helpfulCount: 41 },
    { userId: users[1]!.id, editionId: casa.id, rating: 4, title: "Slow start, huge ending", body: "The first 80 pages take patience. The last third I read in one night.", verifiedPurchase: true, boughtCondition: "new", helpfulCount: 18 },
    { userId: users[2]!.id, editionId: casa.id, rating: 5, title: "Mi favorito del año", body: "La marea como personaje. Precioso.", verifiedPurchase: false, helpfulCount: 3 },
  ]);

  /* Promotions, special days, stamps */
  const [fair] = await db.insert(s.stamps).values([
    { code: "WINTER-FAIR-26", kind: "event", labelEn: "Winter Reading Fair 2026", labelEs: "Feria de Lectura de Invierno 2026", rule: { type: "promotion" } },
    { code: "WELCOME-26", kind: "behavior", labelEn: "First book", labelEs: "Primer libro", rule: { type: "first_order" } },
    { code: "FILBO-2027", kind: "event", labelEn: "FILBo 2027", labelEs: "FILBo 2027", rule: { type: "promotion" } },
    { code: "SECOND-LIFE", kind: "behavior", labelEn: "Second life ×3", labelEs: "Segunda vida ×3", rule: { type: "used_count", count: 3 } },
    { code: "BETWEEN-LINES", kind: "behavior", labelEn: "Read between the lines", labelEs: "Leyó entre líneas", rule: { type: "marginalia" } },
    { code: "MARGIN-WRITER", kind: "behavior", labelEn: "Left a note", labelEs: "Dejó una nota", rule: { type: "note" } },
    { code: "CRITIC", kind: "behavior", labelEn: "First review", labelEs: "Primera reseña", rule: { type: "review" } },
    { code: "POET", kind: "genre", labelEn: "Poetry reader", labelEs: "Lector de poesía", rule: { type: "category", slug: "poetry", count: 2 } },
    { code: "COMPLETIST", kind: "author", labelEn: "Three by one author", labelEs: "Tres de un autor", rule: { type: "author_count", count: 3 } },
    { code: "THREE-CITIES", kind: "behavior", labelEn: "Books from 3 cities", labelEs: "Libros de 3 ciudades", rule: { type: "cities", count: 3 } },
  ]).returning();
  const [bookDay] = await db.insert(s.specialDays).values([
    { slug: "world-book-day", nameEn: "World Book Day", nameEs: "Día del Idioma y del Libro", month: 4, day: 23 },
    { slug: "filbo-2027", nameEn: "Bogotá Book Fair (FILBo)", nameEs: "Feria del Libro de Bogotá (FILBo)", onDate: "2027-04-21" },
    { slug: "christmas", nameEn: "Christmas", nameEs: "Navidad", month: 12, day: 25 },
    // Colombian dates that move each year are stored per year.
    { slug: "back-to-school-2027", nameEn: "Back to school", nameEs: "Regreso a clases", onDate: "2027-01-25" },
    { slug: "childrens-day-2027", nameEn: "Children's Day", nameEs: "Día del Niño", onDate: "2027-04-24" },
    { slug: "mothers-day-2027", nameEn: "Mother's Day", nameEs: "Día de la Madre", onDate: "2027-05-09" },
    { slug: "fathers-day-2027", nameEn: "Father's Day", nameEs: "Día del Padre", onDate: "2027-06-20" },
    { slug: "love-and-friendship-2027", nameEn: "Love and Friendship Day", nameEs: "Amor y Amistad", onDate: "2027-09-18" },
    { slug: "halloween", nameEn: "Halloween", nameEs: "Halloween", month: 10, day: 31 },
    { slug: "black-friday-2027", nameEn: "Black Friday", nameEs: "Black Friday", onDate: "2027-11-26" },
  ]).returning();
  const now = new Date();
  await db.insert(s.promotions).values([
    {
      slug: "winter-reading-fair-2026",
      nameEn: "Winter Reading Fair",
      nameEs: "Feria de Lectura de Invierno",
      bannerEn: "Winter Reading Fair · 20% off every used book",
      bannerEs: "Feria de Lectura de Invierno · 20% en todo usado",
      startsAt: new Date(now.getTime() - 5 * 86400_000),
      endsAt: new Date(now.getTime() + 8 * 86400_000 + 14 * 3600_000),
      discountType: "percent",
      discountValue: 20,
      scope: "used",
      stampId: fair!.id,
    },
    {
      slug: "world-book-day-2027",
      nameEn: "World Book Day",
      nameEs: "Día del Libro",
      startsAt: new Date("2027-04-23T05:00:00Z"),
      endsAt: new Date("2027-04-24T05:00:00Z"),
      discountType: "percent",
      discountValue: 15,
      scope: "all",
      specialDayId: bookDay!.id,
    },
  ]);

  if (bulk > 0) await bulkLoad(bulk, [mare.id, otra.id, vertice.id], Object.values(A).map((a) => a.id), Object.values(S).map((x) => x.id), [colFiction.id, latamFiction.id, poetry.id, essays.id, children.id]);

  await client.unsafe("REFRESH MATERIALIZED VIEW search_lexicon");
  await client.unsafe("ANALYZE");
  console.log(`Seeded ${books.length} books${bulk ? ` + ${bulk} synthetic editions` : ""}.`);
  await client.end();
}

/** Synthetic editions and listings, inserted in batches, for query timing. */
async function bulkLoad(n: number, publisherIds: string[], authorIds: string[], sellerIds: string[], categoryIds: string[]) {
  const words = ["río", "casa", "mar", "noche", "cometa", "ciudad", "sur", "norte", "agua", "piedra", "jardín", "viento", "sombra", "isla", "puerto", "memoria", "fuego", "lluvia", "montaña", "café"];
  const styles = ["blue", "red", "sky", "deep", "ink"] as const;
  const conds = ["new", "like_new", "very_good", "good", "acceptable"] as const;
  const batch = 1000;
  for (let start = 0; start < n; start += batch) {
    const size = Math.min(batch, n - start);
    const works = await db
      .insert(s.works)
      .values(Array.from({ length: size }, (_, i) => ({ title: `${pick(words)} ${pick(words)} ${start + i}`, originalLanguage: "es" })))
      .returning({ id: s.works.id, title: s.works.title });
    await db.insert(s.workAuthors).values(works.map((w) => ({ workId: w.id, authorId: pick(authorIds) })));
    await db.insert(s.workCategories).values(works.map((w) => ({ workId: w.id, categoryId: pick(categoryIds) })));
    const eds = await db
      .insert(s.editions)
      .values(
        works.map((w) => {
          const isbn = nextIsbn();
          const title = w.title.charAt(0).toUpperCase() + w.title.slice(1);
          return {
            workId: w.id,
            publisherId: pick(publisherIds),
            isbn13: isbn,
            slug: `${slugify(title)}-${isbn.slice(-6)}`,
            title,
            language: rnd() > 0.85 ? "en" : "es",
            format: "paperback" as const,
            pages: 90 + Math.floor(rnd() * 600),
            publishedOn: `${1990 + Math.floor(rnd() * 36)}-06-01`,
            coverStyle: pick(styles),
            ratingAvg: Math.round((3 + rnd() * 2) * 10) / 10,
            ratingCount: Math.floor(rnd() * 3000),
            searchText: foldText(`${title} ${isbn}`),
          };
        }),
      )
      .returning({ id: s.editions.id });
    await db.insert(s.listings).values(
      eds.flatMap((e) =>
        Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => {
          const condition = pick(conds);
          return {
            editionId: e.id,
            sellerId: pick(sellerIds),
            condition,
            priceMinor: pesos(12000 + Math.floor(rnd() * 90) * 1000),
            stock: condition === "new" ? 1 + Math.floor(rnd() * 10) : 1,
            handlingDays: 1 + Math.floor(rnd() * 3),
            status: "active" as const,
          };
        }),
      ),
    );
    process.stdout.write(`\r  bulk ${start + size}/${n}`);
  }
  process.stdout.write("\n");
}

main().catch(async (err) => {
  console.error(err);
  await client.end();
  process.exit(1);
});
