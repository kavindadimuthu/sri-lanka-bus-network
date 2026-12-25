import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Suspense } from "react";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: { default: "Lanka Bus Routes: every NTC bus route and stop", template: "%s · Lanka Bus Routes" },
  description:
    "Find inter-provincial bus routes in Sri Lanka: every NTC route, stop and fare on a map, with a route finder. Community corrections welcome.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f766e" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <Suspense fallback={<header className="h-14 border-b border-slate-200 bg-white" />}>
          <Nav />
        </Suspense>
        <main className="flex-1 w-full">{children}</main>
        <footer className="border-t border-slate-200 bg-white text-xs text-slate-500">
          <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap gap-x-6 gap-y-1">
            <span>Data: NTC fare tables, OpenStreetMap contributors (ODbL), Google Maps (stop positions).</span>
            <a className="underline" href="https://github.com/kavindadimuthu/sri-lanka-bus-network">Dataset on GitHub</a>
            <a className="underline" href="/about">About &amp; how corrections work</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
