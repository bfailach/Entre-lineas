import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Stamp, stampLook } from "@/components/ui/Stamp";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { readerCard } from "@/lib/reader/stamps";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Card");
  return { title: t("title"), robots: { index: false } };
}

export default function CardPage() {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Card />
      </Suspense>
    </main>
  );
}

async function Card() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/account/card" } }, locale });
  const t = await getTranslations("Card");
  const card = await readerCard(session.user.id);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { month: "long", year: "numeric", timeZone: "America/Bogota" });
  const earned = card.stamps.filter((s) => s.earnedAt);
  const waiting = card.stamps.filter((s) => !s.earnedAt);
  const label = (s: (typeof card.stamps)[number]) => (locale === "es" ? s.labelEs : s.labelEn);
  const stats = [
    { label: t("books"), value: card.stats.books },
    { label: t("used"), value: card.stats.used },
    { label: t("withNotes"), value: card.stats.withNotes },
    { label: t("cities"), value: card.stats.cities },
  ];

  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">
        <Link href="/account">{t("account")}</Link>
      </p>
      <h1 className="mt-1.5 text-[2.25rem] font-medium">{t("title")}</h1>
      <p className="mt-1 max-w-prose text-sm">{t("lead")}</p>

      <section aria-label={t("cardLabel")} className="mt-8 max-w-[560px] border border-ink-blue bg-paper p-6 shadow-[8px_8px_0_rgb(31_63_168/0.15)]">
        <p className="flex justify-between text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
          <span>{t("cardTitle")}</span>
          <span>№ {String(card.cardNumber).padStart(4, "0")}</span>
        </p>
        <p className="mt-4 text-[1.75rem] text-ink-blue">{card.name}</p>
        <p className="text-xs">{t("since", { date: fmt.format(new Date(card.memberSince)) })}</p>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-dashed border-ink-blue pt-4 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">{s.label}</dt>
              <dd className="text-2xl">{s.value}</dd>
            </div>
          ))}
        </dl>
        <div aria-hidden="true" className="barcode mt-5 h-7" />
      </section>

      <section aria-labelledby="stamps-h" className="mt-12">
        <h2 id="stamps-h" className="text-xl font-medium">{t("stamps", { earned: earned.length, total: card.stamps.length })}</h2>
        {earned.length === 0 && <p className="mt-2 text-sm">{t("noneYet")}</p>}
        <ul className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4">
          {earned.map((s, i) => (
            <li key={s.id} className="flex flex-col items-center gap-2 text-center text-xs">
              <Stamp rotate={i % 2 ? 6 : -6} size={104} {...stampLook(s.code, s.kind)} ring={`${fmt.format(new Date(s.earnedAt!)).toUpperCase()} ✦ ENTRE LÍNEAS ✦`}>{label(s)}</Stamp>
              <span>{t("earnedOn", { date: fmt.format(new Date(s.earnedAt!)) })}</span>
            </li>
          ))}
          {waiting.map((s) => (
            <li key={s.id} className="flex flex-col items-center gap-2 text-center text-xs">
              <Stamp dashed size={104} {...stampLook(s.code, s.kind)}>{label(s)}</Stamp>
              <span>{t.has(`how.${s.code}` as "how.WELCOME-26") ? t(`how.${s.code}` as "how.WELCOME-26") : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
