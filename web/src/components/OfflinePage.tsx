"use client";
import Link from "next/link";
import { Container } from "@/components/ui";
import { savedHref, useSaved } from "@/lib/settings";

/** Shown by the service worker when a page that was never saved is opened without a connection. */
export default function OfflinePage() {
  const saved = useSaved();
  return (
    <Container className="py-10">
      <div className="card mx-auto max-w-xl p-7 text-center">
        <h1 className="display text-[2.25rem]">You&apos;re offline</h1>
        <p className="mt-3 text-[0.9375rem] text-muted">This page hasn&apos;t been saved on your device yet. The trip finder, route list and stop list still work offline once the app has been opened online.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn-primary">Find a path</Link>
          <Link href="/routes" className="btn-ghost">Routes</Link>
          <Link href="/stops" className="btn-ghost">Stops</Link>
        </div>
        {saved.length > 0 && (
          <div className="mt-6 border-t border-line pt-4 text-left">
            <h2 className="mb-2 text-[0.9375rem] font-bold">Your saved items</h2>
            <ul className="space-y-1.5">{saved.map((x) => <li key={x.kind + x.id}><Link className="font-semibold text-blue hover:underline" href={savedHref(x)}>{x.label}</Link></li>)}</ul>
          </div>
        )}
      </div>
    </Container>
  );
}
