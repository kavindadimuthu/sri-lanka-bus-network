import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Suspense } from "react";
import Nav from "@/components/Nav";
import { Analytics } from "@vercel/analytics/next";
import PageTracker from "@/components/PageTracker";

export const metadata: Metadata = {
  title: { default: "Pathfinder LK: find your bus in Sri Lanka", template: "%s · Pathfinder LK" },
  description:
    "Pathfinder LK: find inter-provincial bus routes in Sri Lanka. Every NTC route, stop and fare on a map, with a route finder. Community corrections welcome.",
  applicationName: "Pathfinder LK",
  openGraph: { title: "Pathfinder LK", description: "Every NTC bus route, stop and fare in Sri Lanka, with a route finder.", images: ["/logo-512.png"], siteName: "Pathfinder LK" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#020932" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <Suspense fallback={<header className="h-14 bg-brand-900" />}>
          <Nav />
        </Suspense>
        <main className="flex-1 w-full">{children}</main>
        <footer className="border-t border-slate-200 bg-white text-xs text-slate-500">
          <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap gap-x-6 gap-y-1">
            <span className="font-medium text-slate-700">Pathfinder LK</span>
            <span>Data: NTC fare tables, OpenStreetMap contributors (ODbL), Google Maps (stop positions).</span>
            <a className="underline" href="https://github.com/kavindadimuthu/sri-lanka-bus-network">Dataset on GitHub</a>
            <a className="underline" href="/about">About &amp; how corrections work</a>
            <a className="underline" href="/privacy">Privacy</a>
          </div>
        </footer>
        <Suspense fallback={null}>
          <Analytics />
          <PageTracker />
        </Suspense>
      </body>
    </html>
  );
}
