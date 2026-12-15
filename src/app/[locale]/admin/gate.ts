import "server-only";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { currentAdmin } from "@/lib/admin/guard";

/** For admin pages: sends visitors to sign in, and answers 404 to anyone who isn't an admin. */
export async function adminOrExit(next: string) {
  const a = await currentAdmin();
  if (a === "anonymous") return redirect({ href: { pathname: "/sign-in", query: { next } }, locale: await getLocale() });
  if (!a) notFound();
  return a;
}
