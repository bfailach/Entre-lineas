import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { AddressForm } from "@/components/commerce/AddressForm";
import { MergeGuestCart } from "@/components/commerce/MergeGuestCart";
import { OrderSummary } from "@/components/commerce/Summary";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { getCartQuote, readGuestCart } from "@/lib/commerce/cart";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { HOLD_MINUTES } from "@/lib/commerce/orders";
import { inLocale } from "@/lib/catalog/localize";
import { formatMoney } from "@/lib/money";
import { activeProvider } from "@/lib/payments";
import { chooseAddress, placeOrderAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Checkout");
  return { title: t("title"), robots: { index: false } };
}

export default function CheckoutPage({ searchParams }: PageProps<"/[locale]/checkout">) {
  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-20 pt-8 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Checkout searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const ERRORS = ["empty", "unavailable", "changed", "address", "tooMany", "provider", "recipientName", "street", "city", "postalCode", "phone"] as const;

async function Checkout({ searchParams }: { searchParams: PageProps<"/[locale]/checkout">["searchParams"] }) {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/checkout" } }, locale });
  await connection(); // arrival estimates depend on the current time
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const t = await getTranslations("Checkout");
  const tc = await getTranslations("Cart");
  const error = ERRORS.find((e) => e === one("error"));

  // Starts with the header's "Deliver to"; choosing another here changes it there too.
  const { saved, addressId } = await getDeliverTo();
  const chosen = saved.find((a) => a.id === addressId);
  const showForm = saved.length === 0 || one("new") === "1";
  const quote = await getCartQuote(session.user.id, chosen?.city ?? null);
  const pendingMerge = (await readGuestCart()).length > 0;
  const m = (n: number) => formatMoney(n, quote.currency, locale);
  const fmtDay = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const provider = activeProvider();

  if (quote.packages.length === 0) {
    return (
      <>
        {pendingMerge && <MergeGuestCart />}
        <h1 className="border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
        <div className="mt-8 border border-dashed border-ink-blue p-8 text-center">
          <p className="text-lg">{tc("empty")}</p>
          <ButtonLink href="/books" className="mt-5">{tc("browse")}</ButtonLink>
        </div>
      </>
    );
  }

  const box = "border border-ink-blue bg-card p-5";
  const step = "text-[0.6875rem] uppercase tracking-[0.14em] text-stamp";
  return (
    <>
      {pendingMerge && <MergeGuestCart />}
      <h1 className="border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      {error && (
        <div className="mt-6">
          <FieldError>{t(`error.${error}`)}</FieldError>
        </div>
      )}
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-6">
          <section aria-labelledby="addr-h" className={box}>
            <p className={step}>{t("step", { n: 1 })}</p>
            <h2 id="addr-h" className="mt-1 text-xl font-medium">{t("address")}</h2>
            {saved.length > 0 && !showForm && (
              <form key={chosen?.id} action={chooseAddress} className="mt-4 grid gap-2">
                <fieldset className="grid gap-2">
                  <legend className="sr-only">{t("chooseAddress")}</legend>
                  {saved.map((a) => (
                    <label key={a.id} className="flex cursor-pointer gap-3 border border-ink-blue/60 bg-paper p-3 text-sm has-[:checked]:border-2 has-[:checked]:border-ink-blue">
                      <input type="radio" name="address" value={a.id} defaultChecked={a.id === chosen?.id} className="mt-1 size-4 accent-ink-blue" />
                      <span>
                        <b>{a.recipientName}</b>
                        {a.label && <span className="ml-2 text-xs uppercase tracking-[0.1em] text-ink-blue">{a.label}</span>}
                        <br />
                        {a.street}, {a.city} {a.postalCode}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" variant="ghost">{t("useAddress")}</Button>
                  <ButtonLink href={{ pathname: "/checkout", query: { new: "1" } }} variant="ghost">{t("addAddress")}</ButtonLink>
                </div>
              </form>
            )}
            {showForm && (
              <AddressForm from="checkout" name={session.user.name} error={error} cancelHref={saved.length > 0 ? "/checkout" : undefined} />
            )}
          </section>

          <section aria-labelledby="pkgs-h" className={box}>
            <p className={step}>{t("step", { n: 2 })}</p>
            <h2 id="pkgs-h" className="mt-1 text-xl font-medium">{t("review", { count: quote.packages.length })}</h2>
            <ol className="mt-4 grid gap-4">
              {quote.packages.map((pkg, i) => (
                <li key={pkg.sellerId} className="border border-ink-blue/60 bg-paper p-4 text-sm">
                  <p className="flex flex-wrap justify-between gap-2 text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">
                    <span>{t("packageN", { n: i + 1, seller: pkg.sellerName })}</span>
                    <span>{pkg.shippingMinor === 0 ? tc("free") : m(pkg.shippingMinor)}</span>
                  </p>
                  {pkg.eta && (
                    <p className="mt-2 font-semibold">
                      {t("arrives", { range: `${fmtDay.format(new Date(pkg.eta.from))} – ${fmtDay.format(new Date(pkg.eta.to))}` })}
                    </p>
                  )}
                  <ul className="mt-2 grid gap-1">
                    {pkg.lines.map((l) => (
                      <li key={l.listingId} className="flex justify-between gap-3">
                        <span>
                          {inLocale(locale, l.title, l.titleEs)} × {l.buyQty || l.qty}
                          {!l.available && <span className="ml-2 text-stamp">({tc("unavailable")})</span>}
                        </span>
                        <span>{m(l.lineTotalMinor)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs">
              <Link href="/cart">{t("editCart")}</Link>
            </p>
          </section>
        </div>

        <OrderSummary quote={quote} shippingKnown={Boolean(chosen)}>
          {chosen && !showForm ? (
            <form action={placeOrderAction} className="mt-5 grid gap-3">
              <input type="hidden" name="addressId" value={chosen.id} />
              <input type="hidden" name="expectedTotal" value={quote.totalMinor} />
              <fieldset>
                <legend className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("payWith")}</legend>
                <div className="mt-2 grid gap-1.5">
                  {(["card", "pse", "nequi"] as const).map((k, i) => (
                    <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 border border-ink-blue/60 bg-card px-3 text-sm has-[:checked]:border-2 has-[:checked]:border-ink-blue">
                      <input type="radio" name="method" value={k} defaultChecked={i === 0} className="size-4 accent-ink-blue" />
                      {t(`method.${k}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" variant="buy" className="w-full" disabled={quote.hasUnavailable}>
                {t("placeOrder", { total: m(quote.totalMinor) })}
              </Button>
              <p className="text-[0.6875rem] leading-normal">{t(`provider.${provider}`)}</p>
              <p className="text-[0.6875rem] leading-normal">{t("hold", { minutes: HOLD_MINUTES })}</p>
            </form>
          ) : (
            <p className="mt-4 text-xs">{t("addAddressFirst")}</p>
          )}
        </OrderSummary>
      </div>
    </>
  );
}
