import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { aiEnabled } from "./ai";
import { modelReply, type HistoryTurn } from "./assistant";
import type { Locale } from "./policies";
import { ruleReply, tooManyReply, type BotReply } from "./rules";

export const MAX_MESSAGE_LENGTH = 600;
export const MAX_TURNS = 30;

export type StoredMessage = { role: "user" | "assistant"; at: string } & BotReply;
export type BotResult = { conversationId: string; reply: BotReply; limited?: "turns" | "rate" };

/* A small per-address limit, per server process, so a script can't run up the AI bill. */
const WINDOW_MS = 10 * 60_000;
const PER_WINDOW = 20;
/** Past this many messages in the window nothing is answered or stored, with or without AI. */
const HARD_LIMIT = 100;
const hits = new Map<string, number[]>();
export function allow(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_WINDOW) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}

/**
 * The same limit kept in the database, so it holds across server instances
 * (on Vercel every cold start has its own memory). Uses the rate_limits table
 * that sign-in limits live in, under a "bot:" key.
 */
export async function countShared(key: string, now = Date.now()): Promise<number> {
  const k = `bot:${key}`;
  const [row] = await db.execute<{ count: number }>(sql`
    INSERT INTO rate_limits (id, key, count, last_request) VALUES (gen_random_uuid()::text, ${k}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.last_request < ${now - WINDOW_MS} THEN 1 ELSE rate_limits.count + 1 END,
      last_request = CASE WHEN rate_limits.last_request < ${now - WINDOW_MS} THEN ${now} ELSE rate_limits.last_request END
    RETURNING count`);
  return Number(row?.count ?? 0);
}

/**
 * One turn with the reader assistant: stores the question and the answer on
 * the conversation (creating it on the first message) and returns the answer.
 */
export async function respond(opts: {
  conversationId: string | null;
  text: string;
  userId: string | null;
  locale: Locale;
  clientKey: string;
}): Promise<BotResult> {
  const text = opts.text.trim().slice(0, MAX_MESSAGE_LENGTH);
  const ctx = { userId: opts.userId, locale: opts.locale };

  const recent = await countShared(opts.clientKey);
  if (recent > HARD_LIMIT) return { conversationId: opts.conversationId ?? "", reply: await tooManyReply(opts.locale), limited: "rate" };

  let conv: { id: string; user_id: string | null; messages: StoredMessage[] } | undefined;
  if (opts.conversationId && /^[0-9a-f-]{36}$/i.test(opts.conversationId)) {
    [conv] = await db.execute<{ id: string; user_id: string | null; messages: StoredMessage[] }>(sql`
      SELECT id, user_id, messages FROM bot_conversations WHERE id = ${opts.conversationId}`);
    // Someone else's conversation, or one from before signing out: start afresh.
    if (conv && conv.user_id && conv.user_id !== opts.userId) conv = undefined;
  }
  if (!conv) {
    [conv] = await db.execute<{ id: string; user_id: string | null; messages: StoredMessage[] }>(sql`
      INSERT INTO bot_conversations (user_id, locale) VALUES (${opts.userId}, ${opts.locale}) RETURNING id, user_id, messages`);
  }

  const turns = conv.messages.filter((m) => m.role === "user").length;
  let reply: BotReply;
  let limited: BotResult["limited"];
  if (turns >= MAX_TURNS) {
    limited = "turns";
    reply = await ruleReply("", ctx, { kind: "human" });
  } else if (aiEnabled() && !(allow(opts.clientKey) && recent <= PER_WINDOW)) {
    limited = "rate";
    reply = await ruleReply(text, ctx);
  } else {
    const history: HistoryTurn[] = conv.messages.map((m) => ({ role: m.role, text: m.text }));
    reply = (aiEnabled() ? await modelReply(history, text, ctx) : null) ?? (await ruleReply(text, ctx));
  }

  const now = new Date().toISOString();
  const added: StoredMessage[] = [
    { role: "user", text, at: now },
    { role: "assistant", at: now, ...reply },
  ];
  await db.execute(sql`
    UPDATE bot_conversations
    SET messages = messages || ${JSON.stringify(added)}::jsonb,
      user_id = COALESCE(user_id, ${opts.userId}),
      handed_off = handed_off OR ${Boolean(reply.handoff)},
      locale = ${opts.locale},
      updated_at = now()
    WHERE id = ${conv.id}`);

  return { conversationId: conv.id, reply, limited };
}

export type HandoffRow = { id: string; email: string | null; name: string | null; locale: string; updatedAt: string; lastQuestion: string | null; turns: number; messages: StoredMessage[] };

/** Conversations where a reader asked for a person, newest first, for the admin panel. */
export async function handedOffConversations(limit = 50): Promise<HandoffRow[]> {
  const rows = await db.execute<{ id: string; email: string | null; name: string | null; locale: string; updated_at: string; last_question: string | null; turns: number; messages: StoredMessage[] }>(sql`
    SELECT b.id, u.email, u.name, b.locale, b.updated_at::text AS updated_at, b.messages,
      (SELECT m->>'text' FROM jsonb_array_elements(b.messages) WITH ORDINALITY AS x(m, i)
        WHERE m->>'role' = 'user' AND m->>'text' <> '' ORDER BY i DESC LIMIT 1) AS last_question,
      (SELECT count(*) FROM jsonb_array_elements(b.messages) m WHERE m->>'role' = 'user')::int AS turns
    FROM bot_conversations b LEFT JOIN users u ON u.id = b.user_id
    WHERE b.handed_off
    ORDER BY b.updated_at DESC LIMIT ${limit}`);
  return rows.map((r) => ({ id: r.id, email: r.email, name: r.name, locale: r.locale, updatedAt: r.updated_at, lastQuestion: r.last_question, turns: r.turns, messages: r.messages }));
}

/** An admin has answered the reader by email: take the conversation off the list. */
export async function markAnswered(adminId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const done = await tx.execute(sql`UPDATE bot_conversations SET handed_off = false, updated_at = now() WHERE id = ${id} AND handed_off RETURNING id`);
    if (done.length === 0) return;
    await tx.execute(sql`INSERT INTO audit_log (actor_user_id, actor_role, action, subject_type, subject_id, metadata)
      VALUES (${adminId}, 'admin', 'support.answered', 'bot_conversation', ${id}, '{}'::jsonb)`);
  });
}
