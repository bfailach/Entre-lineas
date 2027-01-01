import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Atkinson_Hyperlegible, Caveat, Inter, Newsreader } from "next/font/google";
import { notFound } from "next/navigation";
import { ReaderSettingsScript } from "@/components/layout/ReaderSettingsScript";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/seo";
import "../globals.css";

const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
/** A reader's handwriting, for the notes on the home page's picture. */
const caveat = Caveat({ subsets: ["latin"], weight: "600", variable: "--font-caveat", display: "swap" });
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
    metadataBase: new URL(siteUrl()),
    // No alternates here: a shared value would make every page's canonical the
    // home page. Public pages set their own with localeAlternates().
    openGraph: { siteName: "Entre líneas", type: "website", locale: locale === "es" ? "es_CO" : "en_US" },
  };
}

export const viewport: Viewport = { themeColor: "#142C78", viewportFit: "cover" };

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations("Common");

  return (
    <html lang={locale} className={`${newsreader.variable} ${inter.variable} ${caveat.variable} ${atkinson.variable}`} suppressHydrationWarning>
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
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
