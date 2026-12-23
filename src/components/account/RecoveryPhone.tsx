"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { FieldError, TextField } from "@/components/ui/Field";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { normalizeMobile } from "@/lib/phone";

/** Add, change or remove the phone that can reset a forgotten password. `phone` comes masked. */
export function RecoveryPhoneSection({ phone }: { phone: string | null }) {
  const t = useTranslations("Account");
  const ta = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "phone" | "code">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const showForm = step === "phone" || (step === "idle" && !phone);

  const message = (e: { status: number; code?: string }) =>
    e.status === 429 ? t("tooManyCodes")
    : e.code === "INVALID_PASSWORD" ? t("wrongPassword")
    : e.code === "SESSION_NOT_FRESH" ? t("notFresh")
    : t("error");

  async function call(path: string, body?: object) {
    setBusy(true);
    setError(null);
    const r = await authClient.$fetch(path, { method: "POST", body });
    setBusy(false);
    return r.error;
  }

  const sendCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const typed = String(f.get("phone") ?? "");
    if (!normalizeMobile(typed)) return setError(ta("phoneInvalid"));
    const err = await call("/recovery-phone/add", { phone: typed, password: String(f.get("password") ?? "") || undefined, locale });
    if (err) return setError(message(err));
    setStep("code");
  };

  const confirm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    const err = await call("/recovery-phone/confirm", { code });
    if (err) return setError(err.status === 400 ? ta("codeInvalid") : message(err));
    setStep("idle");
    router.refresh();
  };

  const remove = async () => {
    const err = await call("/recovery-phone/remove");
    if (err) return setError(message(err));
    router.refresh();
  };

  const cancel = (
    <Button variant="ghost" onClick={() => { setStep("idle"); setError(null); }}>{t("cancel")}</Button>
  );

  return (
    <div>
      <h3 className="text-sm font-semibold">{t("recoveryPhone")}</h3>
      <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink">{phone ? t("recoveryPhoneOn", { phone }) : t("recoveryPhoneOff")}</p>

      {step === "idle" && phone && (
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="ghost" onClick={() => setStep("phone")}>{t("replacePhone")}</Button>
          <Button variant="ghost" disabled={busy} onClick={remove}>{t("remove")}</Button>
        </div>
      )}

      {showForm && (
        <form onSubmit={sendCode} className="mt-3 grid max-w-sm gap-3">
          <TextField name="phone" type="tel" label={ta("phone")} hint={ta("phoneHint")} autoComplete="tel" required maxLength={30} />
          <TextField name="password" type="password" label={t("passwordToConfirm")} autoComplete="current-password" maxLength={128} />
          <Button type="submit" disabled={busy}>{t("sendPhoneCode")}</Button>
          {phone && cancel}
        </form>
      )}

      {step === "code" && (
        <form onSubmit={confirm} className="mt-3 grid max-w-sm gap-3">
          <p role="status" className="text-[0.8125rem] text-ink">{t("phoneCodeSent")}</p>
          <TextField name="code" label={t("confirmCode")} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus />
          <Button type="submit" disabled={busy}>{t("savePhone")}</Button>
          {cancel}
        </form>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
