import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SellTabs } from "@/components/commerce/SellTabs";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Sell");
  return { title: { template: `%s · ${t("panel")}`, default: t("panel") }, robots: { index: false } };
}

export default async function SellLayout({ children }: LayoutProps<"/[locale]/sell">) {
  const t = await getTranslations("Sell");
  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-8">
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("panel")}</p>
      <Suspense fallback={<div className="mt-3 h-8 border-b border-ink-blue" />}>
        <SellTabs
          label={t("panel")}
          tabs={[
            { href: "/sell", label: t("ordersTab") },
            { href: "/sell/listings", label: t("listingsTab") },
            { href: "/sell/payouts", label: t("payoutsTab") },
          ]}
        />
      </Suspense>
      <main className="pt-6">{children}</main>
    </div>
  );
}
