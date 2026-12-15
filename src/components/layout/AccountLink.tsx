"use client";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

export function AccountLink({ className }: { className?: string }) {
  const t = useTranslations("Header");
  const { data, isPending } = authClient.useSession();
  if (!isPending && data?.user) {
    return (
      <Link href="/account" className={className}>
        {t("myAccount")}
      </Link>
    );
  }
  return (
    <Link href="/sign-in" className={className}>
      {t("signIn")}
    </Link>
  );
}
