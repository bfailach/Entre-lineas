import "server-only";
import { aiProvider } from "./config";
import type { ModelAdapter } from "./types";

export { aiEnabled } from "./config";
export type * from "./types";

/** The configured adapter, or null. Loaded on demand, so the store runs without any provider's SDK in memory. */
export async function modelAdapter(): Promise<ModelAdapter | null> {
  switch (aiProvider()) {
    case "anthropic":
      return (await import("./anthropic")).anthropicAdapter;
    case null:
      return null;
  }
}
