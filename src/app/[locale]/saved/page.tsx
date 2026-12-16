import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import { inLocale } from "@/lib/catalog/localize";
import { PicksShelf } from "@/components/reader/PicksShelf";
import { Button, ButtonLink } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { appUrl } from "@/lib/payments/config";
import { formatMoney } from "@/lib/money";
import { alertsFor } from "@/lib/reader/alerts";
import { listItems, listsFor } from "@/lib/reader/saved";
import { createListAction, deleteAlertAction, itemAction, listSettingsAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Saved");
  return { title: t("title"), robots: { index: false } };
}

export default function SavedPage({ searchParams }: PageProps<"/[locale]/saved">) {
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Saved searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Saved({ searchParams }: { searchParams: PageProps<"/[locale]/saved">["searchParams"] }) {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/saved" } }, locale });
  const sp = await searchParams;
  const t = await getTranslations("Saved");
  const lists = await listsFor(session.user.id);
  const current = lists.find((l) => l.id === sp.list) ?? lists[0]!;
  const [data, alerts] = await Promise.all([listItems(current.id, session.user.id), alertsFor(session.user.id)]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  const name = (l: { name: string; isDefault: boolean }) => (l.isDefault ? t("defaultList") : l.name);

  return (
    <>
      <h1 className="border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside aria-labelledby="lists-h" className="grid content-start gap-4">
          <h2 id="lists-h" className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("lists")}</h2>
          <ul className="grid gap-1">
            {lists.map((l) => (
              <li key={l.id}>
                <Link
                  href={{ pathname: "/saved", query: { list: l.id } }}
                  aria-current={l.id === current.id ? "page" : undefined}
                  className={`flex min-h-11 items-center justify-between gap-2 border px-3 text-sm no-underline ${l.id === current.id ? "border-ink-blue bg-sky font-semibold text-deep" : "border-transparent"}`}
                >
                  <span>{name(l)}</span>
                  <span className="text-xs">{l.count}</span>
                </Link>
              </li>
            ))}
          </ul>
          <form action={createListAction} className="grid gap-2">
            <label htmlFor="new-list" className="sr-only">{t("newListName")}</label>
            <input id="new-list" name="name" required maxLength={60} placeholder={t("newListName")} className={inputClass} />
            <Button type="submit" variant="ghost">{t("createList")}</Button>
          </form>
        </aside>

        <section aria-labelledby="list-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="list-h" className="text-xl font-medium">{name(current)}</h2>
            <form action={listSettingsAction} className="flex flex-wrap gap-2">
              <input type="hidden" name="listId" value={current.id} />
              <Button type="submit" name="intent" value={current.isPublic ? "private" : "share"} variant="ghost">
                {current.isPublic ? t("stopSharing") : t("share")}
              </Button>
              {!current.isDefault && <Button type="submit" name="intent" value="delete" variant="ghost">{t("deleteList")}</Button>}
            </form>
          </div>
          {current.isPublic && (
            <p className="mt-2 text-xs">
              {t("sharedAt")} <a href={`${appUrl()}/${locale}/lists/${current.id}`}>{`${appUrl()}/${locale}/lists/${current.id}`}</a>
            </p>
          )}
          {!data || data.items.length === 0 ? (
            <div className="mt-5 border border-dashed border-ink-blue p-6 text-sm">
              <p>{t("emptyList")}</p>
              <ButtonLink href="/books" className="mt-4">{t("browse")}</ButtonLink>
            </div>
          ) : (
            <ul className="mt-5 grid gap-4">
              {data.items.map((raw) => ({ ...raw, title: inLocale(locale, raw.title, raw.titleEs) })).map((b) => (
                <li key={b.editionId} className="grid grid-cols-[64px_1fr] gap-4 border border-ink-blue bg-card p-4 sm:grid-cols-[64px_1fr_auto]">
                  <Cover size="xs" title={b.title} style={b.coverStyle} imageUrl={b.coverFrontUrl} />
                  <div className="min-w-0 text-sm">
                    <Link href={`/books/${b.slug}`} className="font-semibold">{b.title}</Link>
                    {b.author && <p className="text-xs">{b.author}</p>}
                    <p className="mt-1.5">
                      {b.minNewMinor === null && b.minUsedMinor === null ? (
                        <span className="text-stamp">{t("noneForSale")}</span>
                      ) : (
                        <>
                          {b.minNewMinor !== null && <span>{t("newFrom", { price: m(b.minNewMinor) })}</span>}
                          {b.minNewMinor !== null && b.minUsedMinor !== null && " · "}
                          {b.minUsedMinor !== null && <span>{t("usedFrom", { price: m(b.minUsedMinor) })}</span>}
                        </>
                      )}
                      {b.withNotes && <span className="text-ink-blue"> · ✎ {t("withNotes")}</span>}
                    </p>
                  </div>
                  <form action={itemAction} className="col-span-2 flex flex-wrap items-end gap-2 sm:col-span-1 sm:flex-col sm:items-stretch">
                    <input type="hidden" name="listId" value={current.id} />
                    <input type="hidden" name="editionId" value={b.editionId} />
                    {lists.length > 1 && (
                      <>
                        <label className="text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">
                          {t("moveTo")}
                          <select name="to" className={`${inputClass} mt-1`} aria-label={t("moveTitle", { title: b.title })}>
                            {lists.filter((l) => l.id !== current.id).map((l) => (
                              <option key={l.id} value={l.id}>{name(l)}</option>
                            ))}
                          </select>
                        </label>
                        <Button type="submit" name="intent" value="move" variant="ghost" aria-label={t("moveItem", { title: b.title })}>{t("move")}</Button>
                      </>
                    )}
                    <button type="submit" name="intent" value="remove" className="min-h-11 text-xs uppercase tracking-[0.1em] text-stamp underline" aria-label={t("removeTitle", { title: b.title })}>
                      {t("remove")}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <section aria-labelledby="alerts-h" className="mt-12">
            <h2 id="alerts-h" className="text-xl font-medium">{t("alertsTitle")}</h2>
            {alerts.length === 0 ? (
              <p className="mt-3 text-sm">{t("noAlerts")}</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {alerts.map((a) => (
                  <li key={a.editionId} className="flex flex-wrap items-center justify-between gap-3 border border-ink-blue bg-paper px-4 py-2 text-sm">
                    <span>
                      <Link href={`/books/${a.slug}`}>{a.title}</Link> · {a.maxPriceMinor ? t("under", { price: m(a.maxPriceMinor) }) : t("anyPrice")}
                      {!a.usedOk && ` · ${t("newOnly")}`}
                      {a.withMarginaliaOnly && ` · ${t("notesOnlyShort")}`}
                    </span>
                    <form action={deleteAlertAction}>
                      <input type="hidden" name="editionId" value={a.editionId} />
                      <button type="submit" className="min-h-11 text-xs uppercase tracking-[0.1em] text-stamp underline" aria-label={t("removeAlertFor", { title: a.title })}>
                        {t("removeAlert")}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>
      </div>
      <Suspense fallback={null}>
        <PicksShelf className="mt-16 border-t border-dashed border-ink-blue pt-8" />
      </Suspense>
    </>
  );
}
