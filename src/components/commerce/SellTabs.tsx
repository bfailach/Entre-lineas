"use client";
import { cx } from "@/components/ui/cx";
import { Link, usePathname } from "@/i18n/navigation";

/** Section tabs for a panel; `root` is the overview tab, current only on its own path. */
export function SellTabs({ label, tabs, root = "/sell" }: { label: string; tabs: { href: string; label: string }[]; root?: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="mt-3 flex flex-wrap gap-6 border-b border-ink-blue text-xs uppercase tracking-[0.12em]">
      {tabs.map((t) => {
        const current = t.href === root ? path === root : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={cx("-mb-px border-b-2 px-1 pb-2 no-underline", current ? "border-ink-blue font-semibold" : "border-transparent hover:border-ink-blue")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
