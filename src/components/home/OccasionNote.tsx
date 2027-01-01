import { getFormatter, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { HomeOccasion } from "@/lib/catalog/home";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { mayArriveLate } from "@/lib/catalog/occasion-dates";

/** Says so when one of the occasion's books, ordered now, may reach this reader's city after the day. Render inside <Suspense>. */
export async function OccasionNote({ occasion, className }: { occasion: Pick<HomeOccasion, "date" | "offers">; className?: string }) {
  await connection(); // arrival estimates depend on the current time
  const { city } = await getDeliverTo();
  if (!mayArriveLate(occasion.offers, city, occasion.date, new Date())) return null;
  const t = await getTranslations("Home");
  const format = await getFormatter();
  const date = format.dateTime(new Date(`${occasion.date}T12:00:00Z`), { day: "numeric", month: "long", timeZone: "UTC" });
  return <p className={className}>{t("occasionLate", { date })}</p>;
}
