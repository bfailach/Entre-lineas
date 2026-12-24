import "server-only";
import { createTranslator } from "next-intl";
import { foldText } from "@/lib/text";
import { detectIntent, type Intent } from "./intents";
import { policy, type Locale } from "./policies";
import { findBooks, orderStatus, recentOrders, recommendBooks, type BotCard, type BotOrder } from "./tools";

export type BotLink = { href: string; label: string };
export type BotReply = {
  text: string;
  cards?: BotCard[];
  orders?: BotOrder[];
  links?: BotLink[];
  /** True when the reader asked for a person; the conversation is flagged for the team. */
  handoff?: boolean;
};
export type BotContext = { userId: string | null; locale: Locale };

async function translator(locale: Locale) {
  const messages = (await import(`../../../messages/${locale}.json`)).default;
  return createTranslator({ locale, messages, namespace: "Bot" });
}

/** For someone sending messages faster than a person would. */
export async function tooManyReply(locale: Locale): Promise<BotReply> {
  const t = await translator(locale);
  return { text: t("tooMany"), links: [{ href: "/help", label: t("helpTopics") }] };
}

const COST = /\b(how much|cost|costs|price|fee|free|cuanto|cuesta|cuestan|costo|precio|valor|gratis|cobran)\b/;

/** The two paragraphs of a help topic that best fit the question, in their original order. */
export function bestParagraphs(paragraphs: string[], question: string): string[] {
  const q = foldText(question);
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const wantsCost = COST.test(q);
  const scored = paragraphs.map((p, i) => {
    const f = foldText(p);
    let score = words.filter((w) => f.includes(w)).length;
    if (wantsCost && p.includes("$")) score += 3;
    return { i, score };
  });
  const top = [...scored].sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 2).map((x) => x.i).sort((a, b) => a - b);
  return top.map((i) => paragraphs[i]);
}

const ACTIVE = new Set(["pending_payment", "paid", "partially_shipped", "shipped"]);

/** Answers from the help topics, the catalog and the reader's own orders, with no AI involved. */
export async function ruleReply(text: string, ctx: BotContext, intent: Intent = detectIntent(text)): Promise<BotReply> {
  const t = await translator(ctx.locale);
  const help = (id: string): BotLink => ({ href: `/help#${id}`, label: t("moreOn", { topic: policy(id as never, ctx.locale).title }) });

  switch (intent.kind) {
    case "greeting":
      return { text: t("greeting") };
    case "thanks":
      return { text: t("thanks") };
    case "human":
      return ctx.userId ? { text: t("handoff"), handoff: true } : { text: t("handoffSignIn"), links: [{ href: "/sign-in?next=/help", label: t("signIn") }] };
    case "policy": {
      const p = policy(intent.id, ctx.locale);
      return { text: bestParagraphs(p.paragraphs, text).join("\n\n"), links: [help(intent.id)] };
    }
    case "order": {
      if (!ctx.userId) return { text: t("orderSignIn"), links: [{ href: "/sign-in?next=/help", label: t("signIn") }, help("shipping")] };
      if (intent.number) {
        const o = await orderStatus(ctx.userId, intent.number);
        if (!o) return { text: t("orderNotFound", { number: intent.number }), links: [{ href: "/account/orders", label: t("allOrders") }] };
        return { text: t("orderIs", { number: o.number, status: t(`status.${o.status}`) }), orders: [o], links: [{ href: `/account/orders/${o.number}`, label: t("orderDetails") }] };
      }
      const list = await recentOrders(ctx.userId, 5);
      if (list.length === 0) return { text: t("noOrders"), links: [{ href: "/books", label: t("browse") }] };
      const pick = list.find((o) => ACTIVE.has(o.status)) ?? list[0];
      const o = await orderStatus(ctx.userId, pick.number);
      if (!o) return { text: t("noOrders") };
      const others = list.length - 1;
      return {
        text: [t("orderIs", { number: o.number, status: t(`status.${o.status}`) }), others > 0 ? t("otherOrders", { count: others }) : ""].filter(Boolean).join(" "),
        orders: [o],
        links: [{ href: `/account/orders/${o.number}`, label: t("orderDetails") }, ...(others > 0 ? [{ href: "/account/orders", label: t("allOrders") }] : [])],
      };
    }
    case "recommend": {
      const cards = await recommendBooks(ctx.userId, intent.about, 4);
      if (cards.length === 0) return { text: t("nothingFound"), links: [{ href: "/books", label: t("browse") }] };
      return { text: ctx.userId && !intent.about ? t("picksForYou") : t("picks"), cards };
    }
    case "find": {
      const cards = await findBooks(intent.query, 4);
      if (cards.length === 0) return { text: t("notFound", { q: intent.query }), links: [{ href: `/books?q=${encodeURIComponent(intent.query)}`, label: t("searchCatalog") }] };
      return { text: t("found", { q: intent.query }), cards, links: [{ href: `/books?q=${encodeURIComponent(intent.query)}`, label: t("seeAll") }] };
    }
    case "unknown": {
      // A bare title or author is the most common thing people type.
      const cards = text.trim().length >= 3 && text.trim().split(/\s+/).length <= 6 ? await findBooks(text, 4) : [];
      if (cards.length) return { text: t("found", { q: text.trim() }), cards };
      return { text: t("fallback") };
    }
  }
}
