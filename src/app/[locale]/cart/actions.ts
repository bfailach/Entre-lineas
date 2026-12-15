"use server";
import { refresh } from "next/cache";
import { actionLocale } from "@/lib/action-locale";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { mergeGuestCart, setCartLine } from "@/lib/commerce/cart";

export type AddState = { status: "idle" | "added" | "error" };

async function userId() {
  const session = await getSession();
  if (session) await mergeGuestCart(session.user.id);
  return session?.user.id ?? null;
}

/** Add to cart from a book page. "Buy now" adds and goes straight to checkout. */
export async function addToCart(_prev: AddState, form: FormData): Promise<AddState> {
  const listingId = String(form.get("listingId") ?? "");
  const intent = form.get("intent");
  await setCartLine(await userId(), listingId, 1, "add");
  if (intent === "buy") redirect({ href: "/checkout", locale: await actionLocale() });
  refresh();
  return { status: "added" };
}

export async function updateCartLine(form: FormData) {
  const listingId = String(form.get("listingId") ?? "");
  const qty = Number(form.get("qty") ?? 0);
  await setCartLine(await userId(), listingId, Number.isFinite(qty) ? qty : 0, "set");
  refresh();
}

export async function removeCartLine(form: FormData) {
  await setCartLine(await userId(), String(form.get("listingId") ?? ""), 0, "set");
  refresh();
}

/** Called once after sign-in when a guest cart cookie is still around. */
export async function mergeCartNow() {
  await userId();
  refresh();
}
