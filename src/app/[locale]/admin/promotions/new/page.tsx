import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { specialDays } from "@/lib/admin/promotions";
import { suggestedWindow } from "@/lib/admin/special-days";
import { adminOrExit } from "../../gate";
import { PromotionEditor } from "../editor";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("newPromo") };
}

export default function NewPromotionPage({ searchParams }: PageProps<"/[locale]/admin/promotions/new">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <NewPromotion searchParams={searchParams} />
    </Suspense>
  );
}

async function NewPromotion({ searchParams }: { searchParams: PageProps<"/[locale]/admin/promotions/new">["searchParams"] }) {
  await adminOrExit("/admin/promotions/new");
  const t = await getTranslations("Admin");
  const { day } = await searchParams;
  const sd = typeof day === "string" ? (await specialDays()).find((d) => d.id === day) : undefined;
  const window = sd?.next ? suggestedWindow(sd.next) : null;
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-ink-blue"><Link href="/admin/promotions">{t("promotionsTab")}</Link></p>
      <h1 className="mb-6 mt-1 text-[2rem] font-medium">{sd ? t("newPromoFor", { day: sd.nameEn }) : t("newPromo")}</h1>
      <PromotionEditor
        initial={{
          nameEn: sd?.nameEn ?? "",
          nameEs: sd?.nameEs ?? "",
          bannerEn: "",
          bannerEs: "",
          startDate: window?.start ?? "",
          endDate: window?.end ?? "",
          discountType: "percent",
          discountValue: 15,
          scope: "all",
          scopeRef: "",
          specialDayId: sd?.id ?? "",
          stamp: true,
          hasStamp: false,
          active: true,
        }}
      />
    </>
  );
}
