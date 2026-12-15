import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { listPromotions, specialDays, type AdminPromotion } from "@/lib/admin/promotions";
import { formatMoney } from "@/lib/money";
import { togglePromotionAction } from "../actions";
import { adminOrExit } from "../gate";

export async function generateMetadata() {
  const t = await getTranslations("Admin");
  return { title: t("promotionsTab") };
}

export default function PromotionsPage({ searchParams }: PageProps<"/[locale]/admin/promotions">) {
  return (
    <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
      <Promotions searchParams={searchParams} />
    </Suspense>
  );
}

async function Promotions({ searchParams }: { searchParams: PageProps<"/[locale]/admin/promotions">["searchParams"] }) {
  await adminOrExit("/admin/promotions");
  const [t, locale, promos, days, sp] = await Promise.all([getTranslations("Admin"), getLocale(), listPromotions(), specialDays(), searchParams]);
  const state = (p: AdminPromotion) => p.state;
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "medium", timeZone: "America/Bogota" });
  const dayFmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const m = (n: number) => formatMoney(n, "COP", locale);
  const name = (p: { nameEn: string; nameEs: string }) => (locale === "es" ? p.nameEs : p.nameEn);
  const planned = new Set(promos.filter((p) => state(p) !== "ended").map((p) => p.specialDayId));
  const saved = typeof sp.saved === "string" ? promos.find((p) => p.id === sp.saved) : undefined;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[2rem] font-medium">{t("promotionsTitle")}</h1>
        <ButtonLink href="/admin/promotions/new">{t("newPromo")}</ButtonLink>
      </div>
      {saved && <p role="status" className="mt-4 border-l-[3px] border-ink-blue pl-2 text-sm text-ink-blue">{t("promoSaved", { name: name(saved) })}</p>}

      <section aria-labelledby="cal-h" className="mt-8">
        <h2 id="cal-h" className="text-xl font-medium">{t("calendar")}</h2>
        <p className="mt-1 text-sm">{t("calendarLead")}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {days.filter((d) => d.next).map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 border border-ink-blue bg-paper px-3 py-2 text-sm">
              <span>
                <b className="block">{name(d)}</b>
                <span className="text-xs">{dayFmt.format(new Date(`${d.next}T00:00:00Z`))}</span>
              </span>
              {planned.has(d.id) ? (
                <span className="text-[0.6875rem] uppercase tracking-[0.12em] text-ink-blue">{t("planned")}</span>
              ) : (
                <Link href={{ pathname: "/admin/promotions/new", query: { day: d.id } }} className="text-xs uppercase tracking-[0.12em]" aria-label={t("planFor", { day: name(d) })}>
                  {t("plan")}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="list-h" className="mt-10">
        <h2 id="list-h" className="text-xl font-medium">{t("allPromotions")}</h2>
        {promos.length === 0 ? (
          <p className="mt-3 border border-dashed border-ink-blue p-5 text-sm">{t("noPromotions")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[860px] border border-ink-blue bg-paper text-left text-sm">
              <caption className="sr-only">{t("allPromotions")}</caption>
              <thead className="bg-sky text-[0.6875rem] uppercase tracking-[0.12em] text-deep">
                <tr>
                  <th scope="col" className="p-2.5">{t("promoName")}</th>
                  <th scope="col" className="p-2.5">{t("discount")}</th>
                  <th scope="col" className="p-2.5">{t("when")}</th>
                  <th scope="col" className="p-2.5">{t("statusCol")}</th>
                  <th scope="col" className="p-2.5 text-right">{t("results")}</th>
                  <th scope="col" className="p-2.5"><span className="sr-only">{t("actionsCol")}</span></th>
                </tr>
              </thead>
              <tbody>
                {promos.map((p) => {
                  const s = state(p);
                  return (
                    <tr key={p.id} className="border-t border-hairline align-top">
                      <th scope="row" className="p-2.5 font-normal">
                        <Link href={`/admin/promotions/${p.id}`} className="font-semibold">{name(p)}</Link>
                        {p.stampCode && <span className="block text-[0.6875rem]">{t("withStamp")}</span>}
                      </th>
                      <td className="p-2.5">
                        {p.discountType === "percent" ? `${p.discountValue}%` : m(p.discountValue)} · {t(`scope.${p.scope}`)}
                      </td>
                      <td className="p-2.5">{fmt.format(new Date(p.startsAt))} – {fmt.format(new Date(Date.parse(p.endsAt) - 1))}</td>
                      <td className="p-2.5">
                        <span className={`inline-block border px-2 py-0.5 text-[0.6875rem] uppercase tracking-[0.12em] ${s === "live" ? "border-ink-blue bg-sky text-deep" : "border-dashed border-ink-blue text-ink-blue"}`}>
                          {t(`promoState.${s}`)}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">{t("ordersAndDiscount", { orders: p.ordersCount, discount: m(p.discountGivenMinor) })}</td>
                      <td className="p-2.5 text-right">
                        {s !== "ended" && (
                          <form action={togglePromotionAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="to" value={p.active ? "" : "on"} />
                            <Button type="submit" variant="ghost" aria-label={p.active ? t("pauseFor", { name: name(p) }) : t("resumeFor", { name: name(p) })}>
                              {p.active ? t("pause") : t("resume")}
                            </Button>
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
      </section>
    </>
  );
}
