import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Assistant } from "@/components/support/Assistant";
import { Link } from "@/i18n/navigation";
import { policies, type Locale } from "@/lib/support/policies";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/help">): Promise<Metadata> {
  const t = await getTranslations("Help");
  return { title: t("title"), alternates: localeAlternates((await params).locale, "/help") };
}

const ORDER = /^EL-\d{6}-[A-Z0-9]{4,8}$/i;

export default function HelpPage({ searchParams }: PageProps<"/[locale]/help">) {
  const t = useTranslations("Help");
  const tc = useTranslations("Common");
  const locale = useLocale() as Locale;
  const topics = policies(locale);

  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-20 pt-6 md:px-8">
      <nav aria-label={tc("breadcrumb")} className="text-xs tracking-[0.08em]">
        <Link href="/">{tc("home")}</Link> / <span className="text-ink">{t("title")}</span>
      </nav>
      <h1 className="mt-3 text-[2.125rem] font-medium">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink">{t("lead")}</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
        <Suspense fallback={<Assistant />}>
          <AssistantWithQuestion searchParams={searchParams} />
        </Suspense>

        <div>
          <nav aria-labelledby="topics-title" className="border border-ink-blue bg-paper p-4">
            <h2 id="topics-title" className="text-xs uppercase tracking-[0.14em]">
              {t("topics")}
            </h2>
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              {topics.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`}>{p.title}</a>
                </li>
              ))}
            </ul>
          </nav>
          {topics.map((p) => (
            <section key={p.id} id={p.id} aria-labelledby={`${p.id}-title`} className="mt-8 scroll-mt-6">
              <h2 id={`${p.id}-title`} className="text-xl font-medium">
                {p.title}
              </h2>
              {p.paragraphs.map((para, i) => (
                <p key={i} className="mt-2 text-[0.9375rem] leading-relaxed text-ink">
                  {para}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

async function AssistantWithQuestion({ searchParams }: { searchParams: PageProps<"/[locale]/help">["searchParams"] }) {
  const { order } = await searchParams;
  const t = await getTranslations("Bot");
  const number = typeof order === "string" && ORDER.test(order) ? order.toUpperCase() : null;
  return <Assistant initialQuestion={number ? t("askOrder", { number }) : ""} />;
}
