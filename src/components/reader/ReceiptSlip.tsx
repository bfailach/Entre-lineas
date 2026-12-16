import { getLocale, getTranslations } from "next-intl/server";
import { Cover } from "@/components/book/Cover";
import { Stamp, stampLook } from "@/components/ui/Stamp";
import type { Receipt } from "@/lib/reader/receipts";

/** The order slip as printed: books, stamps and totals. No prices, no address. */
export async function ReceiptSlip({ r }: { r: Receipt }) {
  const t = await getTranslations("Receipt");
  const tc = await getTranslations("Condition");
  const locale = await getLocale();
  const fmt = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-US", { dateStyle: "long", timeZone: "America/Bogota" });
  return (
    <article aria-labelledby="slip-h" className="relative mx-auto max-w-[520px] border border-ink-blue bg-paper p-7 shadow-[8px_8px_0_rgb(31_63_168/0.15)] print:shadow-none">
      <p className="flex justify-between text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
        <span>Entre líneas</span>
        <span>{r.orderNumber}</span>
      </p>
      <h1 id="slip-h" className="mt-4 text-[1.625rem] font-medium">{t("heading", { name: r.readerName })}</h1>
      <p className="text-xs">{t("meta", { date: fmt.format(new Date(r.placedAt)), card: String(r.cardNumber).padStart(4, "0") })}</p>
      <ul className="mt-5 grid gap-3 border-y border-dashed border-ink-blue py-4">
        {r.books.map((b, i) => (
          <li key={i} className="grid grid-cols-[40px_1fr] items-center gap-3 text-sm">
            <Cover title={b.title} style={b.coverStyle} />
            <span>
              <b>{b.title}</b>
              {b.author && <span className="block text-xs">{b.author}</span>}
              <span className="block text-xs text-ink-blue">{t("line", { condition: b.condition === "new" ? tc("new") : tc("used"), city: b.sellerCity })}</span>
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt>{t("thisOrder")}</dt>
        <dd className="text-right">{t("books", { count: r.stats.orderBooks })}</dd>
        {r.stats.orderUsed > 0 && (
          <>
            <dt>{t("secondLife")}</dt>
            <dd className="text-right">{t("books", { count: r.stats.orderUsed })}</dd>
          </>
        )}
        {r.stats.orderNotes > 0 && (
          <>
            <dt>{t("inherited")}</dt>
            <dd className="text-right">{t("notes", { count: r.stats.orderNotes })}</dd>
          </>
        )}
        <dt>{t("allTime")}</dt>
        <dd className="text-right">{t("books", { count: r.stats.totalBooks })}</dd>
      </dl>
      {r.stamps.length > 0 && (
        <div className="mt-5">
          <p className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">{t("stampsEarned")}</p>
          <ul className="mt-3 flex flex-wrap gap-4">
            {r.stamps.map((s, i) => (
              <li key={s.code}>
                <Stamp tone={i === 0 ? "red" : "blue"} rotate={i % 2 ? 7 : -7} size={88} {...stampLook(s.code, s.kind)}>
                  {locale === "es" ? s.labelEs : s.labelEn}
                </Stamp>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div aria-hidden="true" className="barcode mt-6 h-6" />
    </article>
  );
}
