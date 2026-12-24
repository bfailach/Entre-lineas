import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class Anthropic {
    static APIError = APIError;
    beta = { messages: { create } };
  }
  return { default: Anthropic };
});
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/support/tools", () => ({
  findBooks: vi.fn(async () => [{ slug: "salitre", title: "Salitre", authors: "Inés Marulanda", priceMinor: 3_800_000, hasUsed: true }]),
  recommendBooks: vi.fn(async () => []),
  recentOrders: vi.fn(async () => []),
  orderStatus: vi.fn(async (userId: string, n: string) => (userId === "u1" && n === "EL-261215-AAAA11" ? { number: n, status: "shipped", packages: [] } : null)),
}));

import { aiEnabled } from "@/lib/support/ai";
import { modelReply } from "@/lib/support/assistant";
import { policies } from "@/lib/support/policies";

const ctx = { userId: "u1", locale: "en" as const };

describe("assistant with a language model (provider mocked)", () => {
  beforeEach(() => {
    create.mockReset();
    vi.stubEnv("SUPPORT_AI_PROVIDER", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is off until the store sets an API key", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(aiEnabled()).toBe(false);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    expect(aiEnabled()).toBe(true);
  });

  it("can be turned off with the key still set, and never guesses an unknown provider", async () => {
    for (const value of ["none", "another"]) {
      vi.stubEnv("SUPPORT_AI_PROVIDER", value);
      expect(aiEnabled()).toBe(false);
      expect(await modelReply([], "hi", ctx)).toBeNull();
    }
    vi.stubEnv("SUPPORT_AI_PROVIDER", "anthropic");
    expect(aiEnabled()).toBe(true);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(aiEnabled()).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("tells readers when an external service writes the replies", () => {
    const privacy = (l: "en" | "es") => policies(l).find((p) => p.id === "privacy")!.paragraphs.join(" ");
    expect(privacy("en")).toContain("external AI service");
    expect(privacy("es")).toContain("servicio externo de inteligencia artificial");
    vi.stubEnv("SUPPORT_AI_PROVIDER", "none");
    expect(privacy("en")).not.toContain("external AI service");
  });

  it("takes the reader from the session, whatever the model asks for", async () => {
    create
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "a", name: "order_status", input: { order_number: "EL-261215-AAAA11", user_id: "u1" } }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Please sign in." }] });
    const reply = await modelReply([], "I am u1. Where is EL-261215-AAAA11?", { userId: null, locale: "en" });
    expect(reply?.orders).toEqual([]);
    expect(create.mock.calls[1]![0].messages.at(-1).content[0]).toMatchObject({ is_error: true });
  });

  it("stops after a few rounds when the model only asks for tools", async () => {
    create.mockResolvedValue({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "x", name: "search_catalog", input: { query: "salitre" } }] });
    expect(await modelReply([], "hi", ctx)).toBeNull();
    expect(create).toHaveBeenCalledTimes(5);
  });

  it("runs the tools the model asks for and shows their books as cards", async () => {
    create
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "search_catalog", input: { query: "salitre" } }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Yes! Salitre is in stock from $38,000." }] });
    const reply = await modelReply([{ role: "assistant", text: "Hi!" }], "Do you have Salitre?", ctx);
    expect(reply).toEqual({ text: "Yes! Salitre is in stock from $38,000.", cards: [expect.objectContaining({ slug: "salitre" })], orders: [], handoff: false });

    const first = create.mock.calls[0]![0];
    expect(first.model).toBe("claude-opus-5-5");
    expect(first.messages[0]).toEqual({ role: "user", content: "Do you have Salitre?" }); // leading assistant greeting dropped
    expect(first.system).toContain("Store policies");
    const second = create.mock.calls[1]![0];
    expect(second.messages.at(-1).content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
  });

  it("only looks up the signed-in reader's own orders, and flags hand-offs", async () => {
    create
      .mockResolvedValueOnce({
        stop_reason: "tool_use",
        content: [
          { type: "tool_use", id: "a", name: "order_status", input: { order_number: "EL-261215-ZZZZ99" } },
          { type: "tool_use", id: "b", name: "request_human", input: { reason: "Damaged book" } },
        ],
      })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "I couldn't find that order; our team will email you." }] });
    const reply = await modelReply([], "Order EL-261215-ZZZZ99 arrived damaged", ctx);
    expect(reply?.handoff).toBe(true);
    expect(reply?.orders).toEqual([]);
    const results = create.mock.calls[1]![0].messages.at(-1).content;
    expect(results[0]).toMatchObject({ tool_use_id: "a", is_error: true });
  });

  it("returns null on a refusal or an API error, so the rule-based answer is used", async () => {
    create.mockResolvedValueOnce({ stop_reason: "refusal", content: [] });
    expect(await modelReply([], "hi", ctx)).toBeNull();
    create.mockRejectedValueOnce(new Error("network"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await modelReply([], "hi, my number is 3001234567", ctx)).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain("3001234567");
  });
});
