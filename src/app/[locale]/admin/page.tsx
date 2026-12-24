import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { dashboard } from "@/lib/admin/dashboard";
import { formatMoney } from "@/lib/money";
import { adminOrExit } from "./gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("overviewTab") };
}

export default function AdminHome() {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Overview />
    </Suspense>
  );
}

function change(now: number, before: number): string | null {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

async function Overview() {
  const admin = await adminOrExit("/admin");
  const [t, locale, d] = await Promise.all([getTranslations("Admin"), getLocale(), dashboard()]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  const gmvChange = change(d.sales7.gmvMinor, d.salesPrev7.gmvMinor);
  const sales = [
    { label: t("gmv7"), value: m(d.sales7.gmvMinor), hint: gmvChange ? t("vsPrev", { change: gmvChange }) : t("noPrev") },
    { label: t("orders7"), value: String(d.sales7.orders), hint: t("vsPrevCount", { count: d.salesPrev7.orders }) },
    { label: t("commission7"), value: m(d.sales7.commissionMinor), hint: "" },
  ];
  const todo = [
    { href: "/admin/moderation", label: t("todoCases", { count: d.openCases }), urgent: d.openCases > 0 },
    { href: "/admin/payouts", label: t("todoPayouts", { count: d.payoutsDue.count, amount: m(d.payoutsDue.netMinor) }), urgent: d.payoutsDue.count > 0 },
    { href: "/admin/payouts", label: t("todoRefunds", { count: d.refundsPending }), urgent: d.refundsPending > 0 },
    { href: "/admin/sellers", label: t("todoSellers", { count: d.sellersPending }), urgent: d.sellersPending > 0 },
    { href: "/admin/sellers", label: t("todoLate", { count: d.lateShipments, waiting: d.awaitingShipment }), urgent: d.lateShipments > 0 },
    { href: "/admin/promotions", label: t("todoPromotions", { live: d.promotionsLive, upcoming: d.promotionsUpcoming }), urgent: false },
  ] as const;
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("hello", { name: admin.name.split(" ")[0] })}</h1>
      <section aria-labelledby="sales-h" className="mt-6">
        <h2 id="sales-h" className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("lastWeek")}</h2>
        <dl className="mt-2 grid gap-3 sm:grid-cols-3">
          {sales.map((x) => (
            <div key={x.label} className="border border-ink-blue bg-paper p-4">
              <dt className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{x.label}</dt>
              <dd className="mt-1 text-2xl">{x.value}</dd>
              {x.hint && <dd className="mt-1 text-[0.6875rem]">{x.hint}</dd>}
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="todo-h" className="mt-10">
        <h2 id="todo-h" className="text-xl font-medium">{t("needsYou")}</h2>
        <ul className="mt-3 grid gap-2">
          {todo.map((x) => (
            <li key={x.label}>
              <Link href={x.href} className={`flex min-h-11 items-center gap-3 border bg-paper px-4 py-2 text-sm no-underline hover:bg-sky ${x.urgent ? "border-ink-blue border-l-4" : "border-hairline"}`}>
                <span aria-hidden="true">{x.urgent ? "●" : "○"}</span>
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
