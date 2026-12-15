import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { policiesText, type Locale } from "./policies";
import type { BotContext, BotReply } from "./rules";
import { findBooks, orderStatus, recentOrders, recommendBooks, type BotCard, type BotOrder } from "./tools";

/** The assistant uses Claude only when the store has an API key configured. */
export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const MODEL = process.env.SUPPORT_BOT_MODEL || "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 5;

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  // Short timeout and one retry: a reader is waiting, and the rule-based answer is the fallback.
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export type HistoryTurn = { role: "user" | "assistant"; text: string };

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "search_catalog",
    description:
      "Search the books for sale by title, author, publisher or ISBN. Tolerates typos. Returns up to 4 books with their lowest price in COP. Use it whenever the reader asks whether we have a book or names one.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "Title, author, publisher or ISBN, as the reader wrote it." } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "recommend_books",
    description:
      "Suggest up to 4 books for sale. With a topic (a genre or category such as poetry, essays, children, or a subject) it picks from that; without one it uses the signed-in reader's purchases, or the best-rated books.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { topic: { type: ["string", "null"], description: "Genre, category or subject in the reader's words, or null." } },
      required: ["topic"],
      additionalProperties: false,
    },
  },
  {
    name: "list_my_orders",
    description: "The signed-in reader's 5 most recent orders: number, status, date, titles. Fails when the reader isn't signed in.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "order_status",
    description:
      "Status of one of the signed-in reader's orders, with each package's seller, status, arrival window, carrier and tracking number. Order numbers look like EL-261215-K7Q2MX.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { order_number: { type: "string" } },
      required: ["order_number"],
      additionalProperties: false,
    },
  },
  {
    name: "request_human",
    description:
      "Flag this conversation for the support team, who reply by email. Use it when the reader asks for a person, for a return or refund that needs a decision, or for anything you can't resolve with the other tools.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { reason: { type: "string", description: "One sentence for the team." } },
      required: ["reason"],
      additionalProperties: false,
    },
  },
];

function systemPrompt(locale: Locale): string {
  const lang = locale === "es" ? "Spanish (Colombia)" : "English";
  return `You are the reader assistant of Entre líneas, an online marketplace in Colombia where bookshops, publishers and readers sell new and used books. Some used copies carry notes from earlier readers.

You help readers find books, suggest what to read, check their orders, and answer questions about shipping, returns, payments and the store, using only the store policies below and your tools. Reply in ${lang} unless the reader writes in another language. Keep replies short: two to four sentences, plain text, no Markdown headings or tables. Prices are in Colombian pesos (COP).

The books your tools return are shown to the reader as cards under your reply, with links, so name them briefly rather than repeating every detail. Never invent books, prices, order details or policies; if a tool returns nothing, say so. You can only see the orders of the reader you are talking to. If something needs a decision by the team (a refund, a damaged book, a problem with a seller), or the reader asks for a person, use request_human and tell them the team will reply by email.

# Store policies
${policiesText(locale)}`;
}

type Collected = { cards: BotCard[]; orders: BotOrder[]; handoff: boolean };

async function runTool(name: string, input: Record<string, unknown>, ctx: BotContext, out: Collected): Promise<{ content: string; isError?: boolean }> {
  const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string).trim() : "");
  switch (name) {
    case "search_catalog": {
      const q = str("query");
      if (!q) return { content: "query is required", isError: true };
      const books = await findBooks(q, 4);
      out.cards.push(...books);
      return { content: JSON.stringify(books.map(({ title, authors, priceMinor, hasUsed }) => ({ title, authors, from_cop: priceMinor === null ? null : priceMinor / 100, used_available: hasUsed }))) };
    }
    case "recommend_books": {
      const books = await recommendBooks(ctx.userId, str("topic") || null, 4);
      out.cards.push(...books);
      return { content: JSON.stringify(books.map(({ title, authors, priceMinor }) => ({ title, authors, from_cop: priceMinor === null ? null : priceMinor / 100 }))) };
    }
    case "list_my_orders": {
      if (!ctx.userId) return { content: "The reader is not signed in. Ask them to sign in to see their orders.", isError: true };
      const list = await recentOrders(ctx.userId, 5);
      return { content: JSON.stringify(list.map((o) => ({ number: o.number, status: o.status, placed: o.createdAt.slice(0, 10), titles: o.titles }))) };
    }
    case "order_status": {
      if (!ctx.userId) return { content: "The reader is not signed in. Ask them to sign in to see their orders.", isError: true };
      const o = await orderStatus(ctx.userId, str("order_number"));
      if (!o) return { content: "No order with that number on this reader's account.", isError: true };
      out.orders.push(o);
      return { content: JSON.stringify(o) };
    }
    case "request_human": {
      out.handoff = true;
      return { content: ctx.userId ? "Flagged. The team will reply by email to the address on the reader's account." : "Flagged, but the reader isn't signed in, so the team can't email them: ask them to sign in first." };
    }
    default:
      return { content: `Unknown tool ${name}`, isError: true };
  }
}

/**
 * Claude with the store's tools, in a short manual loop. Returns null when
 * Claude declines or the API fails, so the caller can answer with the rules.
 */
export async function claudeReply(history: HistoryTurn[], text: string, ctx: BotContext): Promise<BotReply | null> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.slice(-12).map((h) => ({ role: h.role, content: h.text })),
    { role: "user" as const, content: text },
  ];
  // The API wants the first message from the user; drop a leading greeting from the assistant.
  while (messages.length && messages[0].role !== "user") messages.shift();
  const out: Collected = { cards: [], orders: [], handoff: false };

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 2048, // short chat replies
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        cache_control: { type: "ephemeral" },
        system: systemPrompt(ctx.locale),
        tools: TOOLS,
        messages,
      });

      if (response.stop_reason === "refusal") return null;
      if (response.stop_reason !== "tool_use") {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        if (!reply) return null;
        return { text: reply, cards: dedupe(out.cards), orders: out.orders, handoff: out.handoff };
      }

      messages.push({ role: "assistant", content: response.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const r = await runTool(block.name, (block.input ?? {}) as Record<string, unknown>, ctx, out);
        results.push({ type: "tool_result", tool_use_id: block.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
      }
      messages.push({ role: "user", content: results });
    }
    return null;
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error(`[support bot] Claude API error ${err.status}: ${err.message}`);
    else console.error("[support bot]", err);
    return null;
  }
}

function dedupe(cards: BotCard[]): BotCard[] {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.slug) ? false : (seen.add(c.slug), true))).slice(0, 6);
}
