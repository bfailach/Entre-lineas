"use client";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

/** "Sign in", or "My account" once signed in. */
export function AccountLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  const t = useTranslations("Header");
  const { data, isPending } = authClient.useSession();
  const signedIn = !isPending && Boolean(data?.user);
  return (
    <Link href={signedIn ? "/account" : "/sign-in"} className={className} onClick={onClick}>
      {signedIn ? t("myAccount") : t("signIn")}
    </Link>
  );
}
