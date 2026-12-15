"use client";
import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { addToCart, type AddState } from "@/app/[locale]/cart/actions";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { Link } from "@/i18n/navigation";

export type OfferView = {
  id: string;
  kindLabel: string;
  conditionLabel: string;
  isUsed: boolean;
  price: string;
  originalPrice: string | null;
  promoName: string | null;
  etaRange: string;
  minutesToCutoff: number;
  sellerName: string;
  sellerKind: string;
  sellerRating: string;
  readers: number;
  extras: string[];
};

/** Copy chooser + buy box. Works without JavaScript: the buttons post a form. */
export function OfferPicker({ offers, header, footer }: { offers: OfferView[]; header: ReactNode; footer: ReactNode }) {
  const t = useTranslations("Book");
  const tc = useTranslations("Common");
  const [selected, setSelected] = useState(0);
  const [state, action, pending] = useActionState<AddState, FormData>(addToCart, { status: "idle" });
  const sel = offers[selected];

  return (
    <>
      <section aria-labelledby="book-title" className="min-w-0 flex-[1_1_380px]">
        {header}
        <hr className="my-5 border-0 border-t border-dashed border-ink-blue" />
        {offers.length > 0 ? (
          <fieldset>
            <legend className="mb-2.5 text-[0.6875rem] uppercase tracking-[0.14em]">{t("chooseCopy")}</legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
              {offers.slice(0, 6).map((o, i) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={i === selected}
                  onClick={() => setSelected(i)}
                  className={cx(
                    "min-h-11 cursor-pointer p-3 text-left text-xs leading-normal text-ink",
                    i === selected ? "border-2 border-ink-blue bg-card" : "border border-ink-blue/50 bg-paper",
                  )}
                >
                  <span className="block uppercase tracking-[0.1em] text-ink-blue">{o.kindLabel}</span>
                  <b className="text-base">{o.price}</b>
                  <span className="block">{o.conditionLabel}</span>
                  <span className="block truncate text-[0.6875rem]">{o.sellerName}</span>
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="border border-dashed border-ink-blue p-4 text-sm text-ink">{t("noOffers")}</p>
        )}
        {footer}
      </section>

      <aside aria-label={t("buyBox")} className="flex-[0_1_300px] self-start border border-ink-blue bg-paper p-5 text-[0.8125rem] leading-relaxed text-ink md:min-w-[260px]">
        {sel ? (
          <>
            <p className="text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue" aria-live="polite">
              {sel.kindLabel} · {sel.conditionLabel}
            </p>
            <p className="my-1 text-[1.875rem] text-ink-blue">
              {sel.price}
              {sel.originalPrice && <s className="ml-2 text-sm text-ink/70">{sel.originalPrice}</s>}
            </p>
            {sel.promoName && <p className="text-xs text-stamp">{t("promoApplied", { name: sel.promoName })}</p>}
            <p className="mt-2.5">
              <b>{t("arrives", { range: sel.etaRange })}</b> {t("deliverTo")}
            </p>
            {sel.minutesToCutoff > 0 && sel.minutesToCutoff < 24 * 60 && (
              <p className="text-xs">
                {t("orderWithin", { hours: Math.floor(sel.minutesToCutoff / 60), minutes: sel.minutesToCutoff % 60 })}
              </p>
            )}
            <p className="mt-2.5">
              {t("soldBy")} <b>{sel.sellerName}</b> · {sel.sellerKind} · ★ {sel.sellerRating}
            </p>
            {sel.readers > 0 && (
              <p className="mt-2.5 border border-dashed border-ink-blue px-2.5 py-2 text-xs text-ink-blue">
                {t("notesInCopy", { count: sel.readers })} <Link href="#marginalia">{t("previewNotes")}</Link>
              </p>
            )}
            <form action={action} className="mt-4 grid gap-2">
              <input type="hidden" name="listingId" value={sel.id} />
              <Button type="submit" name="intent" value="cart" disabled={pending} className="w-full">
                {t("addToCart")}
              </Button>
              <Button type="submit" name="intent" value="buy" variant="buy" disabled={pending} className="w-full">
                {t("buyNow")}
              </Button>
              <p aria-live="polite" className="min-h-4 text-xs text-ink-blue">
                {state.status === "added" && (
                  <>
                    {t("addedToCart")} <Link href="/cart">{t("viewCart")}</Link>
                  </>
                )}
              </p>
            </form>
            <Button variant="ghost" disabled aria-describedby="save-soon" className="w-full">{t("save")}</Button>
            <p id="save-soon" className="mt-1 text-[0.6875rem] uppercase tracking-[0.1em] text-ink-blue">{tc("comingSoon")}</p>
            <p className="mt-3.5 text-[0.6875rem] leading-normal">{t("protection")}</p>
          </>
        ) : (
          <p>{t("noOffers")}</p>
        )}
      </aside>
    </>
  );
}
