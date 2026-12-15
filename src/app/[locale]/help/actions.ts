"use server";
import { headers } from "next/headers";
import { actionLocale } from "@/lib/action-locale";
import { getSession } from "@/lib/auth/session";
import { respond, type BotResult } from "@/lib/support/bot";

/** One message to the reader assistant. */
export async function askAssistant(conversationId: string | null, text: string): Promise<BotResult | { error: "empty" }> {
  if (typeof text !== "string" || !text.trim()) return { error: "empty" };
  const [session, locale, h] = await Promise.all([getSession(), actionLocale(), headers()]);
  const clientKey = session?.user.id ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "anon";
  return respond({
    conversationId: typeof conversationId === "string" ? conversationId : null,
    text,
    userId: session?.user.id ?? null,
    locale,
    clientKey,
  });
}
