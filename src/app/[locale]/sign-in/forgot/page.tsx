import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth/PasswordReset";
import { smsAvailable } from "@/lib/sms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("forgotTitle"), robots: { index: false } };
}

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto max-w-[480px] px-4 pb-20 pt-12">
      <section className="border border-ink-blue bg-paper p-7">
        <ForgotPasswordForm phoneEnabled={smsAvailable()} />
      </section>
    </main>
  );
}
