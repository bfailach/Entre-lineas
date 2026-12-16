/**
 * Translations of the sample reviews, margin notes and condition notes that the seed writes.
 * Keyed by the original text; the migration 0007_localized_reviews fills the same values on
 * databases seeded before these columns existed.
 */
export type SampleLang = "en" | "es";

export const reviewTranslations: { lang: SampleLang; title: string; body: string; titleTo: string; bodyTo: string }[] = [
  {
    lang: "en",
    title: "The notes made it better",
    body: "My copy came with two readers' notes. Reading their reactions next to mine felt like a book club across years.",
    titleTo: "Las notas lo hicieron mejor",
    bodyTo: "Mi ejemplar llegó con notas de dos lectores. Leer sus reacciones junto a las mías fue como un club de lectura a través de los años.",
  },
  {
    lang: "en",
    title: "Slow start, huge ending",
    body: "Book I takes patience. By the allegory of the cave I could not put it down.",
    titleTo: "Empieza lento, termina enorme",
    bodyTo: "El Libro I pide paciencia. Cuando llegué a la alegoría de la caverna ya no pude soltarlo.",
  },
  {
    lang: "es",
    title: "Mi favorito del año",
    body: "Lo leí en el colegio y ahora lo entiendo. La caverna sigue ahí.",
    titleTo: "My favorite of the year",
    bodyTo: "I read it in school and now I understand it. The cave is still there.",
  },
];

/** English margin notes and their Spanish translation. */
export const noteTranslations: Record<string, string> = {
  "This is the line that made me call my sister.": "Esta es la línea que me hizo llamar a mi hermana.",
  "Same. Five years later.": "Igual. Cinco años después.",
  "Underlined twice. Still true.": "Subrayado dos veces. Sigue siendo cierto.",
  "I disagree with Reader 1 here.": "Aquí no estoy de acuerdo con el Lector 1.",
  "Read this on a bus to Tunja.": "Leí esto en un bus a Tunja.",
  "So did I, but to Neiva.": "Yo también, pero a Neiva.",
};

/** The placeholder notes the seed writes ("Note 7"). */
export const placeholderNote = (n: number) => ({ en: `Note ${n}`, es: `Nota ${n}` });

/** English condition notes and their Spanish translation. */
export const conditionTranslations: Record<string, string> = {
  "Light pencil marks": "Marcas suaves de lápiz",
};
