import { sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { PromotionForm, type PromotionFormValues } from "@/components/admin/PromotionForm";
import { db } from "@/db";
import { overlapping, specialDays } from "@/lib/admin/promotions";

/** Shared by the new and edit pages: loads the pickers and renders the builder. */
export async function PromotionEditor({ initial }: { initial: PromotionFormValues }) {
  const [t, locale, days, cats, sellers] = await Promise.all([
    getTranslations("Admin"),
    getLocale(),
    specialDays(),
    db.execute<{ slug: string; name_en: string; name_es: string }>(sql`SELECT slug, name_en, name_es FROM categories ORDER BY position, name_en`),
    db.execute<{ id: string; name: string }>(sql`SELECT id, display_name AS name FROM sellers WHERE verification_status = 'verified' ORDER BY display_name`),
  ]);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "UTC" });
  const clashes = initial.startDate && initial.endDate
    ? await overlapping(`${initial.startDate}T05:00:00Z`, new Date(Date.parse(`${initial.endDate}T05:00:00Z`) + 86_400_000).toISOString(), initial.id)
    : [];
  return (
    <>
      {clashes.length > 0 && (
        <p role="note" className="mb-6 border-l-[3px] border-ink-blue bg-sky px-3 py-2 text-sm">
          {t("overlapNote", { names: clashes.map((c) => (locale === "es" ? c.name_es : c.name_en)).join(", ") })}
        </p>
      )}
      <PromotionForm
        initial={initial}
        days={days.map((d) => ({ value: d.id, label: `${locale === "es" ? d.nameEs : d.nameEn}${d.next ? ` · ${fmt.format(new Date(`${d.next}T00:00:00Z`))}` : ""}` }))}
        categories={cats.map((c) => ({ value: c.slug, label: locale === "es" ? c.name_es : c.name_en }))}
        sellers={sellers.map((s) => ({ value: s.id, label: s.name }))}
      />
    </>
  );
}
