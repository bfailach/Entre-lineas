"use client";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { FieldError, TextField } from "@/components/ui/Field";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

export function PasskeysSection() {
  const t = useTranslations("Account");
  const { data: passkeys, isPending, refetch } = authClient.useListPasskeys();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <div>
      <h3 className="text-sm font-semibold">{t("passkeys")}</h3>
      <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink">{t("passkeysLead")}</p>
      <ul className="mt-3 grid gap-2 text-[0.8125rem] text-ink">
        {!isPending && !passkeys?.length && <li>{t("noPasskeys")}</li>}
        {passkeys?.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 border border-ink-blue/50 bg-card px-3 py-2">
            <span>
              {p.name ?? "Passkey"} · {new Date(p.createdAt).toLocaleDateString()}
            </span>
            <Button
              variant="ghost"
              className="min-h-9 px-3 py-1"
              onClick={async () => {
                await authClient.passkey.deletePasskey({ id: p.id });
                refetch();
              }}
            >
              {t("remove")}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        className="mt-3"
        onClick={async () => {
          const r = await authClient.passkey.addPasskey({ name: navigator.platform || undefined });
          setMsg(r?.error ? { ok: false, text: t("error") } : { ok: true, text: t("passkeyAdded") });
          refetch();
        }}
      >
        {t("addPasskey")}
      </Button>
      {msg && (msg.ok ? <p role="status" className="mt-2 text-xs">{msg.text}</p> : <FieldError>{msg.text}</FieldError>)}
    </div>
  );
}

export function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const t = useTranslations("Account");
  const router = useRouter();
  const [setup, setSetup] = useState<{ qr: string; secret: string; backupCodes: string[] } | null>(null);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setBusy(true);
    setError(null);
    const r = await authClient.twoFactor.enable(password ? { password } : ({} as { password: string }));
    setBusy(false);
    if (r.error || !r.data || r.data.method !== "totp") return setError(t("error"));
    const secret = new URL(r.data.totpURI).searchParams.get("secret") ?? "";
    const qr = await QRCode.toString(r.data.totpURI, { type: "svg", margin: 1, color: { dark: "#142C78", light: "#FBFAF7" } });
    setSetup({ qr, secret, backupCodes: r.data.backupCodes });
  };

  const confirm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    setBusy(true);
    setError(null);
    const r = await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (r.error) return setError(t("error"));
    setVerified(true);
  };

  const disable = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    const r = await authClient.twoFactor.disable(password ? { password } : ({} as { password: string }));
    if (r.error) return setError(t("error"));
    router.refresh();
  };

  return (
    <div>
      <h3 className="text-sm font-semibold">{t("twoFactor")}</h3>
      <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink">{enabled ? t("twoFactorOn") : t("twoFactorOff")}</p>

      {enabled && !setup && (
        <form onSubmit={disable} className="mt-3 grid max-w-sm gap-3">
          <TextField name="password" type="password" label={t("passwordToConfirm")} autoComplete="current-password" />
          <Button type="submit" variant="ghost">{t("disable2fa")}</Button>
        </form>
      )}

      {!enabled && !setup && (
        <form onSubmit={start} className="mt-3 grid max-w-sm gap-3">
          <TextField name="password" type="password" label={t("passwordToConfirm")} autoComplete="current-password" />
          <Button type="submit" disabled={busy}>{t("enable2fa")}</Button>
        </form>
      )}

      {setup && !verified && (
        <div className="mt-3 grid gap-3">
          <p className="text-[0.8125rem] text-ink">{t("scanQr")}</p>
          <div className="w-44 border border-ink-blue" role="img" aria-label="QR" dangerouslySetInnerHTML={{ __html: setup.qr }} />
          <p className="text-xs text-ink">
            {t("secretKey")}: <code className="break-all">{setup.secret}</code>
          </p>
          <form onSubmit={confirm} className="grid max-w-sm gap-3">
            <TextField name="code" label={t("confirmCode")} inputMode="numeric" autoComplete="one-time-code" required />
            <Button type="submit" disabled={busy}>{t("confirm")}</Button>
          </form>
        </div>
      )}

      {setup && verified && (
        <div className="mt-3 border border-dashed border-ink-blue bg-card p-4">
          <p className="text-[0.8125rem] text-ink">{t("backupCodes")}</p>
          <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm text-ink">
            {setup.backupCodes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <Button className="mt-3" onClick={() => { setSetup(null); router.refresh(); }}>{t("done")}</Button>
        </div>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function SignOutButton() {
  const t = useTranslations("Account");
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      {t("signOut")}
    </Button>
  );
}
