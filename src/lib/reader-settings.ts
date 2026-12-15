import { z } from "zod";

export const readerSettingsSchema = z.object({
  textScale: z.number().int().min(80).max(200),
  highContrast: z.boolean(),
  dyslexiaFont: z.boolean(),
  reduceMotion: z.boolean(),
});
export type ReaderSettings = z.infer<typeof readerSettingsSchema>;
export const defaultReaderSettings: ReaderSettings = { textScale: 100, highContrast: false, dyslexiaFont: false, reduceMotion: false };
