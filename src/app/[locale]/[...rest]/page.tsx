import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

/**
 * Unknown paths under a locale (/en/whatever) render the shop's own 404,
 * with the header, footer and translated text, instead of Next's bare page.
 */
export async function generateMetadata({ params }: PageProps<"/[locale]/[...rest]">): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "NotFound" });
  return { title: t("title"), robots: { index: false } };
}

export default function CatchAll() {
  notFound();
}
