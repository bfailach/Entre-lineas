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

import { aiEnabled, claudeReply } from "@/lib/support/claude";

const ctx = { userId: "u1", locale: "en" as const };

describe("assistant with Claude (API mocked)", () => {
  beforeEach(() => create.mockReset());
  afterEach(() => vi.unstubAllEnvs());

  it("is off until the store sets an API key", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(aiEnabled()).toBe(false);
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test");
    expect(aiEnabled()).toBe(true);
  });

  it("runs the tools Claude asks for and shows their books as cards", async () => {
    create
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "search_catalog", input: { query: "salitre" } }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Yes! Salitre is in stock from $38,000." }] });
    const reply = await claudeReply([{ role: "assistant", text: "Hi!" }], "Do you have Salitre?", ctx);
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
    const reply = await claudeReply([], "Order EL-261215-ZZZZ99 arrived damaged", ctx);
    expect(reply?.handoff).toBe(true);
    expect(reply?.orders).toEqual([]);
    const results = create.mock.calls[1]![0].messages.at(-1).content;
    expect(results[0]).toMatchObject({ tool_use_id: "a", is_error: true });
  });

  it("returns null on a refusal or an API error, so the rule-based answer is used", async () => {
    create.mockResolvedValueOnce({ stop_reason: "refusal", content: [] });
    expect(await claudeReply([], "hi", ctx)).toBeNull();
    create.mockRejectedValueOnce(new Error("network"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await claudeReply([], "hi", ctx)).toBeNull();
  });
});
