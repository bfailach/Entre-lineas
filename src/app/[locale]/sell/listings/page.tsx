import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { NotASeller } from "@/components/commerce/NotASeller";
import { Button } from "@/components/ui/Button";
import { Checkbox, FieldError, inputClass, labelClass, TextField } from "@/components/ui/Field";
import { bookHref } from "@/lib/catalog/offer-pick";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { canEditListings, sellerContext, sellerListings } from "@/lib/commerce/seller";
import { fromMinor } from "@/lib/money";
import { createListingAction, updateListingAction } from "../actions";

export async function generateMetadata() {
  const t = await getTranslations("Sell");
  return { title: t("listingsTab") };
}

export default function ListingsPage({ searchParams }: PageProps<"/[locale]/sell/listings">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Listings searchParams={searchParams} />
    </Suspense>
  );
}

const ERRORS = ["invalid", "isbn", "unknownIsbn", "usedStock", "usedSold", "notVerified"] as const;

async function Listings({ searchParams }: { searchParams: PageProps<"/[locale]/sell/listings">["searchParams"] }) {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/sell/listings" } }, locale });
  const ctx = await sellerContext(session.user.id);
  if (!ctx) return <NotASeller />;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const t = await getTranslations("Sell");
  const tc = await getTranslations("Condition");
  const rows = await sellerListings(ctx.id, q);
  const editable = canEditListings(ctx.role);
  const error = ERRORS.find((e) => e === sp.error);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[2rem] font-medium">{t("listingsTitle")}</h1>
        <form role="search" method="get" className="flex gap-2">
          <label htmlFor="lq" className="sr-only">{t("searchListings")}</label>
          <input id="lq" name="q" type="search" defaultValue={q} placeholder={t("searchListings")} className={`${inputClass} w-64`} />
          <Button type="submit" variant="ghost">{t("search")}</Button>
        </form>
      </div>
      {error && <FieldError>{t(`error.${error}`)}</FieldError>}
      {sp.created === "1" && <p role="status" className="mt-4 border-l-[3px] border-ink-blue pl-2 text-sm text-ink-blue">{t("createdOk")}</p>}

      {editable && (
        <details open={sp.new === "1"} className="mt-6 border border-ink-blue bg-card">
          <summary className="cursor-pointer px-4 py-3 text-xs uppercase tracking-[0.12em] text-ink-blue">{t("newListing")}</summary>
          <form action={createListingAction} className="grid gap-4 border-t border-ink-blue p-4 sm:grid-cols-3">
            <input type="hidden" name="sellerId" value={ctx.id} />
            <TextField label="ISBN-13" name="isbn" required inputMode="numeric" hint={t("isbnHint")} className="sm:col-span-3" />
            <label className={labelClass}>
              {t("condition")}
              <select name="condition" className={`${inputClass} mt-1.5`} defaultValue="new">
                {(["new", "like_new", "very_good", "good", "acceptable"] as const).map((c) => (
                  <option key={c} value={c}>{tc(c)}</option>
                ))}
              </select>
            </label>
            <TextField label={t("pricePesos")} name="price" type="number" min={1000} step={100} required />
            <TextField label={t("stock")} name="stock" type="number" min={1} max={9999} defaultValue={1} required hint={t("usedOneCopy")} />
            <TextField label={t("handlingDays")} name="handlingDays" type="number" min={1} max={10} defaultValue={2} required />
            <TextField label={t("conditionNotes")} name="conditionNotes" maxLength={500} className="sm:col-span-2" />
            <Checkbox label={t("signed")} name="signed" />
            <Checkbox label={t("firstEdition")} name="firstEdition" />
            <div className="sm:col-span-3">
              <Button type="submit">{t("publish")}</Button>
            </div>
          </form>
        </details>
      )}

      {rows.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("noListings")}</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] border border-ink-blue bg-paper text-left text-sm">
            <caption className="sr-only">{t("listingsTitle")}</caption>
            <thead className="bg-sky text-[0.6875rem] uppercase tracking-[0.12em] text-deep">
              <tr>
                <th scope="col" className="p-2.5">{t("book")}</th>
                <th scope="col" className="p-2.5">{t("condition")}</th>
                <th scope="col" className="p-2.5">{t("pricePesos")}</th>
                <th scope="col" className="p-2.5">{t("stock")}</th>
                <th scope="col" className="p-2.5">{t("status")}</th>
                <th scope="col" className="p-2.5"><span className="sr-only">{t("save")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const formId = `l-${l.id}`;
                return (
                  <tr key={`${l.id}:${l.stock}`} className="border-t border-hairline align-top">
                    <th scope="row" className="p-2.5 font-normal">
                      <Link href={bookHref(l.slug, null, l.id)}>{l.title}</Link>
                      <span className="block text-xs">{l.isbn13}</span>
                    </th>
                    <td className="p-2.5">{tc(l.condition as "new")}</td>
                    <td className="p-2.5">
                      <input form={formId} name="price" type="number" min={1000} step={100} defaultValue={fromMinor(l.priceMinor)} disabled={!editable} aria-label={t("priceFor", { title: l.title })} className={`${inputClass} w-32`} />
                    </td>
                    <td className="p-2.5">
                      <input form={formId} name="stock" type="number" min={0} max={l.condition === "new" ? 9999 : 1} defaultValue={l.stock} disabled={!editable} aria-label={t("stockFor", { title: l.title })} className={`${inputClass} w-20`} />
                    </td>
                    <td className="p-2.5">
                      <select form={formId} name="status" defaultValue={l.status === "sold_out" ? "active" : l.status} disabled={!editable} aria-label={t("statusFor", { title: l.title })} className={`${inputClass} w-32`}>
                        <option value="active">{t("listingStatus.active")}</option>
                        <option value="paused">{t("listingStatus.paused")}</option>
                        <option value="removed">{t("listingStatus.removed")}</option>
                      </select>
                      {l.status === "sold_out" && <span className="mt-1 block text-xs text-stamp">{t("listingStatus.sold_out")}</span>}
                    </td>
                    <td className="p-2.5">
                      {editable && (
                        <form id={formId} action={updateListingAction}>
                          <input type="hidden" name="listingId" value={l.id} />
                          <input type="hidden" name="seenStock" value={l.stock} />
                          <input type="hidden" name="sellerId" value={ctx.id} />
                          <Button type="submit" variant="ghost" aria-label={t("saveFor", { title: l.title })}>{t("save")}</Button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
