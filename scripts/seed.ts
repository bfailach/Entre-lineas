/**
 * Development seed: a small catalog of public-domain classics (real books,
 * real authors and translators, fictional imprints, sellers and readers),
 * plus an optional synthetic bulk load for performance checks.
 *
 *   npm run db:seed                 # demo catalog
 *   npm run db:seed -- --bulk=20000 # + 20,000 synthetic editions
 *
 * Sellers, readers and imprints are fictional. Refuses to run when NODE_ENV=production.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "../src/db/schema";
import { coverFor } from "../src/lib/catalog/covers";
import { authorNamesEs, editionsEs } from "../src/lib/catalog/classics-es";
import { conditionTranslations, noteTranslations, placeholderNote, reviewTranslations } from "../src/lib/catalog/sample-translations";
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
  const novels = await cat("classic-novels", "Classic novels", "Novela clásica", 1, fiction.id);
  const spanish = await cat("spanish-language-classics", "Spanish-language classics", "Clásicos en español", 2, fiction.id);
  const poetry = await cat("poetry", "Poetry and epic", "Poesía y épica", 2);
  const philosophy = await cat("philosophy", "Philosophy", "Filosofía", 3);
  const drama = await cat("drama", "Drama", "Teatro", 4);
  const children = await cat("children", "Children's books", "Infantil", 5);
  const history = await cat("history", "History and politics", "Historia y política", 6);

  /* Publishers: fictional imprints that print public-domain classics. */
  const pub = async (name: string, city: string, aboutEn: string, aboutEs: string) =>
    (await db.insert(s.publishers).values({ name, slug: slugify(name), city, aboutEn, aboutEs }).returning())[0]!;
  const mare = await pub("Ed. Maré", "Bogotá", "Independent press for affordable editions of the classics, founded 2009.", "Editorial independiente de ediciones accesibles de los clásicos, fundada en 2009.");
  const otra = await pub("La Otra", "Medellín", "Small press for novels and plays, with new introductions by Colombian writers.", "Pequeña editorial de novelas y teatro, con prólogos nuevos de autores colombianos.");
  const vertice = await pub("Vértice", "Cali", "Pocket and hardcover classics: philosophy, poetry and the great novels.", "Clásicos de bolsillo y tapa dura: filosofía, poesía y las grandes novelas.");

  /* Authors and translators: real people, short factual notes. */
  const author = async (name: string, country: string, bornYear: number | null, bioEn: string, bioEs: string) =>
    (await db.insert(s.authors).values({ name, nameEs: authorNamesEs[slugify(name)], slug: slugify(name), country, bornYear, bioEn, bioEs }).returning())[0]!;
  const A = {
    plato: await author("Plato", "GR", null, "Athenian philosopher (c. 428–348 BC), student of Socrates and teacher of Aristotle. He founded the Academy and wrote his philosophy as dialogues.", "Filósofo ateniense (c. 428–348 a. C.), discípulo de Sócrates y maestro de Aristóteles. Fundó la Academia y escribió su filosofía en forma de diálogos."),
    homer: await author("Homer", "GR", null, "The ancient Greek poet to whom the Iliad and the Odyssey are attributed, probably composed in the 8th century BC.", "El poeta griego antiguo al que se atribuyen la Ilíada y la Odisea, compuestas probablemente en el siglo VIII a. C."),
    marcus: await author("Marcus Aurelius", "IT", 121, "Roman emperor from 161 to 180 and Stoic philosopher. He wrote the Meditations as private notes to himself.", "Emperador romano entre 161 y 180 y filósofo estoico. Escribió las Meditaciones como notas privadas para sí mismo."),
    cervantes: await author("Miguel de Cervantes", "ES", 1547, "Spanish novelist, playwright and poet, born in Alcalá de Henares. Don Quijote is often called the first modern novel.", "Novelista, dramaturgo y poeta español, nacido en Alcalá de Henares. El Quijote suele considerarse la primera novela moderna."),
    isaacs: await author("Jorge Isaacs", "CO", 1837, "Colombian novelist and poet from Cali. María (1867) is a landmark of Latin American Romanticism.", "Novelista y poeta colombiano, nacido en Cali. María (1867) es una obra cumbre del romanticismo latinoamericano."),
    austen: await author("Jane Austen", "GB", 1775, "English novelist known for her wit and close portraits of the gentry, from Sense and Sensibility to Persuasion.", "Novelista inglesa conocida por su ingenio y sus retratos de la pequeña nobleza, de Sentido y sensibilidad a Persuasión."),
    shelley: await author("Mary Shelley", "GB", 1797, "English novelist. She began Frankenstein at eighteen, during a summer by Lake Geneva in 1816.", "Novelista inglesa. Empezó Frankenstein a los dieciocho años, durante un verano junto al lago de Ginebra en 1816."),
    melville: await author("Herman Melville", "US", 1819, "American novelist who sailed on whalers in his twenties and turned those years into Moby-Dick.", "Novelista estadounidense que navegó en balleneros en su juventud y convirtió esos años en Moby-Dick."),
    dante: await author("Dante Alighieri", "IT", 1265, "Florentine poet. He wrote the Divine Comedy in exile, in Italian rather than Latin.", "Poeta florentino. Escribió la Divina comedia en el exilio, en italiano y no en latín."),
    carroll: await author("Lewis Carroll", "GB", 1832, "Pen name of Charles Lutwidge Dodgson, Oxford mathematician and author of the Alice books.", "Seudónimo de Charles Lutwidge Dodgson, matemático de Oxford y autor de los libros de Alicia."),
    shakespeare: await author("William Shakespeare", "GB", 1564, "English playwright and poet from Stratford-upon-Avon, author of some 39 plays and 154 sonnets.", "Dramaturgo y poeta inglés de Stratford-upon-Avon, autor de unas 39 obras de teatro y 154 sonetos."),
    hugo: await author("Victor Hugo", "FR", 1802, "French novelist, poet and playwright, a leader of French Romanticism. He finished Les Misérables in exile on Guernsey.", "Novelista, poeta y dramaturgo francés, figura del romanticismo. Terminó Los miserables en el exilio, en Guernsey."),
    fitzgerald: await author("F. Scott Fitzgerald", "US", 1896, "American novelist and chronicler of the Jazz Age.", "Novelista estadounidense y cronista de la era del jazz."),
    stoker: await author("Bram Stoker", "IE", 1847, "Irish novelist and theatre manager, best known for Dracula (1897).", "Novelista y director de teatro irlandés, conocido sobre todo por Drácula (1897)."),
    machiavelli: await author("Niccolò Machiavelli", "IT", 1469, "Florentine diplomat and political thinker. He wrote The Prince after being forced out of office in 1512.", "Diplomático y pensador político florentino. Escribió El príncipe tras perder su cargo en 1512."),
    dostoevsky: await author("Fyodor Dostoevsky", "RU", 1821, "Russian novelist whose books probe faith, guilt and freedom, from Crime and Punishment to The Brothers Karamazov.", "Novelista ruso cuyos libros exploran la fe, la culpa y la libertad, de Crimen y castigo a Los hermanos Karamázov."),
    bronte: await author("Emily Brontë", "GB", 1818, "English novelist and poet from Yorkshire. Wuthering Heights was her only novel.", "Novelista y poeta inglesa de Yorkshire. Cumbres borrascosas fue su única novela."),
    dickens: await author("Charles Dickens", "GB", 1812, "English novelist and social critic, author of Oliver Twist, David Copperfield and Great Expectations.", "Novelista inglés y crítico social, autor de Oliver Twist, David Copperfield y Grandes esperanzas."),
    alcott: await author("Louisa May Alcott", "US", 1832, "American novelist who drew on her own three sisters in Concord, Massachusetts, for Little Women.", "Novelista estadounidense que se inspiró en sus tres hermanas, en Concord (Massachusetts), para escribir Mujercitas."),
    hoffmann: await author("E. T. A. Hoffmann", "DE", 1776, "German Romantic writer, composer and jurist, known for his fantastic tales.", "Escritor romántico, compositor y jurista alemán, conocido por sus cuentos fantásticos."),
    // Translators of the public-domain versions printed here.
    jowett: await author("Benjamin Jowett", "GB", 1817, "Oxford classicist whose translations of Plato (1871) are still widely read.", "Helenista de Oxford cuyas traducciones de Platón (1871) se siguen leyendo."),
    butler: await author("Samuel Butler", "GB", 1835, "English novelist who translated the Iliad and the Odyssey into plain prose.", "Novelista inglés que tradujo la Ilíada y la Odisea en prosa llana."),
    long: await author("George Long", "GB", 1800, "English classical scholar and translator of Marcus Aurelius and Epictetus.", "Filólogo clásico inglés, traductor de Marco Aurelio y de Epicteto."),
    longfellow: await author("Henry Wadsworth Longfellow", "US", 1807, "American poet who published the first complete American translation of the Divine Comedy (1867).", "Poeta estadounidense que publicó la primera traducción estadounidense completa de la Divina comedia (1867)."),
    marriott: await author("W. K. Marriott", "GB", null, "English translator of The Prince (1908).", "Traductor inglés de El príncipe (1908)."),
    garnett: await author("Constance Garnett", "GB", 1861, "English translator who brought Tolstoy, Dostoevsky and Chekhov to English readers.", "Traductora inglesa que llevó a Tolstói, Dostoievski y Chéjov a los lectores en inglés."),
    azcarate: await author("Patricio de Azcárate", "ES", 1800, "Spanish philosopher who translated the complete works of Plato into Spanish (1871–1872).", "Filósofo español que tradujo al castellano las obras completas de Platón (1871–1872)."),
  };
  const translators = new Set([A.jowett, A.butler, A.long, A.longfellow, A.marriott, A.garnett, A.azcarate]);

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

  /* Works + editions: public-domain classics. Covers are public-domain paintings (public/covers/credits.json). */
  type Author = (typeof A)[keyof typeof A];
  type BookSeed = {
    title: string;
    authors: Author[]; // authors first, then translators
    publisher: typeof mare;
    style: "blue" | "red" | "sky" | "deep" | "ink";
    pages: number;
    year: number;
    original: string; // language the work was written in
    ddc: string; // Dewey class for the spine label
    cats: (typeof fiction)[];
    descEn: string;
    descEs: string;
    back?: string;
    quote?: string;
    format?: "paperback" | "hardcover" | "pocket";
    lang?: string;
    rating: [number, number];
    published?: string; // set for books added after the first 19, so the random numbers behind those stay the same
  };
  const books: BookSeed[] = [
    { title: "The Republic", authors: [A.plato, A.jowett], publisher: mare, style: "blue", pages: 412, year: 2025, original: "grc", ddc: "321.07", cats: [philosophy, history], rating: [4.6, 1284], lang: "en",
      descEn: "What is justice, and is the just life also the happiest? Socrates answers by building an ideal city in words, with its guardians, its philosopher-kings and the allegory of the cave. Benjamin Jowett's classic translation, with all ten books.",
      descEs: "¿Qué es la justicia, y es la vida justa también la más feliz? Sócrates responde construyendo con palabras una ciudad ideal, con sus guardianes, sus reyes filósofos y la alegoría de la caverna. La traducción clásica de Benjamin Jowett, con los diez libros.",
      back: "Socrates and his friends spend one long night asking what justice is. Their answer is a city built in words, the allegory of the cave, and a question every reader still has to answer.",
      quote: "“The beginning is the most important part of any work.” · Book II" },
    { title: "Frankenstein", authors: [A.shelley], publisher: mare, style: "red", pages: 280, year: 2024, original: "en", ddc: "823.7", cats: [novels], rating: [4.8, 902], lang: "en",
      descEn: "Victor Frankenstein gives life to a creature and then abandons it. The 1818 novel that began science fiction, told through letters from the Arctic.", descEs: "Victor Frankenstein da vida a una criatura y luego la abandona. La novela de 1818 que inauguró la ciencia ficción, contada en cartas desde el Ártico.",
      back: "“Beware; for I am fearless, and therefore powerful.”" },
    { title: "Meditations", authors: [A.marcus, A.long], publisher: vertice, style: "deep", pages: 180, year: 2019, original: "grc", ddc: "188", cats: [philosophy], rating: [4.7, 640], format: "pocket", lang: "en",
      descEn: "A Roman emperor's private notebook on duty, death and keeping calm, written during military campaigns. George Long's translation.", descEs: "El cuaderno privado de un emperador romano sobre el deber, la muerte y la calma, escrito durante sus campañas militares. Traducción de George Long." },
    { title: "Symposium", authors: [A.plato, A.jowett], publisher: mare, style: "sky", pages: 128, year: 2021, original: "grc", ddc: "184", cats: [philosophy], rating: [4.5, 512], format: "pocket", lang: "en",
      descEn: "At a dinner party in Athens, each guest gives a speech in praise of love, until Socrates retells what the priestess Diotima taught him.", descEs: "En un banquete en Atenas, cada invitado pronuncia un discurso en elogio del amor, hasta que Sócrates cuenta lo que le enseñó la sacerdotisa Diotima." },
    { title: "The Odyssey", authors: [A.homer, A.butler], publisher: mare, style: "blue", pages: 324, year: 2018, original: "grc", ddc: "883.01", cats: [poetry], rating: [4.3, 98], format: "pocket", lang: "en",
      descEn: "Ten years after Troy, Odysseus is still trying to get home to Ithaca, where Penelope and Telemachus hold off a hall full of suitors. Samuel Butler's prose translation.", descEs: "Diez años después de Troya, Odiseo aún intenta volver a Ítaca, donde Penélope y Telémaco resisten a una sala llena de pretendientes. Traducción en prosa de Samuel Butler." },
    { title: "Pride and Prejudice", authors: [A.austen], publisher: vertice, style: "blue", pages: 432, year: 2016, original: "en", ddc: "823.7", cats: [novels], rating: [4.3, 220], lang: "en",
      descEn: "Elizabeth Bennet and Mr. Darcy misjudge each other at a country ball, and spend a novel finding out how wrong they were.", descEs: "Elizabeth Bennet y el señor Darcy se juzgan mal en un baile campestre, y pasan una novela descubriendo cuánto se equivocaron." },
    { title: "Wuthering Heights", authors: [A.bronte], publisher: vertice, style: "red", pages: 416, year: 2020, original: "en", ddc: "823.8", cats: [novels], rating: [4.7, 640], format: "hardcover", lang: "en",
      descEn: "On the Yorkshire moors, the foundling Heathcliff and Catherine Earnshaw love each other with a force that ruins two families.", descEs: "En los páramos de Yorkshire, el expósito Heathcliff y Catherine Earnshaw se aman con una fuerza que arruina a dos familias." },
    { title: "María", authors: [A.isaacs], publisher: mare, style: "deep", pages: 336, year: 2017, original: "es", ddc: "Co863.4", cats: [spanish], rating: [3.9, 75],
      descEn: "Efraín returns to his family's hacienda in the Cauca Valley and falls in love with his cousin María. Colombia's great Romantic novel (1867).", descEs: "Efraín vuelve a la hacienda familiar en el valle del Cauca y se enamora de su prima María. La gran novela romántica colombiana (1867).",
      back: "Era yo niño aún cuando me alejaron de la casa paterna para que diera principio a mis estudios en el colegio del doctor Lorenzo María Lleras." },
    { title: "Don Quijote de la Mancha", authors: [A.cervantes], publisher: otra, style: "sky", pages: 1056, year: 2023, original: "es", ddc: "863.3", cats: [spanish], rating: [4.4, 330], format: "hardcover",
      descEn: "A country gentleman reads so many books of chivalry that he becomes a knight errant, with Sancho Panza at his side. Both parts, 1605 and 1615.", descEs: "Un hidalgo lee tantos libros de caballerías que se hace caballero andante, con Sancho Panza a su lado. Las dos partes, de 1605 y 1615.",
      back: "En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor." },
    { title: "Moby-Dick", authors: [A.melville], publisher: mare, style: "red", pages: 624, year: 2022, original: "en", ddc: "813.3", cats: [novels], rating: [4.2, 410], lang: "en",
      descEn: "Ishmael ships out on the Pequod, whose captain, Ahab, wants only one thing: the white whale that took his leg.", descEs: "Ismael se embarca en el Pequod, cuyo capitán, Ahab, solo quiere una cosa: la ballena blanca que le arrancó la pierna.",
      back: "Call me Ishmael." },
    { title: "The Great Gatsby", authors: [A.fitzgerald], publisher: otra, style: "deep", pages: 192, year: 2025, original: "en", ddc: "813.52", cats: [novels], rating: [4.6, 88], lang: "en",
      descEn: "One summer on Long Island, Nick Carraway watches his neighbor Jay Gatsby throw lavish parties for the one guest who never comes.", descEs: "Un verano en Long Island, Nick Carraway ve a su vecino Jay Gatsby dar fiestas fastuosas para la única invitada que nunca llega." },
    { title: "Dracula", authors: [A.stoker], publisher: vertice, style: "sky", pages: 418, year: 2015, original: "en", ddc: "823.8", cats: [novels], rating: [4.0, 65], lang: "en",
      descEn: "A young solicitor travels to Transylvania to sell a house in London to a Count. Told in diaries, letters and newspaper clippings.", descEs: "Un joven abogado viaja a Transilvania para venderle una casa en Londres a un conde. Contada en diarios, cartas y recortes de prensa." },
    { title: "Los miserables", authors: [A.hugo], publisher: mare, style: "blue", pages: 1462, year: 2024, original: "fr", ddc: "843.7", cats: [novels], rating: [4.8, 1530], format: "hardcover",
      descEn: "The convict Jean Valjean breaks his parole and spends a lifetime pursued by Inspector Javert, from Digne to the Paris barricades of 1832.", descEs: "El presidiario Jean Valjean rompe su libertad condicional y pasa la vida perseguido por el inspector Javert, de Digne a las barricadas de París en 1832." },
    { title: "Alice's Adventures in Wonderland", authors: [A.carroll], publisher: otra, style: "red", pages: 176, year: 2020, original: "en", ddc: "823.8", cats: [children], rating: [4.5, 205], lang: "en",
      descEn: "Alice follows a White Rabbit down a hole and into a world of mad tea parties, a Cheshire Cat and a Queen who wants everyone's head.", descEs: "Alicia sigue a un Conejo Blanco por una madriguera hasta un mundo de meriendas locas, un Gato de Cheshire y una Reina que quiere todas las cabezas." },
    { title: "Hamlet", authors: [A.shakespeare], publisher: otra, style: "deep", pages: 230, year: 2022, original: "en", ddc: "822.33", cats: [drama], rating: [4.4, 410], lang: "en",
      descEn: "The ghost of the King of Denmark asks his son for revenge. Hamlet hesitates, and the court of Elsinore pays for it.", descEs: "El fantasma del rey de Dinamarca le pide venganza a su hijo. Hamlet duda, y la corte de Elsinor lo paga.",
      back: "To be, or not to be, that is the question." },
    { title: "The Divine Comedy", authors: [A.dante, A.longfellow], publisher: vertice, style: "deep", pages: 798, year: 2023, original: "it", ddc: "851.1", cats: [poetry], rating: [4.5, 190], lang: "en",
      descEn: "Midway through life, Dante is lost in a dark wood. Virgil guides him through Hell and Purgatory, and Beatrice through Paradise. Longfellow's translation.", descEs: "A mitad de la vida, Dante se pierde en una selva oscura. Virgilio lo guía por el Infierno y el Purgatorio, y Beatriz por el Paraíso. Traducción de Longfellow." },
    { title: "The Prince", authors: [A.machiavelli, A.marriott], publisher: mare, style: "ink", pages: 140, year: 2021, original: "it", ddc: "320.1", cats: [history, philosophy], rating: [4.1, 120], format: "pocket", lang: "en",
      descEn: "A handbook on how to win power and keep it, written in 1513 for the Medici. W. K. Marriott's translation.", descEs: "Un manual sobre cómo ganar el poder y conservarlo, escrito en 1513 para los Médici. Traducción de W. K. Marriott." },
    { title: "Crime and Punishment", authors: [A.dostoevsky, A.garnett], publisher: otra, style: "ink", pages: 560, year: 2019, original: "ru", ddc: "891.733", cats: [novels], rating: [4.7, 380], lang: "en",
      descEn: "A poor student in St. Petersburg kills a pawnbroker to prove a theory, and cannot live with what he has done. Constance Garnett's translation.", descEs: "Un estudiante pobre de San Petersburgo mata a una prestamista para probar una teoría, y no puede vivir con lo que ha hecho. Traducción de Constance Garnett." },
    { title: "La República", authors: [A.plato, A.azcarate], publisher: mare, style: "ink", pages: 398, year: 2026, original: "grc", ddc: "321.07", cats: [philosophy], rating: [4.4, 57],
      descEn: "Plato's Republic in Spanish, in Patricio de Azcárate's 1872 translation.", descEs: "La República de Platón en la traducción de Patricio de Azcárate (1872).",
      back: "Sócrates y sus amigos pasan una larga noche preguntándose qué es la justicia." },
  ];

  const editionsBySlug: Record<string, { id: string; workId: string }> = {};
  const addBook = async (b: BookSeed) => {
    const [w] = await db
      .insert(s.works)
      .values({ title: b.title, originalLanguage: b.original, descriptionEn: b.descEn, descriptionEs: b.descEs, subjects: b.cats.map((c) => c.slug) })
      .returning();
    await db.insert(s.workAuthors).values(
      b.authors.map((a, i) => ({ workId: w!.id, authorId: a.id, role: translators.has(a) ? ("translator" as const) : ("author" as const), position: i })),
    );
    await db.insert(s.workCategories).values(b.cats.map((c) => ({ workId: w!.id, categoryId: c.id })));
    const slug = slugify(b.title);
    const es = editionsEs[slug] ?? {};
    const authorNames = b.authors.map((a) => [a.name, a.nameEs].filter(Boolean).join(" ")).join(" ");
    const isbn = nextIsbn();
    const [e] = await db
      .insert(s.editions)
      .values({
        workId: w!.id,
        publisherId: b.publisher.id,
        isbn13: isbn,
        slug,
        title: b.title,
        titleEs: es.title,
        language: b.lang ?? "es",
        format: b.format ?? "paperback",
        pages: b.pages,
        publishedOn: b.published ?? `${b.year}-0${1 + Math.floor(rnd() * 9)}-15`,
        coverStyle: b.style,
        coverFrontUrl: coverFor(slug),
        backCoverText: b.back ?? (b.lang === "en" ? b.descEn : b.descEs),
        backCoverQuote: b.quote,
        backCoverTextEs: b.lang === "en" ? (es.back ?? (b.back ? null : b.descEs)) : null,
        backCoverQuoteEs: es.quote,
        classification: `${b.ddc} ${b.authors[0]!.name.split(" ").pop()!.slice(0, 3).toUpperCase()}`,
        ratingAvg: b.rating[0],
        ratingCount: b.rating[1],
        searchText: foldText(`${b.title} ${authorNames} ${b.publisher.name} ${isbn} ${es.title ?? ""}`),
      })
      .returning();
    editionsBySlug[slug] = { id: e!.id, workId: w!.id };
  };
  for (const b of books) await addBook(b);

  /* Listings: four offers for The Republic (the book page mockup), then a spread for the rest. */
  const republic = editionsBySlug["the-republic"]!;
  const L = async (editionId: string, sellerId: string, condition: "new" | "like_new" | "very_good" | "good" | "acceptable", price: number, extra: Partial<typeof s.listings.$inferInsert> = {}) =>
    (await db.insert(s.listings).values({ editionId, sellerId, condition, priceMinor: pesos(price), stock: condition === "new" ? 6 : 1, status: "active", ...extra }).returning())[0]!;

  await L(republic.id, S.lengua.id, "new", 58000, { handlingDays: 1 });
  await L(republic.id, S.tinta.id, "new", 84000, { signed: true, handlingDays: 2 });
  const valenRepublic = await L(republic.id, S.valen.id, "very_good", 39000, { hasMarginalia: true, handlingDays: 2 });
  await L(republic.id, S.relibros.id, "good", 31000, { handlingDays: 3, conditionNotes: "Light pencil marks", conditionNotesLanguage: "en", conditionNotesTranslated: conditionTranslations["Light pencil marks"] });

  const notedListings: string[] = [valenRepublic.id];
  for (const [slug, ed] of Object.entries(editionsBySlug)) {
    if (slug === "the-republic") continue;
    const base = 20000 + Math.round(rnd() * 45) * 1000;
    await L(ed.id, pick([S.lengua, S.tinta, S.mareDirect]).id, "new", base, { handlingDays: 1 + Math.floor(rnd() * 2) });
    if (rnd() > 0.3) {
      const used = await L(ed.id, pick([S.valen, S.relibros, S.pacho]).id, pick(["like_new", "very_good", "good", "acceptable"] as const), Math.round(base * (0.45 + rnd() * 0.25) / 100) * 100, { handlingDays: 2 + Math.floor(rnd() * 2) });
      if (rnd() > 0.5) notedListings.push(used.id);
    }
  }

  /* Christmas classics, with fixed offers (also added to existing sample catalogs by migration 0009). */
  const christmasBooks: BookSeed[] = [
    { title: "A Christmas Carol", authors: [A.dickens], publisher: vertice, style: "deep", pages: 144, year: 2026, published: "2026-10-20", original: "en", ddc: "823.8", cats: [novels], rating: [4.8, 312], lang: "en",
      descEn: "On Christmas Eve, the miser Ebenezer Scrooge is visited by the ghost of his old partner and then by three spirits. By morning he is another man. Dickens's 1843 tale.", descEs: "En Nochebuena, el avaro Ebenezer Scrooge recibe la visita del fantasma de su antiguo socio y luego la de tres espíritus. Al amanecer es otro hombre. El cuento de Dickens de 1843.",
      back: "“I will honour Christmas in my heart, and try to keep it all the year.”" },
    { title: "Little Women", authors: [A.alcott], publisher: otra, style: "red", pages: 528, year: 2026, published: "2026-10-12", original: "en", ddc: "813.4", cats: [novels, children], rating: [4.6, 274], format: "hardcover", lang: "en",
      descEn: "Meg, Jo, Beth and Amy March grow up in Massachusetts while their father is away at war. It opens on a Christmas without presents. First published in 1868.", descEs: "Meg, Jo, Beth y Amy March crecen en Massachusetts mientras su padre está en la guerra. Empieza en una Navidad sin regalos. Publicada por primera vez en 1868.",
      back: "“Christmas won't be Christmas without any presents,” grumbled Jo, lying on the rug." },
    { title: "The Nutcracker", authors: [A.hoffmann], publisher: mare, style: "blue", pages: 112, year: 2026, published: "2026-10-05", original: "de", ddc: "833.6", cats: [children], rating: [4.5, 141], lang: "en",
      descEn: "On Christmas Eve, Marie's new nutcracker comes to life to fight the seven-headed Mouse King. The 1816 tale behind Tchaikovsky's ballet.", descEs: "En Nochebuena, el cascanueces nuevo de Marie cobra vida para luchar contra el Rey de los Ratones, el de las siete cabezas. El cuento de 1816 que inspiró el ballet de Chaikovski." },
  ];
  for (const b of christmasBooks) await addBook(b);
  await L(editionsBySlug["a-christmas-carol"]!.id, S.lengua.id, "new", 36000, { handlingDays: 1 });
  await L(editionsBySlug["a-christmas-carol"]!.id, S.valen.id, "very_good", 19800, { handlingDays: 2 });
  await L(editionsBySlug["little-women"]!.id, S.tinta.id, "new", 62000, { handlingDays: 1 });
  await L(editionsBySlug["the-nutcracker"]!.id, S.mareDirect.id, "new", 29000, { handlingDays: 1 });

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
        body: n < 2 ? pair[n]! : placeholderNote(n + 1).en,
        language: "en",
        bodyTranslated: n < 2 ? noteTranslations[pair[n]!]! : placeholderNote(n + 1).es,
        writtenYear: n % 2 === 0 ? 2019 : 2024,
        visibility: "public" as const,
        moderationStatus: "approved" as const,
      })),
    );
  }

  /* Reviews for The Republic */
  const reviewers = [
    { user: users[0]!, rating: 5, verifiedPurchase: true, boughtCondition: "used", helpfulCount: 41 },
    { user: users[1]!, rating: 4, verifiedPurchase: true, boughtCondition: "new", helpfulCount: 18 },
    { user: users[2]!, rating: 5, verifiedPurchase: false, boughtCondition: null, helpfulCount: 3 },
  ];
  await db.insert(s.reviews).values(
    reviewTranslations.map((r, i) => {
      const { user, ...rest } = reviewers[i]!;
      return { userId: user.id, editionId: republic.id, title: r.title, body: r.body, language: r.lang, titleTranslated: r.titleTo, bodyTranslated: r.bodyTo, ...rest };
    }),
  );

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
  const days = await db.insert(s.specialDays).values([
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
  const bookDay = days.find((d) => d.slug === "world-book-day");
  // Books for the home page's occasion panel; admins change them in /admin/occasions.
  const picks: Record<string, string[]> = {
    christmas: ["a-christmas-carol", "little-women", "the-nutcracker", "alice-s-adventures-in-wonderland", "pride-and-prejudice", "los-miserables"],
    "back-to-school-2027": ["maria", "don-quijote-de-la-mancha", "the-odyssey", "hamlet", "frankenstein", "the-republic"],
  };
  for (const [day, slugs] of Object.entries(picks)) {
    await db.insert(s.occasionPicks).values(slugs.map((slug, position) => ({ specialDayId: days.find((d) => d.slug === day)!.id, editionId: editionsBySlug[slug]!.id, position })));
  }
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

  if (bulk > 0) await bulkLoad(bulk, [mare.id, otra.id, vertice.id], Object.values(A).filter((a) => !translators.has(a)).map((a) => a.id), Object.values(S).map((x) => x.id), [novels.id, spanish.id, poetry.id, philosophy.id, drama.id, children.id]);

  await client.unsafe("REFRESH MATERIALIZED VIEW search_lexicon");
  await client.unsafe("ANALYZE");
  console.log(`Seeded ${books.length + christmasBooks.length} books${bulk ? ` + ${bulk} synthetic editions` : ""}.`);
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
