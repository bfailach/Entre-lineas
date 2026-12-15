import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Atkinson_Hyperlegible, IBM_Plex_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { ReaderSettingsScript } from "@/components/layout/ReaderSettingsScript";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { routing } from "@/i18n/routing";
import "../globals.css";

const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});
const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Meta" });
  return {
    title: { default: t("title"), template: "%s · Entre líneas" },
    description: t("description"),
    metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
    alternates: { languages: { en: "/en", es: "/es" } },
  };
}

export const viewport: Viewport = { themeColor: "#142C78" };

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations("Common");

  return (
    <html lang={locale} className={`${plexMono.variable} ${atkinson.variable}`} suppressHydrationWarning>
      <head>
        <ReaderSettingsScript />
      </head>
      <body className="min-h-screen">
        <NextIntlClientProvider>
          <a href="#main" className="sr-only-focusable absolute left-2 top-2 z-50 bg-ink-blue px-4 py-3 text-paper">
            {t("skipToContent")}
          </a>
          <SiteHeader />
          <div id="main" tabIndex={-1} className="outline-none">
            {children}
          </div>
          <SiteFooter />
          <MobileTabBar />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
