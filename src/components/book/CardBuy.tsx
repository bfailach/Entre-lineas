"use client";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { addToCart, type AddState } from "@/app/[locale]/cart/actions";
import { Link } from "@/i18n/navigation";
import { cx } from "@/components/ui/cx";

const btn =
  "inline-flex min-h-10 items-center justify-center border py-2 text-[0.6875rem] font-medium uppercase leading-tight tracking-[0.08em] no-underline cursor-pointer transition-colors disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:text-ink-blue/60";

/**
 * Add to cart and Buy now on a book card, for one copy the server picked (the cheapest, or the
 * most-read on a notes shelf) and named in the line above the buttons. Sits above the card's
 * stretched title link so the rest of the card still opens the book. Works without JavaScript.
 */
export function CardBuy({ listingId, copy, title }: { listingId: string | null; copy: string | null; title: string }) {
  const t = useTranslations("Book");
  const [state, action, pending] = useActionState<AddState, FormData>(addToCart, { status: "idle" });
  const off = !listingId || pending;
  return (
    <form action={action} className="relative z-10 mt-auto grid gap-1.5 pt-2.5">
      {listingId && <input type="hidden" name="listingId" value={listingId} />}
      <p className="text-[0.6875rem] leading-snug text-ink-blue">{listingId ? copy : t("soldOut")}</p>
      <div className="flex gap-1.5">
        <button
          type="submit"
          name="intent"
          value="cart"
          disabled={off}
          aria-label={`${t("addToCart")}: ${title}`}
          title={t("addToCart")}
          className={cx(btn, "w-10 shrink-0 border-ink-blue bg-transparent text-ink-blue hover:bg-paper")}
        >
          {/* Same cart as the header's. */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 4h2.5l2.2 11h10.6L20.5 7.5H6.4M9.5 19.5h.01M17 19.5h.01" />
          </svg>
        </button>
        <button type="submit" name="intent" value="buy" disabled={off} aria-label={`${t("buyNow")}: ${title}`} className={cx(btn, "min-w-0 flex-1 whitespace-nowrap px-1 border-stamp bg-stamp text-paper hover:brightness-95 hover:text-paper")}>
          {t("buyNow")}
        </button>
      </div>
      <p aria-live="polite" className="empty:hidden text-[0.6875rem] text-ink-blue">
        {state.status === "added" && (
          <>
            {t("addedShort")} <Link href="/cart">{t("viewCart")}</Link>
          </>
        )}
      </p>
    </form>
  );
}
