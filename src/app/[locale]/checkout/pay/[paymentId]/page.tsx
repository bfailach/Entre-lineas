import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { db } from "@/db";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { testPaymentsAllowed } from "@/lib/payments";
import { completeTestPayment } from "../../actions";

export const metadata: Metadata = { robots: { index: false } };

/** Stand-in for a provider's hosted page, so checkout can be tried without keys. */
export default function TestPayPage({ params }: PageProps<"/[locale]/checkout/pay/[paymentId]">) {
  return (
    <main className="mx-auto max-w-[560px] px-4 pb-20 pt-12">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <Pay params={params} />
      </Suspense>
    </main>
  );
}

async function Pay({ params }: { params: PageProps<"/[locale]/checkout/pay/[paymentId]">["params"] }) {
  if (!testPaymentsAllowed()) notFound();
  const { paymentId } = await params;
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: "/sign-in", locale });
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) notFound();
  const [pay] = await db.execute<{ amount: number; currency: string; number: string; status: string }>(sql`
    SELECT p.amount_minor::float8 AS amount, p.currency, o.number, p.status::text AS status
    FROM payments p JOIN orders o ON o.id = p.order_id
    WHERE p.id = ${paymentId}::uuid AND o.user_id = ${session.user.id} AND p.provider = 'test'`);
  if (!pay) notFound();
  if (pay.status !== "pending") return redirect({ href: `/checkout/done/${pay.number}`, locale });
  const t = await getTranslations("TestPay");
  return (
    <section aria-labelledby="tp-h" className="border-2 border-dashed border-stamp bg-paper p-7">
      <p className="text-[0.6875rem] uppercase tracking-[0.14em] text-stamp">{t("badge")}</p>
      <h1 id="tp-h" className="mt-2 text-2xl font-medium">{t("title")}</h1>
      <p className="mt-3 text-sm">{t("lead")}</p>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <dt>{t("order")}</dt>
        <dd>{pay.number}</dd>
        <dt>{t("amount")}</dt>
        <dd className="text-lg text-ink-blue">{formatMoney(Number(pay.amount), pay.currency, locale)}</dd>
      </dl>
      <form action={completeTestPayment} className="mt-6 flex flex-wrap gap-3">
        <input type="hidden" name="paymentId" value={paymentId} />
        <Button type="submit" name="decision" value="approve">{t("approve")}</Button>
        <Button type="submit" name="decision" value="decline" variant="ghost">{t("decline")}</Button>
      </form>
    </section>
  );
}
