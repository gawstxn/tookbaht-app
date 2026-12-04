import type { Metadata, Viewport } from "next"
import "@fontsource/ibm-plex-sans-thai/400.css"
import "@fontsource/ibm-plex-sans-thai/500.css"
import "@fontsource/ibm-plex-sans-thai/600.css"
import "@fontsource/ibm-plex-sans-thai/700.css"
import "@fontsource/ibm-plex-mono/500.css"
import "@fontsource/ibm-plex-mono/600.css"
import "@fontsource/noto-serif-thai/700.css"
import "./globals.css"
import { AppShell } from "@/components/AppShell"
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister"
import splashScreens from "@/lib/splash.json"
import { LOCK_BOOT_SCRIPT } from "@/lib/appLock"
import { ACCENT_BOOT_SCRIPT } from "@/lib/accent"
import { THEME_BOOT_SCRIPT } from "@/lib/theme"
import { INSTALL_BOOT_SCRIPT } from "@/lib/install"

const DESCRIPTION =
  "บันทึกรายรับ รายจ่าย การโอน subscriptions และเป้าหมายการเงิน · Track income, expenses, subscriptions and money goals"

export const metadata: Metadata = {
  // Link previews need absolute URLs; Vercel names the production domain.
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000",
  ),
  title: "Newfeat",
  description: DESCRIPTION,
  applicationName: "Newfeat",
  // The card shown when the link is shared in LINE, Messenger, iMessage, …; its picture is app/opengraph-image.png.
  openGraph: {
    type: "website",
    siteName: "Newfeat",
    title: "Newfeat · ของที่ใช้บ่อย รวมไว้ในที่เดียว",
    description: "รายรับ รายจ่าย การโอน subscriptions และเป้าหมาย ครบในที่เดียว",
    url: "/",
    locale: "th_TH",
  },
  twitter: { card: "summary_large_image" },
  // startupImage: iOS launch screens (cream + logo) instead of a black screen while the app starts.
  appleWebApp: { capable: true, title: "Newfeat", statusBarStyle: "default", startupImage: splashScreens },
  icons: { apple: "/icons/apple-touch-icon.png" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // App-like: no pinch zoom, and iOS doesn't zoom into focused inputs.
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#f3f0e8",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by the boot script before paint, so React must not complain about it.
    <html lang="th" data-theme="light" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `${THEME_BOOT_SCRIPT};${ACCENT_BOOT_SCRIPT};${LOCK_BOOT_SCRIPT};${INSTALL_BOOT_SCRIPT}`,
          }}
        />
      </head>
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
