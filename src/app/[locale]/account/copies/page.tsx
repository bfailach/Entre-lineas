import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import { ButtonLink } from "@/components/ui/Button";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { ownedCopies } from "@/lib/reader/marginalia";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Copies");
  return { title: t("title"), robots: { index: false } };
}

export default function CopiesPage() {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <Copies />
      </Suspense>
    </main>
  );
}

async function Copies() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/account/copies" } }, locale });
  const t = await getTranslations("Copies");
  const copies = await ownedCopies(session.user.id);
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">
        <Link href="/account">{t("account")}</Link>
      </p>
      <h1 className="mt-1.5 border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      <p className="mt-3 max-w-prose text-sm">{t("lead")}</p>
      {copies.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-blue p-6 text-sm">
          <p>{t("none")}</p>
          <ButtonLink href={{ pathname: "/books", query: { notes: "1" } }} className="mt-4">{t("browseNoted")}</ButtonLink>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4">
          {copies.map((c) => (
            <li key={c.copyId} className="grid grid-cols-[56px_1fr] items-center gap-4 border border-ink-blue bg-card p-4">
              <Cover size="xs" title={c.title} style={c.coverStyle} imageUrl={c.coverFrontUrl} />
              <div className="text-sm">
                <Link href={`/account/copies/${c.copyId}`} className="font-semibold">{c.title}</Link>
                <p className="mt-1 text-xs">
                  {c.notes > 0 ? t("summary", { readers: c.readers, notes: c.notes }) : t("clean")}
                  {c.mine > 0 && ` · ${t("yours", { count: c.mine })}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
