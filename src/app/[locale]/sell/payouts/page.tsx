import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { NotASeller } from "@/components/commerce/NotASeller";
import { StatusTag } from "@/components/commerce/StatusTag";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { sellerContext, sellerLedgerBalance, sellerPayouts, sellerStats } from "@/lib/commerce/seller";
import { formatMoney } from "@/lib/money";

export async function generateMetadata() {
  const t = await getTranslations("Sell");
  return { title: t("payoutsTab") };
}

export default function PayoutsPage() {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Payouts />
    </Suspense>
  );
}

async function Payouts() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/sell/payouts" } }, locale });
  const ctx = await sellerContext(session.user.id);
  if (!ctx) return <NotASeller />;
  const t = await getTranslations("Sell");
  const [rows, stats, balance] = await Promise.all([sellerPayouts(ctx.id), sellerStats(ctx.id), sellerLedgerBalance(ctx.id)]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "America/Bogota" });
  const tiles = [
    { label: t("held"), value: m(stats.heldMinor), hint: t("heldHint") },
    { label: t("scheduled"), value: m(stats.scheduledMinor), hint: t("scheduledHint", { days: ctx.payoutHoldDays }) },
    { label: t("paidOut"), value: m(stats.paidMinor), hint: "" },
    { label: t("ledgerBalance"), value: m(balance), hint: t("ledgerHint") },
  ];
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("payoutsTitle")}</h1>
      <p className="mt-1 text-sm">{t("commissionLine", { pct: (ctx.commissionBps / 100).toLocaleString(locale) })}</p>
      <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="border border-ink-blue bg-paper p-4">
            <dt className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{x.label}</dt>
            <dd className="mt-1 text-xl">{x.value}</dd>
            {x.hint && <dd className="mt-1 text-[0.6875rem]">{x.hint}</dd>}
          </div>
        ))}
      </dl>
      {rows.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink-blue p-5 text-sm">{t("noPayouts")}</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[720px] border border-ink-blue bg-paper text-left text-sm">
            <caption className="sr-only">{t("payoutsTitle")}</caption>
            <thead className="bg-sky text-[0.6875rem] uppercase tracking-[0.12em] text-deep">
              <tr>
                <th scope="col" className="p-2.5">{t("order")}</th>
                <th scope="col" className="p-2.5 text-right">{t("gross")}</th>
                <th scope="col" className="p-2.5 text-right">{t("commission")}</th>
                <th scope="col" className="p-2.5 text-right">{t("net")}</th>
                <th scope="col" className="p-2.5">{t("status")}</th>
                <th scope="col" className="p-2.5">{t("releases")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-hairline">
                  <th scope="row" className="p-2.5 font-normal">{p.orderNumber}</th>
                  <td className="p-2.5 text-right">{m(p.grossMinor)}</td>
                  <td className="p-2.5 text-right">−{m(p.commissionMinor)}</td>
                  <td className="p-2.5 text-right font-semibold">{m(p.netMinor)}</td>
                  <td className="p-2.5"><StatusTag status={`payout_${p.status}`} /></td>
                  <td className="p-2.5">{p.releaseAfter ? fmt.format(new Date(p.releaseAfter)) : t("afterShipping")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
