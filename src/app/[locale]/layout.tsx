import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Atkinson_Hyperlegible, DM_Sans, DM_Serif_Display, Inter, Newsreader } from "next/font/google";
import { notFound } from "next/navigation";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { ReaderSettingsScript } from "@/components/layout/ReaderSettingsScript";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { routing } from "@/i18n/routing";
import "../globals.css";

const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const dmSerif = DM_Serif_Display({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-dm-serif", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-dm-sans", display: "swap" });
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
    <html lang={locale} className={`${newsreader.variable} ${inter.variable} ${dmSerif.variable} ${dmSans.variable} ${atkinson.variable}`} suppressHydrationWarning>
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
