import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AddPickForm } from "@/components/admin/AddPickForm";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { bookSuggestions, getOccasionPicks, listOccasions } from "@/lib/admin/occasions";
import { inLocale } from "@/lib/catalog/localize";
import { changePickAction } from "../../actions";
import { adminOrExit } from "../../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("occasionsTab") };
}

export default function OccasionPage({ params }: PageProps<"/[locale]/admin/occasions/[slug]">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Occasion params={params} />
    </Suspense>
  );
}

async function Occasion({ params }: { params: PageProps<"/[locale]/admin/occasions/[slug]">["params"] }) {
  const { slug } = await params;
  await adminOrExit(`/admin/occasions/${slug}`);
  const day = (await listOccasions()).find((d) => d.slug === slug);
  if (!day) notFound();
  const [t, locale, picks, suggestions] = await Promise.all([getTranslations("Admin"), getLocale(), getOccasionPicks(day.id), bookSuggestions(day.id)]);
  return (
    <>
      <p className="text-sm"><Link href="/admin/occasions">← {t("occasionsTitle")}</Link></p>
      <h1 className="mt-2 text-[2rem] font-medium">{t("occasionHeading", { day: locale === "es" ? day.nameEs : day.nameEn })}</h1>
      <p className="mt-1 max-w-[70ch] text-sm">{t("occasionHelp")}</p>
      <AddPickForm
        key={picks.length}
        day={day.id}
        suggestions={suggestions.map((b) => ({ value: `${inLocale(locale, b.title, b.titleEs)} · ${b.isbn13}` }))}
      />
      {picks.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("occasionEmpty")}</p>
      ) : (
        <ol className="mt-6 border border-ink-blue bg-paper text-sm">
          {picks.map((p, i) => {
            const title = inLocale(locale, p.title, p.titleEs);
            return (
              <li key={p.editionId} className="flex flex-wrap items-center gap-3 border-t border-hairline p-3 first:border-t-0">
                <span className="w-6 text-right tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <Link href={`/books/${p.slug}`} className="font-semibold">{title}</Link>
                  <span className="block text-xs">{p.isbn13}{!p.forSale && ` · ${t("pickNotForSale")}`}</span>
                </span>
                <form action={changePickAction} className="flex gap-2">
                  <input type="hidden" name="day" value={day.id} />
                  <input type="hidden" name="edition" value={p.editionId} />
                  {i > 0 && <Button type="submit" name="change" value="up" variant="ghost" aria-label={t("pickUpFor", { title })}>↑</Button>}
                  <Button type="submit" name="change" value="remove" variant="ghost" aria-label={t("pickRemoveFor", { title })}>{t("pickRemove")}</Button>
                </form>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
