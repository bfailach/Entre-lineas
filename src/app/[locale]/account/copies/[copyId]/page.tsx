import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TranslatedFrom } from "@/components/book/TranslatedFrom";
import { NoteForm } from "@/components/reader/NoteForm";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { inReadersLanguage } from "@/lib/catalog/localize";
import { copyNotes, type CopyNote } from "@/lib/reader/marginalia";
import { deleteNoteAction } from "../../reader-actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Copies");
  return { title: t("copyTitle"), robots: { index: false } };
}

export default function CopyPage({ params }: PageProps<"/[locale]/account/copies/[copyId]">) {
  return (
    <main className="mx-auto max-w-[860px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <Copy params={params} />
      </Suspense>
    </main>
  );
}

async function Copy({ params }: { params: PageProps<"/[locale]/account/copies/[copyId]">["params"] }) {
  const { copyId } = await params;
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: `/account/copies/${copyId}` } }, locale });
  if (!/^[0-9a-f-]{36}$/i.test(copyId)) notFound();
  const data = await copyNotes(session.user.id, copyId);
  if (!data) notFound();
  const t = await getTranslations("Copies");
  const tb = await getTranslations("Book");
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">
        <Link href="/account/copies">{t("title")}</Link>
      </p>
      <h1 className="mt-1.5 text-[2.25rem] font-medium">{t("yourCopyOf", { title: data.title })}</h1>
      <p className="mt-1 text-sm">
        <Link href={`/books/${data.slug}`}>{t("bookPage")}</Link>
      </p>
      <section aria-labelledby="notes-h" className="mt-8">
        <h2 id="notes-h" className="text-xl font-medium">{t("inTheMargins", { count: data.notes.length })}</h2>
        {data.notes.length === 0 && <p className="mt-2 text-sm">{t("noNotes")}</p>}
        <ol className="mt-4 grid gap-3">
          {data.notes.map((n) => (
            <li key={n.id} className={`border bg-paper px-4 py-3.5 text-[0.8125rem] leading-relaxed ${n.mine ? "border-2 border-ink-blue" : "border-ink-blue"}`}>
              <span className="text-[0.6875rem] uppercase tracking-[0.1em] text-ink-blue">
                {tb("noteMeta", { page: n.page ?? "—", reader: n.readerSeq, year: n.writtenYear ?? "" })}
                {n.mine && ` · ${t("you")}`}
                {n.status === "pending" && ` · ${t("awaitingReview")}`}
              </span>
              <NoteText locale={locale} note={n} />
              {n.mine && (
                <form action={deleteNoteAction} className="mt-1">
                  <input type="hidden" name="noteId" value={n.id} />
                  <button type="submit" className="min-h-11 text-[0.6875rem] uppercase tracking-[0.1em] text-stamp underline">{t("delete")}</button>
                </form>
              )}
            </li>
          ))}
        </ol>
      </section>
      <div className="mt-8">
        <NoteForm copyId={copyId} seq={data.nextSeq} />
      </div>
    </>
  );
}

function NoteText({ locale, note: n }: { locale: string; note: CopyNote }) {
  const note = inReadersLanguage(locale, n.language, n.body, n.bodyTranslated);
  return (
    <>
      <br />“{note.text}”
      {note.from && <TranslatedFrom from={note.from}>“{note.original}”</TranslatedFrom>}
    </>
  );
}
