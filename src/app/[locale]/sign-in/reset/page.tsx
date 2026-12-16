import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/PasswordReset";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  // The URL carries a token: keep it out of search results and Referer headers.
  return { title: t("resetTitle"), robots: { index: false }, referrer: "no-referrer" };
}

export default function ResetPasswordPage({ searchParams }: PageProps<"/[locale]/sign-in/reset">) {
  return (
    <main className="mx-auto max-w-[480px] px-4 pb-20 pt-12">
      <section className="border border-ink-blue bg-paper p-7">
        <Suspense fallback={<div aria-busy="true" className="h-48 animate-pulse bg-paper" />}>
          <Reset searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function Reset({ searchParams }: { searchParams: PageProps<"/[locale]/sign-in/reset">["searchParams"] }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && /^[\w-]{10,200}$/.test(sp.token) ? sp.token : null;
  // Better Auth sends ?error=INVALID_TOKEN when the link is expired or used.
  return <ResetPasswordForm token={token} invalid={typeof sp.error === "string"} />;
}
