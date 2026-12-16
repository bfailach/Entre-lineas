import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Stamp } from "@/components/ui/Stamp";
import { ButtonLink } from "@/components/ui/Button";
import { db } from "@/db";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { formatMoney } from "@/lib/money";
import { AutoRefresh } from "@/components/commerce/AutoRefresh";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Done");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Where providers send the buyer back. The status shown comes from our
 * database (set by verified webhooks), never from the return URL.
 */
export default function DonePage({ params }: PageProps<"/[locale]/checkout/done/[number]">) {
  return (
    <main className="mx-auto max-w-[720px] px-4 pb-20 pt-12">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <Done params={params} />
      </Suspense>
    </main>
  );
}

async function Done({ params }: { params: PageProps<"/[locale]/checkout/done/[number]">["params"] }) {
  const { number } = await params;
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: `/checkout/done/${number}` } }, locale });
  const [o] = await db.execute<{ status: string; total: number; currency: string }>(sql`
    SELECT status::text AS status, total_minor::float8 AS total, currency FROM orders WHERE number = ${number} AND user_id = ${session.user.id}`);
  if (!o) notFound();
  const t = await getTranslations("Done");
  const total = formatMoney(Number(o.total), o.currency, locale);
  const paid = ["paid", "partially_shipped", "shipped", "delivered"].includes(o.status);
  const pending = o.status === "pending_payment";

  return (
    <section aria-labelledby="done-h" className="border border-ink-blue bg-paper p-8 text-center">
      {paid && <Stamp tone="red" rotate={-8} size={112} mark="✓" ring={`${t("stamp")} ✦ ${number} ✦`} className="mx-auto">{t("stamp")}</Stamp>}
      <h1 id="done-h" className="mt-4 text-[2rem] font-medium">{paid ? t("paidTitle") : pending ? t("pendingTitle") : t("failedTitle")}</h1>
      <p className="mt-3 text-sm" role="status">
        {paid ? t("paidLead", { number, total }) : pending ? t("pendingLead", { number }) : t("failedLead", { number })}
      </p>
      {pending && <AutoRefresh seconds={5} />}
      {/* The header's cart count was rendered before checkout emptied the cart. */}
      {!pending && <AutoRefresh seconds={0.1} max={1} />}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {paid || pending ? (
          <ButtonLink href={`/account/orders/${number}`}>{t("viewOrder")}</ButtonLink>
        ) : (
          <ButtonLink href="/cart">{t("backToCart")}</ButtonLink>
        )}
        <ButtonLink href="/books" variant="ghost">{t("keepBrowsing")}</ButtonLink>
      </div>
    </section>
  );
}
