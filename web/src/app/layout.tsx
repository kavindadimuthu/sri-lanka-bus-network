import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { Suspense } from "react";
import Nav from "@/components/Nav";
import { Analytics } from "@vercel/analytics/next";
import PageTracker from "@/components/PageTracker";
import PwaClient from "@/components/PwaClient";
import { EARLY_SCRIPT } from "@/lib/settings-script";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Pathfinder LK: find your bus in Sri Lanka", template: "%s · Pathfinder LK" },
  description:
    "Pathfinder LK: find inter-provincial bus routes in Sri Lanka. Every NTC route, stop and fare on a map, with a route finder. Community corrections welcome.",
  applicationName: "Pathfinder LK",
  metadataBase: new URL("https://pathfinder-lk.vercel.app"),
  openGraph: { title: "Pathfinder LK", description: "Every NTC bus route, stop and fare in Sri Lanka, with a route finder.", images: ["/logo-512.png"], siteName: "Pathfinder LK" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#10294f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* applies the saved text size / spacing / motion before the first paint */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-paper text-ink">
        <Suspense fallback={<header className="h-[72px] bg-navy" />}>
          <Nav />
        </Suspense>
        <main className="flex-1 w-full">{children}</main>
        <footer className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 print:hidden">
          <div className="border-t border-line py-5 text-[0.8125rem] text-muted flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>Pathfinder LK <span className="text-soft">/</span> Sri Lanka bus routes &amp; stops</span>
            <span className="text-soft">Data: NTC fare tables · © OpenStreetMap contributors · Google Maps</span>
            <span className="flex gap-4">
              <Link className="hover:text-blue" href="/about">About</Link>
              <Link className="hover:text-blue" href="/privacy">Privacy</Link>
              <a className="hover:text-blue" href="https://github.com/kavindadimuthu/sri-lanka-bus-network">Dataset</a>
            </span>
          </div>
        </footer>
        <Suspense fallback={null}>
          <Analytics />
          <PageTracker />
          <PwaClient />
        </Suspense>
      </body>
    </html>
  );
}
