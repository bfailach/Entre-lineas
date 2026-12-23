"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FieldError, TextField } from "@/components/ui/Field";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

/** Step 1: ask for a reset link. The answer is the same whether or not the email has an account. */
export function ForgotPasswordForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setState("busy");
    const r = await authClient.requestPasswordReset({ email, redirectTo: `/${locale}/sign-in/reset` });
    // Too many tries is the only error worth showing; anything else would hint whether the account exists.
    setState(r.error?.status === 429 ? "error" : "sent");
  };

  if (state === "sent") {
    return (
      <div className="grid gap-4">
        <h1 className="text-[1.75rem] font-medium">{t("forgotTitle")}</h1>
        <p role="status" className="text-[0.8125rem] leading-relaxed text-ink">{t("linkSent")}</p>
        <Link href="/sign-in" className="text-xs underline">{t("backToSignIn")}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-labelledby="forgot-h">
      <h1 id="forgot-h" className="text-[1.75rem] font-medium">{t("forgotTitle")}</h1>
      <p className="text-[0.8125rem] leading-relaxed text-ink">{t("forgotLead")}</p>
      <TextField name="email" type="email" label={t("email")} autoComplete="email" required />
      {state === "error" && <FieldError>{t("tooMany")}</FieldError>}
      <Button type="submit" variant="deep" disabled={state === "busy"} className="w-full">
        {state === "busy" ? t("working") : t("sendLink")}
      </Button>
      <Link href="/sign-in" className="text-xs underline">{t("backToSignIn")}</Link>
    </form>
  );
}

/** Step 2: the emailed link lands here with ?token=; choose the new password. */
export function ResetPasswordForm({ token, invalid }: { token: string | null; invalid: boolean }) {
  const t = useTranslations("Auth");
  const [state, setState] = useState<"idle" | "busy" | "done" | "invalid">(invalid || !token ? "invalid" : "idle");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const newPassword = String(new FormData(e.currentTarget).get("password") ?? "");
    setState("busy");
    setError(null);
    const r = await authClient.resetPassword({ newPassword, token: token! });
    if (!r.error) return setState("done");
    if (r.error.code === "INVALID_TOKEN") return setState("invalid");
    // The link is still good: let the reader try again.
    setError(r.error.status === 429 ? t("tooMany") : r.error.code === "PASSWORD_COMPROMISED" ? t("passwordLeaked") : t("tryAgain"));
    setState("idle");
  };

  if (state === "invalid" || state === "done") {
    return (
      <div className="grid gap-4">
        <h1 className="text-[1.75rem] font-medium">{t("resetTitle")}</h1>
        <p role="status" className="text-[0.8125rem] leading-relaxed text-ink">{state === "done" ? t("resetDone") : t("resetInvalid")}</p>
        {state === "done" ? <ButtonLink href="/sign-in">{t("signIn")}</ButtonLink> : <ButtonLink href="/sign-in/forgot">{t("askAgain")}</ButtonLink>}
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-labelledby="reset-h">
      <h1 id="reset-h" className="text-[1.75rem] font-medium">{t("resetTitle")}</h1>
      <TextField name="password" type="password" label={t("newPassword")} autoComplete="new-password" minLength={12} maxLength={128} required hint={t("passwordHint")} />
      {error && <FieldError>{error}</FieldError>}
      <Button type="submit" variant="deep" disabled={state === "busy"} className="w-full">
        {state === "busy" ? t("working") : t("savePassword")}
      </Button>
    </form>
  );
}
