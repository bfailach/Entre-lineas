import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { listOccasions } from "@/lib/admin/occasions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("occasionsTab") };
}

export default function OccasionsPage() {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Occasions />
    </Suspense>
  );
}

async function Occasions() {
  await adminOrExit("/admin/occasions");
  const [t, locale, days] = await Promise.all([getTranslations("Admin"), getLocale(), listOccasions()]);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "UTC" });
  const date = (d: string) => fmt.format(new Date(`${d}T00:00:00Z`));
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("occasionsTitle")}</h1>
      <p className="mt-1 max-w-[70ch] text-sm">{t("occasionsLead")}</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {days.map((d) => (
          <li key={d.id} className="relative border border-ink-blue bg-paper p-4 text-sm">
            <h2 className="text-lg font-medium">
              <Link href={`/admin/occasions/${d.slug}`} className="no-underline after:absolute after:inset-0 hover:underline">
                {locale === "es" ? d.nameEs : d.nameEn}
              </Link>
            </h2>
            <p className="mt-1">{date(d.next)} · {t("picksCount", { count: d.picks })}</p>
            <p className="mt-1 text-xs">
              {d.live ? <b className="border border-ink-blue bg-sky px-2 py-0.5 text-deep">{t("occasionLive")}</b> : d.picks > 0 ? t("occasionFrom", { date: date(d.from) }) : t("occasionEmpty")}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
