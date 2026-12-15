"use client";
import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

/** Re-checks a pending payment a few times while the provider's notification arrives. */
export function AutoRefresh({ seconds, max = 12 }: { seconds: number; max?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > max) return clearInterval(id);
      router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds, max]);
  return null;
}
