import { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { StickyCallToActionBar } from "@/components/StickyCallToActionBar";
import { FitJobNotifier } from "@/features/fit";
import { AnalyticsConsent, GoogleTagManager, SiteEvents, configuredTagManagerId } from "@/features/analytics";
import { getMessages, getTranslations } from "next-intl/server";
import { CLIENT_MESSAGE_KEYS, pickMessages } from "@/i18n/pickMessages";
import "@/app/globals.css";
import { Metadata, Viewport } from "next";
import { SEOEngine } from "@/lib/seo";
import { BUSINESS_PROFILE } from "@/lib/seo/constants/meta-constants";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import type { Locale } from "@/lib/seo/types/seo-types";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: true,
});

const FAVICON_VERSION = "v2024-01-15";

const seoEngine = new SEOEngine();

export type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;

  if (!["en", "nl"].includes(locale)) {
    notFound();
  }

  const { metadata } = seoEngine.createHomepageSEO(locale as Locale);

  return {
    metadataBase: metadata.metadataBase,
    title: metadata.title,
    description: metadata.description,
    icons: {
      icon: [
        { url: `/favicon.ico?${FAVICON_VERSION}`, sizes: "any" },
        { url: `/favicon.svg?${FAVICON_VERSION}`, type: "image/svg+xml" },
        {
          url: `/android-chrome-192x192.png?${FAVICON_VERSION}`,
          sizes: "192x192",
        },
        {
          url: `/android-chrome-512x512.png?${FAVICON_VERSION}`,
          sizes: "512x512",
        },
      ],
      apple: [
        { url: `/apple-touch-icon.png?${FAVICON_VERSION}`, sizes: "180x180" },
      ],
    },
    manifest: "/manifest.json",
    applicationName: BUSINESS_PROFILE.NAME,
    appleWebApp: {
      capable: false,
      title: BUSINESS_PROFILE.NAME,
      statusBarStyle: "default",
    },
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#12314e",
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (![`en`, `nl`].includes(locale)) notFound();

  const [messages, common] = await Promise.all([
    getMessages({ locale }),
    getTranslations({ locale, namespace: "common" }),
  ]);
  const clientMessages = pickMessages(messages, CLIENT_MESSAGE_KEYS) as typeof messages;
  const consentLabels = {
    text: common("consent.text"),
    decline: common("consent.decline"),
    accept: common("consent.accept"),
  };
  const gtmId = configuredTagManagerId();

  return (
    <html
      lang={locale}
      className={`${inter.variable} font-sans h-full`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <link rel="dns-prefetch" href="//www.googletagmanager.com" />
        <link rel="dns-prefetch" href="//www.google-analytics.com" />
        <link rel="dns-prefetch" href="//vercel.live" />
        <link rel="dns-prefetch" href="//vitals.vercel-analytics.com" />
        {gtmId && <GoogleTagManager gtmId={gtmId} />}
      </head>

      <body
        className="min-h-screen bg-white text-gray-900 font-sans antialiased"
        suppressHydrationWarning
      >
        <NextIntlClientProvider locale={locale} messages={clientMessages}>
          <div className="flex flex-col min-h-screen">
            <Header />
            <main className="flex-1 pt-[var(--header-height)]">{children}</main>
            <Footer />
          </div>
          <StickyCallToActionBar />
          <FitJobNotifier />
          <SiteEvents />
        </NextIntlClientProvider>

        {gtmId && <AnalyticsConsent labels={consentLabels} />}

        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
