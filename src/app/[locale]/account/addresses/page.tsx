import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ADDRESS_ERRORS, AddressForm } from "@/components/commerce/AddressForm";
import { FieldError } from "@/components/ui/Field";
import { Link, redirect } from "@/i18n/navigation";
import { getDeliverTo } from "@/lib/commerce/deliver-to";
import { getSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Addresses");
  return { title: t("title"), robots: { index: false } };
}

export default function AddressesPage({ searchParams }: PageProps<"/[locale]/account/addresses">) {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10 md:px-8">
      <Suspense fallback={<div aria-busy="true" className="h-72 animate-pulse border border-ink-blue bg-paper" />}>
        <Addresses searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** The reader's saved addresses and a form for a new one. The header's "Deliver to" chooses between them. */
async function Addresses({ searchParams }: { searchParams: PageProps<"/[locale]/account/addresses">["searchParams"] }) {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) return redirect({ href: { pathname: "/sign-in", query: { next: "/account/addresses" } }, locale });
  const { error: raw } = await searchParams;
  const error = ADDRESS_ERRORS.find((e) => e === raw);
  const t = await getTranslations("Addresses");
  const tc = await getTranslations("Checkout");
  const ta = await getTranslations("Account");
  const { saved, addressId } = await getDeliverTo();
  return (
    <>
      <p className="text-xs"><Link href="/account">← {ta("title")}</Link></p>
      <h1 className="mt-2 border-b-2 border-ink-blue pb-4 text-[2.25rem] font-medium">{t("title")}</h1>
      {error && <div className="mt-6"><FieldError>{tc(`error.${error}`)}</FieldError></div>}
      {saved.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {saved.map((a) => (
            <li key={a.id} className={`border p-4 text-sm leading-normal text-ink ${a.id === addressId ? "border-ink-blue bg-sky" : "border-hairline bg-card"}`}>
              <b>{a.label ?? a.recipientName}</b>
              {a.label && <span className="block">{a.recipientName}</span>}
              <span className="block">{a.street}</span>
              {a.city} {a.postalCode}
              {a.id === addressId && <span className="mt-2 block text-xs font-semibold text-ink-blue">{t("current")}</span>}
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="new-address" className="mt-8 border border-ink-blue bg-paper p-6">
        <h2 id="new-address" className="text-xl font-medium">{t("new")}</h2>
        <AddressForm from="account" name={session.user.name} error={error} />
      </section>
    </>
  );
}
