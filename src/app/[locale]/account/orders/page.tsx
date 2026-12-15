import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusTag } from "@/components/commerce/StatusTag";
import { ButtonLink } from "@/components/ui/Button";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { listOrders } from "@/lib/commerce/history";
import { formatMoney } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Orders");
  return { title: t("title"), robots: { index: false } };
}

export default function OrdersPage() {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Orders />
      </Suspense>
    </main>
  );
}

async function Orders() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/account/orders" } }, locale });
  const t = await getTranslations("Orders");
  const orders = await listOrders(session.user.id);
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "America/Bogota" });
  return (
    <>
      <p className="text-xs uppercase tracking-[0.16em] text-stamp">
        <Link href="/account">{t("account")}</Link>
      </p>
      <h1 className="mt-1.5 border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      {orders.length === 0 ? (
        <div className="mt-8 border border-dashed border-ink-blue p-8 text-center">
          <p>{t("none")}</p>
          <ButtonLink href="/books" className="mt-5">{t("browse")}</ButtonLink>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4">
          {orders.map((o) => (
            <li key={o.number} className="grid gap-2 border border-ink-blue bg-paper p-5 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <p className="flex flex-wrap items-center gap-3">
                  <Link href={`/account/orders/${o.number}`} className="font-semibold">
                    {o.number}
                  </Link>
                  <StatusTag status={o.status} />
                </p>
                <p className="mt-1 text-sm">
                  {o.titles.join(" · ")}
                  {o.items > o.titles.length && ` ${t("more", { count: o.items - o.titles.length })}`}
                </p>
                <p className="mt-1 text-xs">{t("placed", { date: fmt.format(new Date(o.createdAt)) })}</p>
              </div>
              <p className="text-lg text-ink-blue sm:text-right">{formatMoney(o.totalMinor, o.currency, locale)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
