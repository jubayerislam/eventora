import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Provider from "@/components/Provider/MainProvider";
import { I18nProvider } from "@/i18n/I18nProvider";
import { getLocale } from "@/i18n/server";
import MotionProvider from "@/components/Common/MotionProvider";
import ServiceWorkerRegister from "@/components/Common/ServiceWorkerRegister"; // C9 PWA
import { siteConfig } from "@/config/site";
import { getPublicSiteSettings } from "@/lib/siteSettings";
import { themeCss } from "@/lib/siteSettings.shared";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

/** C2: brand name, tagline and favicon come from the admin's white-label settings (cached). */
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettings();
  const name = settings.site_name || siteConfig.name;
  const defaultTitle = `${name} · ${settings.tagline || siteConfig.tagline}`;
  const icon = settings.favicon_url || settings.logo_url || "/eventora-icon.png";
  return {
    metadataBase: new URL(siteConfig.url),
    title: {
      default: defaultTitle,
      template: `%s · ${name}`,
    },
    description: siteConfig.description,
    applicationName: name,
    openGraph: {
      type: "website",
      siteName: name,
      title: defaultTitle,
      description: siteConfig.description,
      url: "/",
      locale: "en_US",
      images: [{ url: settings.logo_url || "/eventora-icon.png", alt: name }],
    },
    twitter: {
      card: "summary",
      title: defaultTitle,
      description: siteConfig.description,
      images: [settings.logo_url || "/eventora-icon.png"],
    },
    icons: {
      icon,
      shortcut: icon,
      apple: icon,
    },
    // C9: installable PWA (manifest from app/manifest.ts)
    appleWebApp: { capable: true, title: name, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: "#0284C7",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // C2: the admin's primary colour overrides the theme variables
  const css = themeCss((await getPublicSiteSettings()).primary_color);
  const locale = await getLocale(); // A7: `lang` cookie (bn | en)
  return (
    <html lang={locale} className={`${geistSans.variable} ${geistMono.variable}`}>
      <body suppressHydrationWarning className="font-sans antialiased">
        {css && <style id="site-theme" dangerouslySetInnerHTML={{ __html: css }} />}
        <MotionProvider>
          <Provider>
            <I18nProvider initialLocale={locale}>{children}</I18nProvider>
          </Provider>
        </MotionProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
