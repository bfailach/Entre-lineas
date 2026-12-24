/**
 * Which service writes the assistant's replies.
 *
 * SUPPORT_AI_PROVIDER: "none" (rule-based answers only) or the name of an
 * adapter in this folder. When it is empty, an adapter is used if its key is
 * set, so a deployment that only has the key keeps working as before.
 */
export type AiProviderId = "anthropic";

const KEYS: Record<AiProviderId, string> = { anthropic: "ANTHROPIC_API_KEY" };

export function aiProvider(): AiProviderId | null {
  const chosen = (process.env.SUPPORT_AI_PROVIDER ?? "").trim().toLowerCase();
  const id = (chosen || Object.keys(KEYS).find((k) => process.env[KEYS[k as AiProviderId]])) as AiProviderId | undefined;
  return id && id in KEYS && process.env[KEYS[id]] ? id : null;
}

/** True when an external service writes the replies; otherwise the store's own rules do. */
export function aiEnabled(): boolean {
  return aiProvider() !== null;
}
