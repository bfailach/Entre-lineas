"use server";
import { refresh, revalidateTag, updateTag } from "next/cache";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { actionLocale } from "@/lib/action-locale";
import { isAdmin } from "@/lib/admin/guard";
import { decide } from "@/lib/admin/moderation";
import { addPick, changePick, pickChange, pickInput, type AddPickResult } from "@/lib/admin/occasions";
import { markFailed, markPaid, PayoutError, retryPayout } from "@/lib/admin/payouts";
import { PromotionError, promotionInput, savePromotion, setPromotionActive } from "@/lib/admin/promotions";
import { sellerTermsInput, setSellerStatus, setSellerTerms } from "@/lib/admin/sellers";
import { markRefunded } from "@/lib/admin/refunds";
import { getSession } from "@/lib/auth/session";
import { markAnswered } from "@/lib/support/bot";
import { deliverQueuedEmails } from "@/lib/email/outbox";
import { after } from "next/server";

/** Every admin action re-checks the role in the database. */
async function admin() {
  const session = await getSession();
  const locale = await actionLocale();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next: "/admin" } }, locale });
  if (!(await isAdmin(session!.user.id))) redirect({ href: "/", locale });
  return { id: session!.user.id, locale };
}

/* ── Promotions ── */

export type PromotionFormState = { status: "idle" } | { status: "error"; fields: Record<string, string>; values: Record<string, string>; at: number };

export async function savePromotionAction(_prev: PromotionFormState, form: FormData): Promise<PromotionFormState> {
  const { id: adminId, locale } = await admin();
  const id = String(form.get("id") ?? "");
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = promotionInput.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.code === "custom" ? issue.message : "invalid";
    return { status: "error", fields, values: raw, at: Date.now() };
  }
  let saved: string;
  try {
    saved = await savePromotion(adminId, parsed.data, z.uuid().safeParse(id).success ? id : undefined);
  } catch (err) {
    if (err instanceof PromotionError) return { status: "error", fields: { scopeRef: "scopeRefUnknown" }, values: raw, at: Date.now() };
    throw err;
  }
  // Prices change everywhere: drop the cached banner and catalog prices now.
  updateTag("promotions");
  updateTag("catalog");
  redirect({ href: { pathname: "/admin/promotions", query: { saved: saved } }, locale });
  return { status: "idle" };
}

export async function togglePromotionAction(form: FormData) {
  const { id: adminId } = await admin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  await setPromotionActive(adminId, id.data, form.get("to") === "on");
  updateTag("promotions");
  updateTag("catalog");
  refresh();
}

/* ── Occasions ── */

export type AddPickState = { status: "idle" } | { status: "error"; reason: Exclude<AddPickResult, "added">; book: string };

export async function addPickAction(_prev: AddPickState, form: FormData): Promise<AddPickState> {
  const { id: adminId } = await admin();
  const parsed = pickInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", reason: "notFound", book: String(form.get("book") ?? "").slice(0, 200) };
  const result = await addPick(adminId, parsed.data.day, parsed.data.book);
  if (result !== "added") return { status: "error", reason: result, book: parsed.data.book };
  updateTag("catalog");
  refresh();
  return { status: "idle" };
}

export async function changePickAction(form: FormData) {
  const { id: adminId } = await admin();
  const parsed = pickChange.safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  await changePick(adminId, parsed.data);
  updateTag("catalog");
  refresh();
}

/* ── Moderation ── */

const decisionInput = z.object({
  subjectType: z.enum(["review", "margin_note"]),
  subjectId: z.uuid(),
  decision: z.enum(["publish", "hide", "dismiss"]),
  note: z.string().max(500).optional().default(""),
});

export async function moderateAction(form: FormData) {
  const { id: adminId } = await admin();
  const parsed = decisionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const slug = await decide(adminId, parsed.data.subjectType, parsed.data.subjectId, parsed.data.decision, parsed.data.note);
  if (slug) revalidateTag(`book:${slug}`, { expire: 0 });
  refresh();
}

/* ── Payouts ── */

export async function payPayoutsAction(form: FormData) {
  const { id: adminId, locale } = await admin();
  const ids = form.getAll("payoutId").map(String).filter((v) => z.uuid().safeParse(v).success);
  const reference = String(form.get("reference") ?? "");
  if (ids.length === 0) redirect({ href: { pathname: "/admin/payouts", query: { error: "none" } }, locale });
  try {
    const r = await markPaid(adminId, ids, reference);
    after(() => deliverQueuedEmails().catch((e) => console.error("[payout email]", e)));
    redirect({ href: { pathname: "/admin/payouts", query: { paid: String(r.paid), sellers: String(r.sellers), amount: String(r.netMinor) } }, locale });
  } catch (err) {
    if (err instanceof PayoutError) redirect({ href: { pathname: "/admin/payouts", query: { error: err.code } }, locale });
    throw err;
  }
}

export async function payoutStatusAction(form: FormData) {
  const { id: adminId, locale } = await admin();
  const id = z.uuid().safeParse(form.get("payoutId"));
  if (!id.success) return;
  try {
    if (form.get("intent") === "retry") await retryPayout(adminId, id.data);
    else await markFailed(adminId, id.data, String(form.get("reason") ?? ""));
  } catch (err) {
    if (err instanceof PayoutError) redirect({ href: { pathname: "/admin/payouts", query: { error: err.code } }, locale });
    throw err;
  }
  refresh();
}

/** Records a refund made in the payment provider's dashboard. */
export async function refundDoneAction(form: FormData) {
  const { id: adminId, locale } = await admin();
  const id = z.uuid().safeParse(form.get("refundId"));
  if (!id.success) return;
  try {
    await markRefunded(adminId, id.data, String(form.get("reference") ?? ""));
  } catch (err) {
    if (err instanceof PayoutError) redirect({ href: { pathname: "/admin/payouts", query: { error: err.code } }, locale });
    throw err;
  }
  refresh();
}

/* ── Sellers ── */

export async function sellerStatusAction(form: FormData) {
  const { id: adminId } = await admin();
  const sellerId = z.uuid().safeParse(form.get("sellerId"));
  const action = z.enum(["verify", "reject", "suspend", "reinstate"]).safeParse(form.get("intent"));
  if (!sellerId.success || !action.success) return;
  const paused = await setSellerStatus(adminId, sellerId.data, action.data);
  if (paused) updateTag("catalog");
  refresh();
}

export async function sellerTermsAction(form: FormData) {
  const { id: adminId, locale } = await admin();
  const parsed = sellerTermsInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect({ href: { pathname: "/admin/sellers", query: { error: "terms" } }, locale });
  await setSellerTerms(adminId, parsed.data!);
  refresh();
}

/* ── Support ── */

export async function markAnsweredAction(form: FormData) {
  const { id: adminId } = await admin();
  const id = String(form.get("conversationId") ?? "");
  if (!z.uuid().safeParse(id).success) return;
  await markAnswered(adminId, id);
  refresh();
}
