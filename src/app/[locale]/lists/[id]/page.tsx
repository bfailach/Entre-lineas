import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import { inLocale } from "@/lib/catalog/localize";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/money";
import { listItems } from "@/lib/reader/saved";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Saved");
  return { title: t("publicTitle"), robots: { index: false } };
}

/** A list its owner chose to share. Shows the owner's first name only. */
export default function PublicListPage({ params }: PageProps<"/[locale]/lists/[id]">) {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <PublicList params={params} />
      </Suspense>
    </main>
  );
}

async function PublicList({ params }: { params: PageProps<"/[locale]/lists/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await listItems(id, null);
  if (!data) notFound();
  const t = await getTranslations("Saved");
  const locale = await getLocale();
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("listBy", { name: data.ownerName })}</p>
      <h1 className="mt-1.5 border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{data.name === "Saved" ? t("defaultList") : data.name}</h1>
      <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4">
        {data.items.map((raw) => ({ ...raw, title: inLocale(locale, raw.title, raw.titleEs) })).map((b) => (
          <li key={b.editionId} className="relative text-xs">
            <Cover title={b.title} author={b.author ?? undefined} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
            <h2 className="mt-2.5 text-sm font-semibold">
              <Link href={`/books/${b.slug}`} className="no-underline after:absolute after:inset-0 hover:underline">{b.title}</Link>
            </h2>
            {b.author && <p>{b.author}</p>}
            {(b.minUsedMinor ?? b.minNewMinor) !== null && <p className="mt-1">{t("from", { price: formatMoney(Math.min(...[b.minNewMinor, b.minUsedMinor].filter((x): x is number => x !== null)), "COP", locale) })}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
