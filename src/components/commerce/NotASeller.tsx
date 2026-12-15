import { getTranslations } from "next-intl/server";

export async function NotASeller() {
  const t = await getTranslations("Sell");
  return (
    <section className="border border-dashed border-ink-blue p-8">
      <h1 className="text-2xl font-medium">{t("notSellerTitle")}</h1>
      <p className="mt-3 max-w-prose text-sm">{t("notSellerLead")}</p>
    </section>
  );
}
