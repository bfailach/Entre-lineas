import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cover } from "@/components/book/Cover";
import type { CoverStyle } from "@/components/book/palette";
import { StatusTag } from "@/components/commerce/StatusTag";
import { ButtonLink } from "@/components/ui/Button";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { getOrder } from "@/lib/commerce/history";
import { formatMoney } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/[locale]/account/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  const t = await getTranslations("Orders");
  return { title: t("orderTitle", { number }), robots: { index: false } };
}

export default function OrderPage({ params }: PageProps<"/[locale]/account/orders/[number]">) {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Order params={params} />
      </Suspense>
    </main>
  );
}

const STEPS = ["preparing", "shipped", "in_transit", "delivered"] as const;

async function Order({ params }: { params: PageProps<"/[locale]/account/orders/[number]">["params"] }) {
  const { number } = await params;
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: `/account/orders/${number}` } }, locale });
  const order = await getOrder(session.user.id, number);
  if (!order) notFound();
  const t = await getTranslations("Orders");
  const ts = await getTranslations("Status");
  const tc = await getTranslations("Condition");
  const tm = await getTranslations("Checkout.method");
  const m = (n: number) => formatMoney(n, order.currency, locale);
  const fmtDay = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const fmtAt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">
        <Link href="/account/orders">{t("title")}</Link>
      </p>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink-blue pb-4">
        <h1 className="text-[2rem] font-medium">{t("orderTitle", { number: order.number })}</h1>
        <StatusTag status={order.status} />
      </div>
      {order.hasReceipt && (
        <p className="mt-3">
          <ButtonLink href={`/account/orders/${order.number}/receipt`} variant="ghost">{t("receipt")}</ButtonLink>
        </p>
      )}
      <p className="mt-3 text-sm">
        <Link href={{ pathname: "/help", query: { order: order.number } }}>{t("needHelp")}</Link>
      </p>
      <p className="mt-3 text-sm">
        {t("placed", { date: fmtAt.format(new Date(order.createdAt)) })}
        {order.city && ` · ${t("shipTo", { name: order.recipient ?? "", city: order.city })}`}
      </p>

      <div className="mt-8 grid gap-6">
        {order.packages.map((p, i) => {
          const reached = STEPS.indexOf(p.status as (typeof STEPS)[number]);
          return (
            <section key={p.id} aria-labelledby={`p-${p.id}`} className="border border-ink-blue bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-blue bg-paper px-4 py-3">
                <h2 id={`p-${p.id}`} className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
                  {t("package", { n: i + 1, seller: p.sellerName, city: p.sellerCity })}
                </h2>
                <StatusTag status={p.status} />
              </div>
              <div className="grid gap-5 p-4 md:grid-cols-[1fr_260px]">
                <ul className="grid gap-3">
                  {p.items.map((it) => (
                    <li key={it.slug} className="grid grid-cols-[48px_1fr_auto] items-start gap-3 text-sm">
                      <Cover size="xs" title={it.title} style={it.coverStyle as CoverStyle} imageUrl={it.coverFrontUrl} />
                      <span>
                        <Link href={`/books/${it.slug}`}>{it.title}</Link>
                        <span className="block text-xs">{tc(it.condition as "new")} · × {it.qty}</span>
                        {it.copyId && ["paid", "partially_shipped", "shipped", "delivered"].includes(order.status) && (
                          <Link href={`/account/copies/${it.copyId}`} className="block text-xs">{t("readNotes")}</Link>
                        )}
                      </span>
                      <span>{m(it.unitPriceMinor * it.qty - it.discountMinor)}</span>
                    </li>
                  ))}
                </ul>
                <div className="text-sm">
                  {p.etaFrom && p.etaTo && !["delivered", "cancelled"].includes(p.status) && (
                    <p className="font-semibold">{t("arrives", { range: `${fmtDay.format(new Date(p.etaFrom))} – ${fmtDay.format(new Date(p.etaTo))}` })}</p>
                  )}
                  {p.status !== "cancelled" && p.status !== "awaiting_payment" && (
                    <ol aria-label={t("progress")} className="mt-3 grid gap-1.5">
                      {STEPS.map((s, k) => (
                        <li key={s} className="flex items-center gap-2 text-xs">
                          <span aria-hidden="true" className={k <= reached ? "inline-block size-3 bg-ink-blue" : "inline-block size-3 border border-dashed border-ink-blue"} />
                          <span className={k <= reached ? "font-semibold" : ""}>
                            {ts(s)}
                            <span className="sr-only">{k <= reached ? ` (${t("done")})` : ` (${t("notYet")})`}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {p.trackingNumber && (
                    <p className="mt-3 text-xs">
                      {t("tracking", { carrier: p.carrier ?? "", number: p.trackingNumber })}
                    </p>
                  )}
                  {p.events.length > 0 && (
                    <ul className="mt-3 grid gap-1 border-t border-hairline pt-2 text-xs">
                      {p.events.map((e, k) => (
                        <li key={k}>
                          {fmtAt.format(new Date(e.at))} · {ts.has(e.status as "shipped") ? ts(e.status as "shipped") : e.status}
                          {e.location && ` · ${e.location}`}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section aria-labelledby="pay-h" className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="border border-ink-blue bg-paper p-5 text-sm">
          <h2 id="pay-h" className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("payment")}</h2>
          {order.payment && <p className="mt-2">{t(`paymentLine`, { method: tm.has(order.payment.method as "card") ? tm(order.payment.method as "card") : order.payment.method, status: ts.has(order.payment.status as "paid") ? ts(order.payment.status as "paid") : order.payment.status })}</p>}
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border border-ink-blue bg-paper p-5 text-sm">
          <dt>{t("subtotal")}</dt>
          <dd className="text-right">{m(order.subtotalMinor)}</dd>
          {order.discountMinor > 0 && (
            <>
              <dt className="text-sale">{t("savings")}</dt>
              <dd className="text-right text-sale">−{m(order.discountMinor)}</dd>
            </>
          )}
          <dt>{t("shipping")}</dt>
          <dd className="text-right">{m(order.shippingMinor)}</dd>
          <div className="col-span-2 flex justify-between gap-4 border-t border-ink-blue pt-2">
            <dt className="font-semibold">{t("total")}</dt>
            <dd className="font-semibold text-ink-blue">{m(order.totalMinor)}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
