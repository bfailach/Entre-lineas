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
    <Link href="/cart" className={className}>
      {/* Phones: a bag with the count; wider screens: "Cart · n". */}
      <span aria-hidden="true" className="flex items-center gap-1.5 md:hidden">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4h2.5l2.2 11h10.6L20.5 7.5H6.4M9.5 19.5h.01M17 19.5h.01" />
        </svg>
        {n}
      </span>
      <span className="sr-only md:hidden">{t("cart")} · {n}</span>
      <span className="hidden md:inline">{t("cart")} · {n}</span>
      <span className="sr-only"> {t("cartCount", { count: n })}</span>
    </Link>
  );
}

export async function CartLinkFallback({ className }: { className?: string }) {
  const t = await getTranslations("Header");
  return (
    <Link href="/cart" className={className}>
      {t("cart")}
    </Link>
  );
}
