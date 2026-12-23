import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SellTabs } from "@/components/commerce/SellTabs";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: { template: `%s · ${t("panel")}`, default: t("panel") }, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-8">
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("panel")}</p>
      <Suspense fallback={<div className="mt-3 h-8 border-b border-ink-blue" />}>
        <SellTabs
          root="/admin"
          label={t("panel")}
          tabs={[
            { href: "/admin", label: t("overviewTab") },
            { href: "/admin/promotions", label: t("promotionsTab") },
            { href: "/admin/occasions", label: t("occasionsTab") },
            { href: "/admin/moderation", label: t("moderationTab") },
            { href: "/admin/payouts", label: t("payoutsTab") },
            { href: "/admin/sellers", label: t("sellersTab") },
            { href: "/admin/support", label: t("supportTab") },
          ]}
        />
      </Suspense>
      <main className="pt-6">{children}</main>
    </div>
  );
}
