import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { NotASeller } from "@/components/commerce/NotASeller";
import { StatusTag } from "@/components/commerce/StatusTag";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { inputClass, labelClass } from "@/components/ui/Field";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { CARRIERS, sellerContext, sellerPackages, sellerStats } from "@/lib/commerce/seller";
import { formatMoney } from "@/lib/money";
import { shipAction } from "./actions";

export default function SellPage({ searchParams }: PageProps<"/[locale]/sell">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/[locale]/sell">["searchParams"] }) {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/sell" } }, locale });
  const ctx = await sellerContext(session.user.id);
  if (!ctx) return <NotASeller />;
  const sp = await searchParams;
  const t = await getTranslations("Sell");
  const tc = await getTranslations("Condition");
  const [stats, toShip, shipped] = await Promise.all([
    sellerStats(ctx.id),
    sellerPackages(ctx.id, ["preparing"]),
    sellerPackages(ctx.id, ["shipped", "in_transit"], 10),
  ]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  const fmtDay = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const tiles = [
    { label: t("toShip"), value: String(stats.toShip) },
    { label: t("activeListings"), value: String(stats.activeListings) },
    { label: t("monthSales"), value: m(stats.monthGrossMinor) },
    { label: t("onHold"), value: m(stats.heldMinor + stats.scheduledMinor) },
  ];

  return (
    <>
      <h1 className="text-[2rem] font-medium">{ctx.name}</h1>
      <p className="text-sm">{t("roleLine", { city: ctx.city, role: t(`role.${ctx.role}`) })}</p>
      {sp.shipped === "1" && <p role="status" className="mt-4 border-l-[3px] border-ink-blue pl-2 text-sm text-ink-blue">{t("shippedOk")}</p>}
      {sp.error === "tracking" && <FieldError>{t("error.tracking")}</FieldError>}
      {sp.error === "ship" && <FieldError>{t("error.ship")}</FieldError>}

      <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="border border-ink-blue bg-paper p-4">
            <dt className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{x.label}</dt>
            <dd className="mt-1 text-2xl">{x.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="ship-h" className="mt-10">
        <h2 id="ship-h" className="text-xl font-medium">{t("toShipTitle", { count: toShip.length })}</h2>
        {toShip.length === 0 ? (
          <p className="mt-3 border border-dashed border-ink-blue p-5 text-sm">{t("nothingToShip")}</p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {toShip.map((p) => (
              <li key={p.id} className="grid gap-4 border border-ink-blue bg-card p-4 md:grid-cols-[1fr_minmax(0,420px)]">
                <div className="text-sm">
                  <p className="flex flex-wrap items-center gap-3">
                    <b>{p.orderNumber}</b>
                    <StatusTag status={p.status} />
                  </p>
                  <p className="mt-1">{t("shipToLine", { name: p.recipient ?? "", city: p.buyerCity ?? "" })}</p>
                  {p.etaFrom && <p className="mt-1 text-xs">{t("promised", { date: fmtDay.format(new Date(p.etaFrom)) })}</p>}
                  <ul className="mt-2 list-disc pl-5">
                    {p.items.map((it, k) => (
                      <li key={k}>
                        {it.title} × {it.qty} · {tc(it.condition as "new")}
                      </li>
                    ))}
                  </ul>
                </div>
                <form action={shipAction} className="grid content-start gap-3 sm:grid-cols-2">
                  <input type="hidden" name="packageId" value={p.id} />
                  <input type="hidden" name="sellerId" value={ctx.id} />
                  <label className={labelClass}>
                    {t("carrier")}
                    <select name="carrier" required className={`${inputClass} mt-1.5`}>
                      {CARRIERS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label className={labelClass}>
                    {t("trackingNumber")}
                    <input name="trackingNumber" required pattern="[A-Za-z0-9\-]{4,40}" className={`${inputClass} mt-1.5`} aria-invalid={sp.error === "tracking" && sp.pkg === p.id ? true : undefined} />
                  </label>
                  <Button type="submit" className="sm:col-span-2">{t("markShipped")}</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {shipped.length > 0 && (
        <section aria-labelledby="shipped-h" className="mt-10">
          <h2 id="shipped-h" className="text-xl font-medium">{t("recentlyShipped")}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border border-ink-blue bg-paper text-left text-sm">
              <thead className="bg-sky text-[0.6875rem] uppercase tracking-[0.12em] text-deep">
                <tr>
                  <th scope="col" className="p-2.5">{t("order")}</th>
                  <th scope="col" className="p-2.5">{t("destination")}</th>
                  <th scope="col" className="p-2.5">{t("carrier")}</th>
                  <th scope="col" className="p-2.5">{t("trackingNumber")}</th>
                </tr>
              </thead>
              <tbody>
                {shipped.map((p) => (
                  <tr key={p.id} className="border-t border-hairline">
                    <td className="p-2.5">{p.orderNumber}</td>
                    <td className="p-2.5">{p.buyerCity}</td>
                    <td className="p-2.5">{p.carrier}</td>
                    <td className="p-2.5">{p.trackingNumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
