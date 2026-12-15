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
      {t("cart")} · {n}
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
