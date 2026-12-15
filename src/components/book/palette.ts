export type CoverStyle = "blue" | "red" | "sky" | "deep" | "ink";

export const coverColors: Record<CoverStyle, { bg: string; fg: string; dots: "light" | "dark" }> = {
  blue: { bg: "var(--color-ink-blue)", fg: "var(--color-paper)", dots: "light" },
  red: { bg: "var(--color-stamp)", fg: "var(--color-paper)", dots: "light" },
  sky: { bg: "var(--color-sky)", fg: "var(--color-deep)", dots: "dark" },
  deep: { bg: "var(--color-deep)", fg: "var(--color-paper)", dots: "light" },
  ink: { bg: "var(--color-ink)", fg: "var(--color-paper)", dots: "light" },
};
