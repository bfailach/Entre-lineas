/**
 * What the assistant needs from a language model, in the store's own terms.
 * The prompt, the tools and what they may read live in ../assistant.ts; an
 * adapter only translates one request and one answer. To change provider,
 * write another adapter and list it in ./config.ts and ./index.ts.
 */
export type ToolSpec = { name: string; description: string; /** JSON Schema of the input. */ schema: { type: "object"; properties: Record<string, unknown>; required: string[]; additionalProperties: false } };

export type ToolCall = { id: string; name: string; input: Record<string, unknown> };
export type ToolResult = { id: string; content: string; isError?: boolean };

export type ModelMessage =
  | { role: "user" | "assistant"; text: string }
  /** A turn that asked for tools. `native` is the adapter's own copy of it, sent back unchanged. */
  | { role: "assistant"; native: unknown }
  | { role: "tools"; results: ToolResult[] };

export type ModelTurn =
  | { kind: "reply"; text: string }
  | { kind: "tools"; calls: ToolCall[]; native: unknown }
  /** The model declined to answer. */
  | { kind: "declined" };

export interface ModelAdapter {
  /** One request. Throws when the service can't be reached or returns an error. */
  complete(request: { system: string; tools: ToolSpec[]; messages: ModelMessage[] }): Promise<ModelTurn>;
}
