import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReceiptSlip } from "@/components/reader/ReceiptSlip";
import { ButtonLink } from "@/components/ui/Button";
import { sharedReceipt } from "@/lib/reader/receipts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Receipt");
  return { title: t("sharedTitle"), robots: { index: false } };
}

/** A receipt its owner chose to share. Gone as soon as they stop sharing. */
export default function SharedReceiptPage({ params }: PageProps<"/[locale]/receipts/[token]">) {
  return (
    <main className="mx-auto max-w-[860px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Shared params={params} />
      </Suspense>
    </main>
  );
}

async function Shared({ params }: { params: PageProps<"/[locale]/receipts/[token]">["params"] }) {
  const { token } = await params;
  if (!/^[\w-]{20,40}$/.test(token)) notFound();
  const r = await sharedReceipt(token);
  if (!r) notFound();
  const t = await getTranslations("Receipt");
  return (
    <>
      <ReceiptSlip r={r} />
      <p className="mt-8 text-center">
        <ButtonLink href="/books">{t("startYours")}</ButtonLink>
      </p>
    </>
  );
}
