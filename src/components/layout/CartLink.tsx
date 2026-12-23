import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/auth/session";
import { cartCount } from "@/lib/commerce/cart";

/** Header cart link with the item count. Reads cookies, so render it inside <Suspense>. */
export async function CartLink({ className }: { className?: string }) {
  const t = await getTranslations("Header");
  const session = await getSession();
  const n = await cartCount(session?.user.id ?? null);
  return (
    <Link href="/cart" className={className} title={t("cart")}>
      <CartIcon />
      {n > 0 && (
        <span aria-hidden="true" className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sale px-1 text-[0.6875rem] font-semibold leading-none tracking-normal text-paper">
          {n}
        </span>
      )}
      <span className="sr-only">{t("cart")} · {n} {t("cartCount", { count: n })}</span>
    </Link>
  );
}

function CartIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 4h2.5l2.2 11h10.6L20.5 7.5H6.4M9.5 19.5h.01M17 19.5h.01" />
    </svg>
  );
}

export async function CartLinkFallback({ className }: { className?: string }) {
  const t = await getTranslations("Header");
  return (
    <Link href="/cart" className={className} aria-label={t("cart")}>
      <CartIcon />
    </Link>
  );
}
