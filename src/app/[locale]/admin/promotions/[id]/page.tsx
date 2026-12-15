import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { getPromotion } from "@/lib/admin/promotions";
import { adminOrExit } from "../../gate";
import { PromotionEditor } from "../editor";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("editPromo") };
}

export default function EditPromotionPage({ params }: PageProps<"/[locale]/admin/promotions/[id]">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <EditPromotion params={params} />
    </Suspense>
  );
}

/** Bogotá calendar day of an instant; the end is exclusive, so step back one millisecond. */
const day = (ts: string, end = false) => new Date(Date.parse(ts) - 5 * 3_600_000 - (end ? 1 : 0)).toISOString().slice(0, 10);

async function EditPromotion({ params }: { params: PageProps<"/[locale]/admin/promotions/[id]">["params"] }) {
  const { id } = await params;
  await adminOrExit(`/admin/promotions/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await getPromotion(id);
  if (!p) notFound();
  const t = await getTranslations("Admin");
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-ink-blue"><Link href="/admin/promotions">{t("promotionsTab")}</Link></p>
      <h1 className="mt-1 text-[2rem] font-medium">{p.nameEn}</h1>
      <p className="mb-6 mt-1 text-sm">{t("promoUsage", { orders: p.ordersCount })}</p>
      <PromotionEditor
        initial={{
          id: p.id,
          nameEn: p.nameEn,
          nameEs: p.nameEs,
          bannerEn: p.bannerEn ?? "",
          bannerEs: p.bannerEs ?? "",
          startDate: day(p.startsAt),
          endDate: day(p.endsAt, true),
          discountType: p.discountType,
          discountValue: p.discountType === "fixed" ? p.discountValue / 100 : p.discountValue,
          scope: p.scope,
          scopeRef: p.scopeRef ?? "",
          specialDayId: p.specialDayId ?? "",
          stamp: Boolean(p.stampCode),
          hasStamp: Boolean(p.stampCode),
          active: p.active,
        }}
      />
    </>
  );
}
