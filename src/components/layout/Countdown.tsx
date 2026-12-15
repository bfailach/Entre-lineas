"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/** "Ends in 08d 14h". Rendered on the client so pages stay cacheable. */
export function Countdown({ endsAt }: { endsAt: string }) {
  const t = useTranslations("Header");
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(endsAt).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [endsAt]);
  if (left === null) return null;
  const days = Math.floor(left / 86400_000);
  const hours = Math.floor((left % 86400_000) / 3600_000);
  return (
    <span className="border border-paper px-2 py-0.5">
      {t("endsIn", { days: String(days).padStart(2, "0"), hours: String(hours).padStart(2, "0") })}
    </span>
  );
}
