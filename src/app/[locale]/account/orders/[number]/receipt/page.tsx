import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReceiptSlip } from "@/components/reader/ReceiptSlip";
import { Button } from "@/components/ui/Button";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { appUrl } from "@/lib/payments/config";
import { receiptForOrder } from "@/lib/reader/receipts";
import { shareReceiptAction } from "../../../reader-actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Receipt");
  return { title: t("title"), robots: { index: false } };
}

export default function OwnReceiptPage({ params }: PageProps<"/[locale]/account/orders/[number]/receipt">) {
  return (
    <main className="mx-auto max-w-[860px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <OwnReceipt params={params} />
      </Suspense>
    </main>
  );
}

async function OwnReceipt({ params }: { params: PageProps<"/[locale]/account/orders/[number]/receipt">["params"] }) {
  const { number } = await params;
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: `/account/orders/${number}/receipt` } }, locale });
  const r = await receiptForOrder(session.user.id, number);
  if (!r) notFound();
  const t = await getTranslations("Receipt");
  const url = `${appUrl()}/${locale}/receipts/${r.token}`;
  return (
    <>
      <p className="mb-6 text-xs uppercase tracking-[0.16em] text-stamp print:hidden">
        <Link href={`/account/orders/${number}`}>{t("backToOrder")}</Link>
      </p>
      <ReceiptSlip r={r} />
      <section aria-labelledby="share-h" className="mx-auto mt-8 max-w-[520px] border border-dashed border-ink-blue p-5 text-sm print:hidden">
        <h2 id="share-h" className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("shareTitle")}</h2>
        <p className="mt-2">{t("shareLead")}</p>
        {r.shared && (
          <p className="mt-3 break-all">
            <a href={url}>{url}</a>
          </p>
        )}
        <form action={shareReceiptAction} className="mt-3">
          <input type="hidden" name="number" value={number} />
          <Button type="submit" name="intent" value={r.shared ? "private" : "share"} variant={r.shared ? "ghost" : "primary"}>
            {r.shared ? t("stopSharing") : t("share")}
          </Button>
        </form>
      </section>
    </>
  );
}
