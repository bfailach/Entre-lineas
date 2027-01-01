"use server";
import { redirect as nextRedirect } from "next/navigation";
import { actionLocale } from "@/lib/action-locale";
import { z } from "zod";
import { db } from "@/db";
import { addresses, auditLog, payments } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { afterOrderChange } from "@/lib/commerce/after-commit";
import { mergeGuestCart } from "@/lib/commerce/cart";
import { rememberPlace, savedPlaces } from "@/lib/commerce/deliver-to";
import { abandonOrder, CheckoutError, placeOrder, settlePayment } from "@/lib/commerce/orders";
import { encryptField } from "@/lib/crypto";
import { activeProvider, appUrl, startCheckout, testPaymentsAllowed } from "@/lib/payments";
import { eq, and, sql } from "drizzle-orm";

const addressSchema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  street: z.string().trim().min(5).max(200),
  city: z.string().trim().min(2).max(80),
  region: z.string().trim().max(80).optional().default(""),
  postalCode: z.string().trim().regex(/^\d{6}$/),
  phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/),
  label: z.string().trim().max(40).optional().default(""),
});

async function requireUser() {
  const session = await getSession();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next: "/checkout" } }, locale: await actionLocale() });
  return session!.user;
}

export async function saveAddress(form: FormData) {
  const user = await requireUser();
  const locale = await actionLocale();
  const account = form.get("from") === "account";
  const pathname = account ? "/account/addresses" : "/checkout";
  const parsed = addressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "form");
    redirect({ href: { pathname, query: account ? { error: field } : { new: "1", error: field } }, locale });
    return;
  }
  const a = parsed.data;
  const [{ count }] = await db.execute<{ count: number }>(sql`SELECT count(*)::int AS count FROM addresses WHERE user_id = ${user.id}`);
  if (count >= 10) {
    redirect({ href: { pathname, query: { error: "tooMany" } }, locale });
    return;
  }
  const [row] = await db
    .insert(addresses)
    .values({
      userId: user.id,
      label: a.label || null,
      recipientName: a.recipientName,
      streetCiphertext: encryptField(a.street),
      phoneCiphertext: encryptField(a.phone),
      city: a.city,
      region: a.region || null,
      postalCode: a.postalCode,
      isDefault: count === 0,
    })
    .returning({ id: addresses.id });
  await db.insert(auditLog).values({ actorUserId: user.id, action: "address.create", subjectType: "address", subjectId: row.id });
  await rememberPlace(row.id);
  redirect({ href: pathname, locale });
}

/** "Deliver here" at checkout: the same choice as the header's "Deliver to". */
export async function chooseAddress(form: FormData) {
  const user = await requireUser();
  const id = String(form.get("address") ?? "");
  if ((await savedPlaces(user.id)).some((a) => a.id === id)) await rememberPlace(id);
  redirect({ href: "/checkout", locale: await actionLocale() });
}

const METHODS = ["card", "pse", "nequi"] as const;

export async function placeOrderAction(form: FormData) {
  const user = await requireUser();
  const locale = await actionLocale();
  await mergeGuestCart(user.id);
  const addressId = String(form.get("addressId") ?? "");
  const method = METHODS.find((m) => m === form.get("method")) ?? "card";
  const expected = Number(form.get("expectedTotal"));
  const back = (error: string) => redirect({ href: { pathname: "/checkout", query: { error } }, locale });

  const own = z.uuid().safeParse(addressId).success
    ? await db.query.addresses.findFirst({ where: and(eq(addresses.id, addressId), eq(addresses.userId, user.id)) })
    : undefined;
  if (!own) return back("address");
  await rememberPlace(addressId); // coming back with an error keeps this address

  const provider = activeProvider();
  let placed;
  try {
    placed = await placeOrder({ userId: user.id, addressId, provider, method, locale, expectedTotalMinor: expected });
  } catch (err) {
    if (err instanceof CheckoutError) return back(err.code);
    throw err;
  }
  afterOrderChange();

  let session;
  try {
    session = await startCheckout(provider, {
      paymentId: placed.paymentId,
      orderNumber: placed.orderNumber,
      amountMinor: placed.quote.totalMinor,
      currency: placed.quote.currency,
      buyerEmail: user.email,
      locale,
      returnUrl: `${appUrl()}/${locale}/checkout/done/${placed.orderNumber}`,
      notifyUrl: `${appUrl()}/api/webhooks/${provider}`,
      title: `Entre líneas ${placed.orderNumber}`,
    });
  } catch (err) {
    console.error("[checkout] payment page unavailable", err);
    await abandonOrder(user.id, placed.orderId);
    afterOrderChange();
    return back("provider");
  }
  if (session.providerRef) await db.update(payments).set({ providerRef: session.providerRef }).where(eq(payments.id, placed.paymentId));
  nextRedirect(session.redirectUrl);
}

/** The local test provider's "bank": approve or decline. Never available in production. */
export async function completeTestPayment(form: FormData) {
  if (!testPaymentsAllowed()) throw new Error("Test payments are disabled");
  const user = await requireUser();
  const locale = await actionLocale();
  const paymentId = String(form.get("paymentId") ?? "");
  if (!z.uuid().safeParse(paymentId).success) return redirect({ href: "/cart", locale });
  const decision = form.get("decision") === "approve" ? "approved" : "declined";
  const [pay] = await db.execute<{ id: string; amount: number; currency: string; number: string }>(sql`
    SELECT p.id, p.amount_minor::float8 AS amount, p.currency, o.number FROM payments p JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}::uuid AND o.user_id = ${user.id} AND p.provider = 'test'`);
  if (!pay) return redirect({ href: "/cart", locale });
  const result = await settlePayment({
    provider: "test",
    paymentId: pay.id,
    providerRef: `test_${pay.id.slice(0, 8)}`,
    status: decision,
    providerStatus: decision.toUpperCase(),
    amountMinor: Number(pay.amount),
    currency: pay.currency,
    method: "test",
    eventId: `${pay.id}:${decision}`,
  });
  if (result === "paid" || result === "cancelled") afterOrderChange();
  redirect({ href: `/checkout/done/${pay.number}`, locale });
}
