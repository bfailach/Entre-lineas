"use client";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

/** "Sign in", or "My account" once signed in. */
export function AccountLink({ className, onClick, icon }: { className?: string; icon?: boolean; onClick?: () => void }) {
  const t = useTranslations("Header");
  const { data, isPending } = authClient.useSession();
  const signedIn = !isPending && Boolean(data?.user);
  const label = signedIn ? t("myAccount") : t("signIn");
  if (icon) {
    return (
      <Link href={signedIn ? "/account" : "/sign-in"} className={className} onClick={onClick} title={label} aria-label={label}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill={signedIn ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6" />
        </svg>
      </Link>
    );
  }
  return (
    <Link href={signedIn ? "/account" : "/sign-in"} className={className} onClick={onClick}>
      {label}
    </Link>
  );
}
