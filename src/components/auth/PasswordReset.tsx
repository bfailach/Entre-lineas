"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { FieldError, TextField } from "@/components/ui/Field";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { normalizeMobile } from "@/lib/phone";

const lead = "text-[0.8125rem] leading-relaxed text-ink";
const field = (e: FormEvent<HTMLFormElement>, name: string) => String(new FormData(e.currentTarget).get(name) ?? "");

/**
 * Step 1: ask for a link by email or a code by text. The answer is the same
 * whether or not the email or number has an account.
 */
export function ForgotPasswordForm({ phoneEnabled }: { phoneEnabled: boolean }) {
  const t = useTranslations("Auth");
  const [by, setBy] = useState<"email" | "phone">("email");
  // Set once the phone's code is accepted: the same single-use token an emailed link carries.
  const [token, setToken] = useState<string | null>(null);

  if (token) return <ResetPasswordForm token={token} invalid={false} onRestart={() => setToken(null)} />;

  const tab = (value: "email" | "phone") => (
    <button
      type="button"
      aria-pressed={by === value}
      onClick={() => setBy(value)}
      className={cx("min-h-11 flex-1 text-xs uppercase tracking-[0.12em]", value === "phone" && "border-l border-ink-blue", by === value ? "bg-ink-blue text-paper" : "bg-transparent text-ink-blue")}
    >
      {value === "email" ? t("byEmail") : t("byPhone")}
    </button>
  );
  return (
    <div className="grid gap-4">
      <h1 className="text-[1.75rem] font-medium">{t("forgotTitle")}</h1>
      {phoneEnabled && (
        <div className="flex border border-ink-blue" role="group" aria-label={t("resetBy")}>
          {tab("email")}
          {tab("phone")}
        </div>
      )}
      {by === "email" ? <ByEmail /> : <ByPhone onToken={setToken} />}
      <Link href="/sign-in" className="inline-flex min-h-11 items-center text-xs underline">{t("backToSignIn")}</Link>
    </div>
  );
}

function ByEmail() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = field(e, "email");
    setState("busy");
    const r = await authClient.requestPasswordReset({ email, redirectTo: `/${locale}/sign-in/reset` });
    // Too many tries is the only error worth showing; anything else would hint whether the account exists.
    setState(r.error?.status === 429 ? "error" : "sent");
  };

  if (state === "sent") return <p role="status" className={lead}>{t("linkSent")}</p>;
  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <p className={lead}>{t("forgotLead")}</p>
      <TextField name="email" type="email" label={t("email")} autoComplete="email" required />
      {state === "error" && <FieldError>{t("tooMany")}</FieldError>}
      <Button type="submit" variant="deep" disabled={state === "busy"} className="w-full">
        {state === "busy" ? t("working") : t("sendLink")}
      </Button>
    </form>
  );
}

function ByPhone({ onToken }: { onToken: (token: string) => void }) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const askCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = field(e, "phone");
    setPhone(typed);
    if (!normalizeMobile(typed)) return setError(t("phoneInvalid"));
    setBusy(true);
    setError(null);
    const r = await authClient.$fetch("/recovery-phone/forgot", { method: "POST", body: { phone: typed, locale } });
    setBusy(false);
    if (r.error) return setError(r.error.status === 429 ? t("tooMany") : t("tryAgain"));
    setStep("code");
  };

  const checkCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = field(e, "code").replace(/\s/g, "");
    setBusy(true);
    setError(null);
    const r = await authClient.$fetch<{ token: string }>("/recovery-phone/verify", { method: "POST", body: { phone, code } });
    setBusy(false);
    if (r.data) return onToken(r.data.token);
    setError(r.error.status === 429 ? t("tooMany") : r.error.status === 400 ? t("codeInvalid") : t("tryAgain"));
  };

  // The keys keep React from reusing the phone input, number and all, as the code input.
  if (step === "code") {
    return (
      <form key="code" onSubmit={checkCode} className="grid gap-4">
        <p role="status" className={lead}>{t("codeSent")}</p>
        <TextField
          name="code"
          label={t("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          required
          autoFocus
          className="[&_input]:text-center [&_input]:text-[1.375rem] [&_input]:tracking-[0.4em]"
        />
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" variant="deep" disabled={busy} className="w-full">{busy ? t("working") : t("checkCode")}</Button>
        <p className="text-xs leading-relaxed text-ink">{t("noCode")}</p>
        <button type="button" className="min-h-11 text-left text-xs underline" onClick={() => { setStep("phone"); setError(null); }}>
          {t("changePhone")}
        </button>
      </form>
    );
  }
  return (
    <form key="phone" onSubmit={askCode} className="grid gap-4">
      <p className={lead}>{t("phoneLead")}</p>
      <TextField name="phone" type="tel" label={t("phone")} hint={t("phoneHint")} autoComplete="tel" defaultValue={phone} required maxLength={30} error={error ?? undefined} />
      <Button type="submit" variant="deep" disabled={busy} className="w-full">{busy ? t("working") : t("sendCode")}</Button>
    </form>
  );
}

/**
 * Step 2: choose the new password. The emailed link lands here with ?token=;
 * the phone path shows it in place and passes onRestart.
 */
export function ResetPasswordForm({ token, invalid, onRestart }: { token: string | null; invalid: boolean; onRestart?: () => void }) {
  const t = useTranslations("Auth");
  const [state, setState] = useState<"idle" | "busy" | "done" | "invalid">(invalid || !token ? "invalid" : "idle");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const newPassword = field(e, "password");
    setState("busy");
    setError(null);
    const r = await authClient.resetPassword({ newPassword, token: token! });
    if (!r.error) return setState("done");
    if (r.error.code === "INVALID_TOKEN") return setState("invalid");
    // The token is still good: let the reader try again.
    setError(r.error.status === 429 ? t("tooMany") : r.error.code === "PASSWORD_COMPROMISED" ? t("passwordLeaked") : t("tryAgain"));
    setState("idle");
  };

  if (state === "invalid" || state === "done") {
    return (
      <div className="grid gap-4">
        <h1 className="text-[1.75rem] font-medium">{t("resetTitle")}</h1>
        <p role="status" className={lead}>{state === "done" ? t("resetDone") : onRestart ? t("resetExpired") : t("resetInvalid")}</p>
        {state === "done" ? (
          <ButtonLink href="/sign-in">{t("signIn")}</ButtonLink>
        ) : onRestart ? (
          <Button onClick={onRestart}>{t("startAgain")}</Button>
        ) : (
          <ButtonLink href="/sign-in/forgot">{t("askAgain")}</ButtonLink>
        )}
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-labelledby="reset-h">
      <h1 id="reset-h" className="text-[1.75rem] font-medium">{t("resetTitle")}</h1>
      <TextField name="password" type="password" label={t("newPassword")} autoComplete="new-password" minLength={12} maxLength={128} required autoFocus={Boolean(onRestart)} hint={t("passwordHint")} />
      {error && <FieldError>{error}</FieldError>}
      <Button type="submit" variant="deep" disabled={state === "busy"} className="w-full">
        {state === "busy" ? t("working") : t("savePassword")}
      </Button>
    </form>
  );
}
