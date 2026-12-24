import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusTag } from "@/components/commerce/StatusTag";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClass, labelClass } from "@/components/ui/Field";
import { Link } from "@/i18n/navigation";
import { adminPayouts, type AdminPayout, type PayoutFilter } from "@/lib/admin/payouts";
import { pendingRefunds } from "@/lib/admin/refunds";
import { formatMoney } from "@/lib/money";
import { payoutStatusAction, payPayoutsAction, refundDoneAction } from "../actions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("payoutsTab") };
}

const FILTERS: PayoutFilter[] = ["due", "scheduled", "held", "failed", "paid"];

export default function AdminPayoutsPage({ searchParams }: PageProps<"/[locale]/admin/payouts">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Payouts searchParams={searchParams} />
    </Suspense>
  );
}

async function Payouts({ searchParams }: { searchParams: PageProps<"/[locale]/admin/payouts">["searchParams"] }) {
  await adminOrExit("/admin/payouts");
  const sp = await searchParams;
  const filter = FILTERS.includes(sp.show as PayoutFilter) ? (sp.show as PayoutFilter) : "due";
  const [t, locale, rows, refunds] = await Promise.all([getTranslations("Admin"), getLocale(), adminPayouts(filter), pendingRefunds()]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "America/Bogota" });
  const bySeller = new Map<string, AdminPayout[]>();
  for (const r of rows) bySeller.set(r.sellerId, [...(bySeller.get(r.sellerId) ?? []), r]);

  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("payoutsTitle")}</h1>
      <p className="mt-1 max-w-[70ch] text-sm">{t("payoutsLead")}</p>
      {typeof sp.paid === "string" && (
        <p role="status" className="mt-4 border-l-[3px] border-ink-blue pl-2 text-sm text-ink-blue">
          {t("paidOk", { count: Number(sp.paid), sellers: Number(sp.sellers ?? 1), amount: m(Number(sp.amount ?? 0)) })}
        </p>
      )}
      {typeof sp.error === "string" && <FieldError>{t(`payoutErrors.${sp.error === "reference" ? "reference" : "none"}`)}</FieldError>}

      {refunds.length > 0 && (
        <section aria-labelledby="refunds-h" className="mt-6 border border-stamp bg-paper p-4">
          <h2 id="refunds-h" className="text-lg font-medium">{t("refundsTitle", { count: refunds.length })}</h2>
          <p className="mt-1 max-w-[70ch] text-sm">{t("refundsLead")}</p>
          <ul className="mt-3 grid gap-3">
            {refunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-end justify-between gap-3 border-t border-hairline pt-3 text-sm">
                <div>
                  <p><b>{r.orderNumber}</b> · <b>{formatMoney(r.amountMinor, r.currency, locale)}</b> · {r.buyerEmail}</p>
                  <p className="mt-0.5 text-xs">
                    {t(`refundReason.${r.reason === "amount_mismatch" ? "amount_mismatch" : "paid_after_cancellation"}`)}
                    {" · "}
                    {t("refundPayment", { provider: r.provider, reference: r.providerRef ?? "—" })}
                    {" · "}
                    {fmt.format(new Date(r.createdAt))}
                  </p>
                </div>
                <form action={refundDoneAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="refundId" value={r.id} />
                  <label className={labelClass}>
                    {t("refundRef")}
                    <input name="reference" required minLength={3} maxLength={80} pattern="[\w./:\-]{3,80}" className={`${inputClass} mt-1.5`} />
                  </label>
                  <Button type="submit" variant="ghost" aria-label={t("refundDoneFor", { number: r.orderNumber })}>{t("refundDone")}</Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label={t("payoutFilter")} className="mt-6 flex flex-wrap gap-2 text-xs uppercase tracking-[0.12em]">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={{ pathname: "/admin/payouts", query: { show: f } }}
            aria-current={f === filter ? "page" : undefined}
            className={`min-h-11 border px-3 py-3 no-underline ${f === filter ? "border-2 border-ink-blue bg-sky" : "border-ink-blue/50 bg-paper"}`}
          >
            {t(`payoutShow.${f}`)}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("noPayoutsHere")}</p>
      ) : (
        <div className="mt-6 grid gap-6">
          {[...bySeller.values()].map((group) => {
            const s = group[0];
            const total = group.reduce((a, p) => a + p.netMinor, 0);
            const formId = `pay-${s.sellerId}`;
            return (
              <section key={s.sellerId} aria-labelledby={`${formId}-h`} className="border border-ink-blue bg-paper">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink-blue px-4 py-3">
                  <h2 id={`${formId}-h`} className="text-lg font-medium">{s.sellerName}</h2>
                  <p className="text-sm">
                    {s.payoutAccount ? t("accountOnFile", { account: s.payoutAccount }) : <span className="text-stamp">{t("noAccount")}</span>}
                    {" · "}
                    <b>{m(total)}</b>
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <caption className="sr-only">{t("payoutsOf", { seller: s.sellerName })}</caption>
                    <thead className="bg-sky text-[0.6875rem] uppercase tracking-[0.12em] text-deep">
                      <tr>
                        {filter === "due" && <th scope="col" className="w-10 p-2.5"><span className="sr-only">{t("include")}</span></th>}
                        <th scope="col" className="p-2.5">{t("order")}</th>
                        <th scope="col" className="p-2.5 text-right">{t("gross")}</th>
                        <th scope="col" className="p-2.5 text-right">{t("commission")}</th>
                        <th scope="col" className="p-2.5 text-right">{t("net")}</th>
                        <th scope="col" className="p-2.5">{t("statusCol")}</th>
                        <th scope="col" className="p-2.5">{filter === "paid" || filter === "failed" ? t("reference") : t("releases")}</th>
                        {(filter === "due" || filter === "scheduled" || filter === "failed") && <th scope="col" className="p-2.5"><span className="sr-only">{t("actionsCol")}</span></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {group.map((p) => (
                        <tr key={p.id} className="border-t border-hairline">
                          {filter === "due" && (
                            <td className="p-2.5">
                              <input form={formId} type="checkbox" name="payoutId" value={p.id} defaultChecked aria-label={t("includeOrder", { number: p.orderNumber })} className="size-[18px] accent-ink-blue" />
                            </td>
                          )}
                          <th scope="row" className="p-2.5 font-normal">{p.orderNumber}</th>
                          <td className="p-2.5 text-right">{m(p.grossMinor)}</td>
                          <td className="p-2.5 text-right">−{m(p.commissionMinor)}</td>
                          <td className="p-2.5 text-right font-semibold">{m(p.netMinor)}</td>
                          <td className="p-2.5"><StatusTag status={`payout_${p.status}`} /></td>
                          <td className="p-2.5">{filter === "paid" || filter === "failed" ? (p.providerRef ?? "—") : p.releaseAfter ? fmt.format(new Date(p.releaseAfter)) : t("afterShipping")}</td>
                          {(filter === "due" || filter === "scheduled") && (
                            <td className="p-2.5 text-right">
                              <form action={payoutStatusAction}>
                                <input type="hidden" name="payoutId" value={p.id} />
                                <input type="hidden" name="intent" value="fail" />
                                <button type="submit" className="min-h-11 text-xs uppercase tracking-[0.1em] text-stamp underline" aria-label={t("markFailedFor", { number: p.orderNumber })}>{t("markFailed")}</button>
                              </form>
                            </td>
                          )}
                          {filter === "failed" && (
                            <td className="p-2.5 text-right">
                              <form action={payoutStatusAction}>
                                <input type="hidden" name="payoutId" value={p.id} />
                                <input type="hidden" name="intent" value="retry" />
                                <Button type="submit" variant="ghost" aria-label={t("retryFor", { number: p.orderNumber })}>{t("retry")}</Button>
                              </form>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filter === "due" && (
                  <form id={formId} action={payPayoutsAction} className="flex flex-wrap items-end gap-3 border-t border-ink-blue px-4 py-3">
                    <label className={`${labelClass} min-w-[240px] flex-1`}>
                      {t("transferRef")}
                      <input name="reference" required minLength={3} maxLength={80} pattern="[\w./:\-]{3,80}" className={`${inputClass} mt-1.5`} />
                    </label>
                    <Button type="submit" aria-label={t("markPaidFor", { seller: s.sellerName })}>{t("markPaid")}</Button>
                  </form>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
