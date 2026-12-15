import { getTranslations } from "next-intl/server";
import { cx } from "@/components/ui/cx";

/** Order and package status as text plus a border style, never color alone. */
export async function StatusTag({ status }: { status: string }) {
  const t = await getTranslations("Status");
  const bad = ["cancelled", "refunded", "returned", "payout_failed", "payout_reversed"].includes(status);
  const good = ["paid", "delivered", "shipped", "in_transit", "preparing", "partially_shipped"].includes(status);
  return (
    <span
      className={cx(
        "inline-block border px-2 py-0.5 text-[0.6875rem] uppercase tracking-[0.12em]",
        bad ? "border-stamp text-stamp" : good ? "border-ink-blue bg-sky text-deep" : "border-dashed border-ink-blue text-ink-blue",
      )}
    >
      {t(status as "paid")}
    </span>
  );
}
