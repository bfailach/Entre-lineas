"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, FieldError, TextField } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient, PASSKEY_CHALLENGE } from "@/lib/auth/client";

type Step = "form" | "totp" | "backup";

/** Where to go after signing in: ?next=/checkout, same-site paths only. */
function nextPath(): string {
  if (typeof window === "undefined") return "/account";
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : "/account";
}

export function SignInPanel({ googleEnabled }: { googleEnabled: boolean }) {
  const t = useTranslations("Auth");
  const router = useRouter();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [step, setStep] = useState<Step>("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isIn = tab === "in";
  const autofill = useRef<Promise<void>>(undefined);

  const done = () => {
    router.push(nextPath());
    router.refresh();
  };

  // Passkey autofill: browsers offer saved passkeys from the email field.
  useEffect(() => {
    if (typeof PublicKeyCredential === "undefined") return;
    // The button waits for this. Both share one challenge cookie and one browser
    // prompt, so a click while the autofill was still starting could fail.
    let ready = () => {};
    autofill.current = new Promise((resolve) => (ready = resolve));
    window.addEventListener(PASSKEY_CHALLENGE, () => ready(), { once: true });
    setTimeout(() => ready(), 3000);
    Promise.resolve(PublicKeyCredential.isConditionalMediationAvailable?.()).then((ok) => {
      if (!ok) return ready();
      void authClient.signIn.passkey({ autoFill: true }).then((r) => r?.data && done());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function withBusy(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  const onPasskey = () =>
    withBusy(async () => {
      await autofill.current;
      let r = await authClient.signIn.passkey();
      // The challenge was used up or replaced by the autofill request: one more try with a new one.
      if (r?.error && ["AUTHENTICATION_FAILED", "CHALLENGE_NOT_FOUND"].includes((r.error as { code?: string }).code ?? "")) r = await authClient.signIn.passkey();
      if (r?.error || !r?.data) setError(t("passkeyError"));
      else done();
    });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    const password = String(f.get("password") ?? "");
    return withBusy(async () => {
      if (isIn) {
        const r = await authClient.signIn.email({ email, password });
        if (r.error) return setError(t("error"));
        if ((r.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) return setStep("totp");
        done();
      } else {
        if (f.get("terms") !== "on") return setError(t("acceptRequired"));
        const r = await authClient.signUp.email({ email, password, name: String(f.get("name") ?? "") });
        if (r.error) return setError(r.error.message ?? t("error"));
        done();
      }
    });
  };

  const onVerify = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const code = String(f.get("code") ?? "").replace(/\s/g, "");
    const trustDevice = f.get("trust") === "on";
    return withBusy(async () => {
      const r =
        step === "totp"
          ? await authClient.twoFactor.verifyTotp({ code, trustDevice })
          : await authClient.twoFactor.verifyBackupCode({ code, trustDevice });
      if (r.error) return setError(t("error"));
      done();
    });
  };

  const tabBtn = (on: boolean, first: boolean) =>
    cx("min-h-11 flex-1 text-xs uppercase tracking-[0.12em]", !first && "border-l border-ink-blue", on ? "bg-ink-blue text-paper" : "bg-transparent text-ink-blue");

  if (step !== "form") {
    return (
      <form onSubmit={onVerify} className="grid gap-4" aria-labelledby="tfa">
        <h1 id="tfa" className="text-[1.75rem] font-medium">{t("twoStep")}</h1>
        <p className="text-[0.8125rem] leading-relaxed text-ink">{t("twoStepLead")}</p>
        <TextField
          key={step}
          name="code"
          label={step === "totp" ? t("code") : t("backupCode")}
          inputMode={step === "totp" ? "numeric" : "text"}
          autoComplete="one-time-code"
          pattern={step === "totp" ? "[0-9 ]{6,7}" : undefined}
          required
          autoFocus
          className="[&_input]:text-center [&_input]:text-[1.375rem] [&_input]:tracking-[0.4em]"
        />
        <Checkbox name="trust" label={t("trustDevice")} defaultChecked />
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? t("working") : t("verify")}</Button>
        <p className="flex flex-wrap gap-3 text-xs">
          <button type="button" className="min-h-11 underline" onClick={() => setStep(step === "totp" ? "backup" : "totp")}>
            {step === "totp" ? t("useBackup") : t("useApp")}
          </button>
          <button type="button" className="min-h-11 underline" onClick={() => { setStep("form"); setError(null); }}>
            {t("back")}
          </button>
        </p>
      </form>
    );
  }

  return (
    <div>
      <div className="mb-5 flex border border-ink-blue" role="group" aria-label={t("tabs")}>
        <button type="button" aria-pressed={isIn} onClick={() => { setTab("in"); setError(null); }} className={tabBtn(isIn, true)}>{t("signIn")}</button>
        <button type="button" aria-pressed={!isIn} onClick={() => { setTab("up"); setError(null); }} className={tabBtn(!isIn, false)}>{t("createAccount")}</button>
      </div>
      <h1 className="text-[1.75rem] font-medium">{isIn ? t("welcomeBack") : t("getCard")}</h1>
      <p className="mb-4 mt-2 text-[0.8125rem] leading-relaxed text-ink">{isIn ? t("signInLead") : t("createLead")}</p>
      {isIn && (
        <Button className="w-full" onClick={onPasskey} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="6" cy="7" r="4" />
            <path d="M9 9l7 7M13 13l2-2M11 11l2-2" />
          </svg>
          {t("passkey")}
        </Button>
      )}
      {googleEnabled && (
        <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={() => authClient.signIn.social({ provider: "google", callbackURL: nextPath() })}>
          {t("google")}
        </Button>
      )}
      <p className="my-4 flex items-center gap-2.5 text-[0.6875rem] uppercase tracking-[0.12em]" aria-hidden="true">
        <span className="flex-1 border-t border-dashed border-ink-blue" />
        {t("orEmail")}
        <span className="flex-1 border-t border-dashed border-ink-blue" />
      </p>
      <form onSubmit={onSubmit} className="grid gap-4" key={tab}>
        {!isIn && <TextField name="name" label={t("name")} autoComplete="name" required maxLength={80} />}
        <TextField name="email" type="email" label={t("email")} autoComplete={isIn ? "username webauthn" : "email"} required />
        <TextField
          name="password"
          type="password"
          label={t("password")}
          autoComplete={isIn ? "current-password" : "new-password"}
          minLength={isIn ? undefined : 12}
          maxLength={128}
          required
          hint={isIn ? undefined : t("passwordHint")}
        />
        {isIn && (
          <p className="-mt-2 text-xs">
            <Link href="/sign-in/forgot" className="inline-flex min-h-11 items-center underline">{t("forgot")}</Link>
          </p>
        )}
        {!isIn && <Checkbox name="terms" label={t("accept")} required />}
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" variant="deep" disabled={busy} className="w-full">
          {busy ? t("working") : isIn ? t("signIn") : t("createAccount")}
        </Button>
      </form>
    </div>
  );
}
