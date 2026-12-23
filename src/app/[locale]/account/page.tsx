import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { ReaderSettingsForm } from "@/components/account/ReaderSettingsForm";
import { RecoveryPhoneSection } from "@/components/account/RecoveryPhone";
import { PasskeysSection, SignOutButton, TwoFactorSection } from "@/components/account/SecurityPanel";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { isAdmin } from "@/lib/admin/guard";
import { maskedRecoveryPhone } from "@/lib/auth/recovery-phone";
import { getSession } from "@/lib/auth/session";
import { defaultReaderSettings } from "@/lib/reader-settings";
import { smsAvailable } from "@/lib/sms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: t("title"), robots: { index: false } };
}

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-96 animate-pulse border border-ink-blue bg-paper" />}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: "/sign-in", locale });
  const t = await getTranslations("Account");
  const [saved, admin, phone] = await Promise.all([db.query.userSettings.findFirst({ where: eq(userSettings.userId, session.user.id) }), isAdmin(session.user.id), maskedRecoveryPhone(session.user.id)]);
  const settings = saved
    ? { textScale: saved.textScale, highContrast: saved.highContrast, dyslexiaFont: saved.dyslexiaFont, reduceMotion: saved.reduceMotion }
    : defaultReaderSettings;

  const box = "border border-ink-blue bg-paper p-6";
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink-blue pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-stamp">{t("title")}</p>
          <h1 className="mt-1.5 text-[2.25rem] font-medium">{t("hello", { name: session.user.name })}</h1>
          <p className="text-sm text-ink">{session.user.email}</p>
        </div>
        <SignOutButton />
      </div>
      <nav aria-label={t("shortcuts")} className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href="/account/orders" variant="ghost">{t("yourOrders")}</ButtonLink>
        <ButtonLink href="/account/card" variant="ghost">{t("readerCard")}</ButtonLink>
        <ButtonLink href="/saved" variant="ghost">{t("saved")}</ButtonLink>
        <ButtonLink href="/account/copies" variant="ghost">{t("copies")}</ButtonLink>
        <ButtonLink href="/cart" variant="ghost">{t("yourCart")}</ButtonLink>
        <ButtonLink href="/sell" variant="ghost">{t("sellerPanel")}</ButtonLink>
        {admin && <ButtonLink href="/admin" variant="ghost">{t("adminPanel")}</ButtonLink>}
      </nav>
      <section aria-labelledby="sec" className={`mt-8 grid gap-8 ${box}`}>
        <h2 id="sec" className="text-xl font-medium">{t("security")}</h2>
        <PasskeysSection />
        <TwoFactorSection enabled={Boolean(session.user.twoFactorEnabled)} />
        {(phone || smsAvailable()) && <RecoveryPhoneSection phone={phone} />}
      </section>
      <section aria-labelledby="rs" className={`mt-8 ${box}`}>
        <h2 id="rs" className="text-xl font-medium">{t("readerSettings")}</h2>
        <p className="mb-4 mt-1 text-[0.8125rem] text-ink">{t("readerLead")}</p>
        <ReaderSettingsForm initial={settings} />
      </section>
    </>
  );
}
