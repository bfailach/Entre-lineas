import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { SignInPanel } from "@/components/auth/SignInPanel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("signIn"), robots: { index: false } };
}

export default function SignInPage() {
  const t = useTranslations("Auth");
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <main className="mx-auto flex max-w-[1100px] flex-wrap items-start justify-center gap-14 px-4 pb-20 pt-12 md:px-8">
      <section className="w-full max-w-[440px] border border-ink-blue bg-paper p-7">
        <SignInPanel googleEnabled={googleEnabled} />
      </section>
      <aside aria-labelledby="card-h" className="w-full max-w-[400px]">
        <h2 id="card-h" className="mb-3 text-[0.6875rem] uppercase tracking-[0.14em]">{t("cardWaiting")}</h2>
        <div className="border border-ink-blue bg-paper p-5 text-xs text-ink shadow-[8px_8px_0_rgb(31_63_168/0.15)]">
          <p className="flex justify-between text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue">
            <span>{t("cardTitle")}</span>
            <span>№ ----</span>
          </p>
          <p className="mt-3.5 text-[1.625rem] text-ink-blue">{t("yourName")}</p>
          <p className="mt-2.5 leading-relaxed">{t("cardLead")}</p>
          <div aria-hidden="true" className="barcode mt-4 h-7" />
        </div>
        <ul className="mt-5 space-y-1.5 text-xs leading-relaxed text-ink">
          <li>{t("point1")}</li>
          <li>{t("point2")}</li>
          <li>{t("point3")}</li>
          <li>{t("point4")}</li>
        </ul>
      </aside>
    </main>
  );
}
