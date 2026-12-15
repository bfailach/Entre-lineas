import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClass } from "@/components/ui/Field";
import { adminSellers, type AdminSeller } from "@/lib/admin/sellers";
import { formatMoney } from "@/lib/money";
import { sellerStatusAction, sellerTermsAction } from "../actions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("sellersTab") };
}

export default function AdminSellersPage({ searchParams }: PageProps<"/[locale]/admin/sellers">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Sellers searchParams={searchParams} />
    </Suspense>
  );
}

const ACTIONS: Record<AdminSeller["status"], ("verify" | "reject" | "suspend" | "reinstate")[]> = {
  pending: ["verify", "reject"],
  verified: ["suspend"],
  suspended: ["reinstate"],
  rejected: ["verify"],
};

async function Sellers({ searchParams }: { searchParams: PageProps<"/[locale]/admin/sellers">["searchParams"] }) {
  await adminOrExit("/admin/sellers");
  const [t, locale, sellers, sp] = await Promise.all([getTranslations("Admin"), getLocale(), adminSellers(), searchParams]);
  const m = (n: number) => formatMoney(n, "COP", locale);
  return (
    <>
      <h1 className="text-[2rem] font-medium">{t("sellersTitle")}</h1>
      <p className="mt-1 max-w-[70ch] text-sm">{t("sellersLead")}</p>
      {sp.error === "terms" && <FieldError>{t("errors.terms")}</FieldError>}
      <ul className="mt-6 grid gap-4">
        {sellers.map((s) => (
          <li key={s.id} aria-labelledby={`s-${s.id}`} className="border border-ink-blue bg-paper p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id={`s-${s.id}`} className="text-lg font-medium">{s.name}</h2>
              <span className={`inline-block border px-2 py-0.5 text-[0.6875rem] uppercase tracking-[0.12em] ${s.status === "verified" ? "border-ink-blue bg-sky text-deep" : s.status === "pending" ? "border-dashed border-ink-blue text-ink-blue" : "border-stamp text-stamp"}`}>
                {t(`sellerStatus.${s.status}`)}
              </span>
            </div>
            <p className="mt-1 text-xs">
              {t(`sellerKind.${s.kind}` as "sellerKind.bookshop")} · {s.city} · {t("activeListings", { count: s.activeListings })} · {t("sales30", { amount: m(s.sales30Minor) })}
              {s.lateShipments > 0 && <span className="text-stamp"> · {t("lateCount", { count: s.lateShipments })}</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <form action={sellerTermsAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="sellerId" value={s.id} />
                <label className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
                  {t("commissionPct")}
                  <input name="commissionPct" type="number" min={0} max={50} step={0.5} defaultValue={s.commissionBps / 100} className={`${inputClass} mt-1 w-24`} />
                </label>
                <label className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
                  {t("holdDays")}
                  <input name="payoutHoldDays" type="number" min={0} max={60} defaultValue={s.payoutHoldDays} className={`${inputClass} mt-1 w-24`} />
                </label>
                <Button type="submit" variant="ghost" aria-label={t("saveTermsFor", { seller: s.name })}>{t("saveTerms")}</Button>
              </form>
              <form action={sellerStatusAction} className="ml-auto flex flex-wrap gap-2">
                <input type="hidden" name="sellerId" value={s.id} />
                {ACTIONS[s.status].map((a) => (
                  <Button key={a} type="submit" name="intent" value={a} variant={a === "verify" || a === "reinstate" ? "primary" : "ghost"} aria-label={t(`sellerActionFor.${a}`, { seller: s.name })}>
                    {t(`sellerAction.${a}`)}
                  </Button>
                ))}
              </form>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
