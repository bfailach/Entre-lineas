/**
 * Spanish names for the sample classics: the titles and author names Spanish
 * readers know, and back-cover copy for the English-language editions.
 * The seed writes these into editions.title_es / back_cover_*_es and
 * authors.name_es; migration 0006 wrote the same values into databases that
 * were seeded before those columns existed.
 */
export const authorNamesEs: Record<string, string> = {
  plato: "Platón",
  homer: "Homero",
  "marcus-aurelius": "Marco Aurelio",
  "fyodor-dostoevsky": "Fiódor Dostoievski",
  "niccolo-machiavelli": "Nicolás Maquiavelo",
  "victor-hugo": "Víctor Hugo",
};

export type EditionEs = { title?: string; back?: string; quote?: string };

/** By edition slug. Spanish-language editions (María, Don Quijote…) need nothing. */
export const editionsEs: Record<string, EditionEs> = {
  "the-republic": {
    title: "La República",
    back: "Sócrates y sus amigos pasan una larga noche preguntándose qué es la justicia. Su respuesta es una ciudad construida con palabras, la alegoría de la caverna y una pregunta que todo lector todavía tiene que responder.",
    quote: "“El comienzo es la parte más importante de cualquier obra.” · Libro II",
  },
  frankenstein: {
    back: "“Cuidado, porque no tengo miedo y, por lo tanto, soy poderoso.”",
  },
  meditations: { title: "Meditaciones" },
  symposium: { title: "El banquete" },
  "the-odyssey": { title: "La Odisea" },
  "pride-and-prejudice": { title: "Orgullo y prejuicio" },
  "wuthering-heights": { title: "Cumbres borrascosas" },
  "moby-dick": { title: "Moby Dick", back: "Llamadme Ismael." },
  "the-great-gatsby": { title: "El gran Gatsby" },
  dracula: { title: "Drácula" },
  "alice-s-adventures-in-wonderland": { title: "Alicia en el país de las maravillas" },
  hamlet: { back: "Ser o no ser, esa es la cuestión." },
  "the-divine-comedy": { title: "La divina comedia" },
  "the-prince": { title: "El príncipe" },
  "crime-and-punishment": { title: "Crimen y castigo" },
  "a-christmas-carol": { title: "Canción de Navidad", back: "“Honraré la Navidad en mi corazón y procuraré conservarla todo el año.”" },
  "little-women": { title: "Mujercitas", back: "“La Navidad no será Navidad sin regalos”, refunfuñó Jo, tendida en la alfombra." },
  "the-nutcracker": { title: "El cascanueces" },
};
