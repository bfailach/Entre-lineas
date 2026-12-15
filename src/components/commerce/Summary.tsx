import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import type { Quote } from "@/lib/commerce/quote";
import { formatMoney } from "@/lib/money";

/** Totals box shared by the cart and checkout. */
export async function OrderSummary({ quote, shippingKnown, children }: { quote: Quote; shippingKnown: boolean; children?: ReactNode }) {
  const t = await getTranslations("Cart");
  const locale = await getLocale();
  const m = (n: number) => formatMoney(n, quote.currency, locale);
  return (
    <aside aria-labelledby="summary-h" className="self-start border border-ink-blue bg-paper p-5 text-sm text-ink">
      <h2 id="summary-h" className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("summary")}</h2>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
        <dt>{t("items", { count: quote.itemCount })}</dt>
        <dd className="text-right">{m(quote.subtotalMinor)}</dd>
        {quote.discountMinor > 0 && (
          <>
            <dt className="text-stamp">{t("savings")}</dt>
            <dd className="text-right text-stamp">−{m(quote.discountMinor)}</dd>
          </>
        )}
        <dt>{t("shipping")}</dt>
        <dd className="text-right">{shippingKnown ? (quote.shippingMinor === 0 ? t("free") : m(quote.shippingMinor)) : t("atCheckout")}</dd>
        <div className="col-span-2 mt-2 flex items-baseline justify-between gap-4 border-t border-ink-blue pt-2">
          <dt className="font-semibold">{t("total")}</dt>
          <dd className="text-lg font-semibold text-ink-blue">{m(shippingKnown ? quote.totalMinor : quote.totalMinor - quote.shippingMinor)}</dd>
        </div>
      </dl>
      {children}
    </aside>
  );
}
