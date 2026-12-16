import type { Metadata } from "next";
import { localeAlternates } from "@/lib/seo";
import { useLocale, useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookShelf } from "@/components/book/BookCard";
import { Link } from "@/i18n/navigation";
import { getPublisherPage } from "@/lib/catalog/book";

type Data = NonNullable<Awaited<ReturnType<typeof getPublisherPage>>>;

export async function generateMetadata({ params }: PageProps<"/[locale]/publishers/[slug]">): Promise<Metadata> {
  const { slug, locale } = await params;
  const data = await getPublisherPage(slug);
  return data ? { title: data.publisher.name, alternates: localeAlternates(locale, `/publishers/${slug}`) } : {};
}

export default function PublisherPage({ params }: PageProps<"/[locale]/publishers/[slug]">) {
  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-20 pt-6 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse bg-paper" />}>
        <Loader params={params} />
      </Suspense>
    </main>
  );
}

async function Loader({ params }: { params: PageProps<"/[locale]/publishers/[slug]">["params"] }) {
  const data = await getPublisherPage((await params).slug);
  if (!data) notFound();
  return <PublisherView data={data} />;
}

function PublisherView({ data: { publisher: author, books } }: { data: Data }) {
  const t = useTranslations("Publisher");
  const tc = useTranslations("Common");
  const locale = useLocale();
  const bio = locale === "es" ? author.aboutEs : author.aboutEn;
  return (
    <>
      <nav aria-label={tc("breadcrumb")} className="text-xs tracking-[0.08em]">
        <Link href="/">{tc("home")}</Link> / <span className="text-ink">{author.name}</span>
      </nav>
      <header className="mt-5 grid gap-6 border-b-2 border-ink-blue pb-8 md:grid-cols-[auto_1fr] md:items-end">
        <div aria-hidden="true" className="halftone flex size-32 items-center justify-center bg-ink-blue text-4xl text-paper">
          {author.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </div>
        <div>
          <h1 className="text-[2.75rem] font-medium leading-none">{author.name}</h1>
          <p className="mt-2 text-xs uppercase tracking-[0.14em]">
            {author.city}
            {author.sellerId && ` · ${t("sellsDirect")}`}
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink">{bio}</p>
        </div>
      </header>
      <section aria-labelledby="ab" className="mt-10">
        <h2 id="ab" className="mb-5 text-[1.625rem] font-medium">{t("books", { name: author.name })}</h2>
        <BookShelf books={books} />
      </section>
    </>
  );
}
