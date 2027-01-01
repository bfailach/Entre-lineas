import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import type { CoverStyle } from "@/components/book/palette";
import { OrderSummary } from "@/components/commerce/Summary";
import { ButtonLink } from "@/components/ui/Button";
import { bookHref } from "@/lib/catalog/offer-pick";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { MergeGuestCart } from "@/components/commerce/MergeGuestCart";
import { getCartQuote, MAX_QTY, readGuestCart } from "@/lib/commerce/cart";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { inLocale } from "@/lib/catalog/localize";
import { formatMoney } from "@/lib/money";
import { removeCartLine, updateCartLine } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Cart");
  return { title: t("title"), robots: { index: false } };
}

export default function CartPage() {
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Cart />
      </Suspense>
    </main>
  );
}

async function Cart() {
  const session = await getSession();
  await connection(); // promotions are priced against the current time
  const pendingMerge = session ? (await readGuestCart()).length > 0 : false;
  const t = await getTranslations("Cart");
  const tc = await getTranslations("Condition");
  const locale = await getLocale();
  const to = await getDeliverTo();
  const quote = await getCartQuote(session?.user.id ?? null, to.chosen ? to.city : null);
  const m = (n: number) => formatMoney(n, quote.currency, locale);

  return (
    <>
      {pendingMerge && <MergeGuestCart />}
      <h1 className="border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      {quote.packages.length === 0 ? (
        <div className="mt-8 border border-dashed border-ink-blue p-8 text-center">
          <p className="text-lg">{t("empty")}</p>
          <ButtonLink href="/books" className="mt-5">{t("browse")}</ButtonLink>
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_320px]">
          <div className="grid gap-6">
            {quote.packages.map((pkg) => (
              <section key={pkg.sellerId} aria-labelledby={`pkg-${pkg.sellerId}`} className="border border-ink-blue bg-card">
                <h2 id={`pkg-${pkg.sellerId}`} className="border-b border-ink-blue bg-paper px-4 py-2.5 text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
                  {t("packageFrom", { seller: pkg.sellerName, city: pkg.sellerCity })}
                </h2>
                <ul>
                  {pkg.lines.map((l) => {
                    const title = inLocale(locale, l.title, l.titleEs);
                    return (
                    <li key={l.listingId} className="grid grid-cols-[56px_1fr] gap-4 border-b border-hairline p-4 last:border-b-0 sm:grid-cols-[64px_1fr_auto]">
                      <Cover size="xs" title={title} style={l.coverStyle as CoverStyle} imageUrl={l.coverFrontUrl} />
                      <div className="min-w-0">
                        <Link href={bookHref(l.editionSlug, null, l.listingId)} className="font-medium">{title}</Link>
                        <p className="text-xs text-ink">{tc(l.condition as "new")}</p>
                        {!l.available ? (
                          <p className="mt-1 border-l-[3px] border-stamp pl-2 text-xs text-stamp">{t("unavailable")}</p>
                        ) : l.stock < l.qty ? (
                          <p className="mt-1 border-l-[3px] border-stamp pl-2 text-xs text-stamp">{t("onlyLeft", { count: l.stock })}</p>
                        ) : null}
                        {l.promotion && (
                          <p className="mt-1 text-xs text-sale">{t("promo", { name: locale === "es" ? l.promotion.nameEs : l.promotion.nameEn })}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <form action={updateCartLine} className="flex items-end gap-2">
                            <input type="hidden" name="listingId" value={l.listingId} />
                            <label className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
                              {t("qty")}
                              <select name="qty" defaultValue={l.qty} className="mt-1 block min-h-11 border border-ink-blue bg-paper px-2 text-sm text-ink" aria-label={t("qtyFor", { title })}>
                                {Array.from({ length: Math.max(1, Math.min(MAX_QTY, l.condition === "new" ? Math.max(l.stock, l.qty) : 1)) }, (_, i) => (
                                  <option key={i + 1} value={i + 1}>{i + 1}</option>
                                ))}
                              </select>
                            </label>
                            <button type="submit" className="min-h-11 border border-ink-blue px-3 text-xs uppercase tracking-[0.1em] text-ink-blue">
                              {t("update")}
                            </button>
                          </form>
                          <form action={removeCartLine}>
                            <input type="hidden" name="listingId" value={l.listingId} />
                            <button type="submit" className="min-h-11 px-2 text-xs uppercase tracking-[0.1em] text-stamp underline" aria-label={t("removeTitle", { title })}>
                              {t("remove")}
                            </button>
                          </form>
                        </div>
                      </div>
                      <p className="col-span-2 text-right sm:col-span-1">
                        <b className="text-ink-blue">{m(l.lineTotalMinor || (l.priceMinor - l.unitDiscountMinor) * l.qty)}</b>
                        {l.unitDiscountMinor > 0 && (
                          <s className="ml-2 block text-xs text-ink/70">
                            <span className="sr-only">{t("was")} </span>
                            {m(l.priceMinor * l.qty)}
                          </s>
                        )}
                      </p>
                    </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <OrderSummary quote={quote} shippingKnown={to.chosen}>
            {quote.hasUnavailable && <p className="mt-4 border-l-[3px] border-stamp pl-2 text-xs text-stamp">{t("fixUnavailable")}</p>}
            <ButtonLink href={session ? "/checkout" : { pathname: "/sign-in", query: { next: "/checkout" } }} variant="buy" className="mt-5 w-full" aria-disabled={quote.hasUnavailable || undefined}>
              {t("checkout")}
            </ButtonLink>
            <p className="mt-3 text-[0.6875rem] leading-normal">{t("freeShippingNote", { amount: m(120_000_00) })}</p>
          </OrderSummary>
        </div>
      )}
    </>
  );
}
