import type { Metadata, Viewport } from "next"
import "@/styles/globals.css"

import { InputProvider } from "@/providers/InputProvider"

import { Toaster } from "@/components/ui/sonner"
import { SideMenu } from "@/components/SideMenu"
import Background from "@/components/layout/Background"

//
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
//

import { ThemeProvider } from "@/providers/theme-provider"
import { SettingsProvider } from "@/providers/settings-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import OsuCursor from "@/components/layout/OsuLazerCursor"
import { SerwistProvider } from "@serwist/turbopack/react"

export const APP_URL = process.env.NEXT_PUBLIC_SITE_URL!
export const APP_TITLE = "osu! stream benchmark"
const APP_DESCRIPTION =
  "Test and track your osu! streaming speed. Show off your numbers to your friends."
const OG_IMAGE = "/og-image.jpg"

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL!),

  applicationName: APP_TITLE,

  title: {
    default: APP_TITLE,
    template: `%s | ${APP_TITLE}`,
  },

  description: APP_DESCRIPTION,

  keywords: [
    "osu stream test",
    "osu stream benchmark",
    "osu speed test",
    "osu BPM test",
    "osu stream speed",
    "osu stamina test",
    "osu tapping speed",
  ],

  authors: [{ name: "Xasya" }],
  creator: "Xasya",

  referrer: "origin-when-cross-origin",

  formatDetection: {
    telephone: false,
    date: false,
    email: false,
    address: false,
  },

  alternates: {
    canonical: "/",
  },

  openGraph: {
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    siteName: APP_TITLE,
    url: APP_URL,
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: APP_TITLE,
      },
    ],
    locale: "en_US",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: [OG_IMAGE],
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },

  icons: {
    icon: [{ url: "/favicon.ico", type: "image/x-icon" }],
  },
  manifest: "/manifest.webmanifest",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f0f14",
  colorScheme: "light dark",
}

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: APP_TITLE,
  applicationCategory: "WebApplication",
  operatingSystem: "Web",
  description: APP_DESCRIPTION,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <SerwistProvider
      swUrl="/sw.js"
      cacheOnNavigation
      options={{ scope: "/" }}
    >
      <html
        lang="en"
        suppressHydrationWarning
        className="h-full antialiased"
      >
        <body className="min-h-full flex overflow-hidden" translate="no">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
          />

          {/* На самом деле, мне не нравится белая тема в текущем виде. */}
          <ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange>
            <SettingsProvider>
              <TooltipProvider delayDuration={300}>
                {process.env.NEXT_PUBLIC_VERCEL_ANALYTICS === "true" && <Analytics />}
                {process.env.NEXT_PUBLIC_VERCEL_SPEED_INSIGHTS === "true" && <SpeedInsights />}
                <Background />
                <Toaster />
                <OsuCursor />

                <InputProvider>
                  <div className="flex-1">{children}</div>
                  <SideMenu />
                </InputProvider>
              </TooltipProvider>
            </SettingsProvider>
          </ThemeProvider>
        </body>
      </html>
    </SerwistProvider>
  )
}
