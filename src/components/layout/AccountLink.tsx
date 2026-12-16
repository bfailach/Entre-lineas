"use client";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { TabIcon } from "./TabIcon";

/** "Sign in", or "My account" once signed in. `tab`: icon and short label for the phone tab bar. */
export function AccountLink({ className, tab }: { className?: string; tab?: boolean }) {
  const t = useTranslations("Header");
  const tt = useTranslations("TabBar");
  const { data, isPending } = authClient.useSession();
  const signedIn = !isPending && Boolean(data?.user);
  const label = signedIn ? (tab ? tt("account") : t("myAccount")) : t("signIn");
  return (
    <Link href={signedIn ? "/account" : "/sign-in"} className={className}>
      {tab && <TabIcon name="account" />}
      {tab ? <span className="max-w-full truncate">{label}</span> : label}
    </Link>
  );
}
