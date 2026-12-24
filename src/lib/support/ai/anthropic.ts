import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModelAdapter } from "./types";

/** Adapter for Anthropic's Messages API. The only file that knows this provider. */
let client: Anthropic | null = null;
function api(): Anthropic {
  // Short timeout and one retry: a reader is waiting, and the rule-based answer is the fallback.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export const anthropicAdapter: ModelAdapter = {
  async complete({ system, tools, messages }) {
    const response = await api().beta.messages.create({
      model: process.env.SUPPORT_BOT_MODEL || "claude-opus-5-5",
      max_tokens: 2048, // short chat replies
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system,
      tools: tools.map((t) => ({ name: t.name, description: t.description, strict: true, input_schema: t.schema })),
      messages: messages.map((m): Anthropic.Beta.BetaMessageParam => {
        if (m.role === "tools") {
          return { role: "user", content: m.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })) };
        }
        return { role: m.role, content: "native" in m ? (m.native as Anthropic.Beta.BetaContentBlockParam[]) : m.text };
      }),
    });

    if (response.stop_reason === "refusal") return { kind: "declined" };
    if (response.stop_reason === "tool_use") {
      const calls = response.content.flatMap((b) => (b.type === "tool_use" ? [{ id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> }] : []));
      return { kind: "tools", calls, native: response.content };
    }
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    return { kind: "reply", text };
  },
};
