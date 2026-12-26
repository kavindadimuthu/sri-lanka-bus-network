import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageBanner } from "@/components/ui";
import { Bus, ChevronRight, Flag, MapPin, Route } from "@/components/icons";

export const metadata: Metadata = { title: "About" };

const REPO = "https://github.com/kavindadimuthu/sri-lanka-bus-network";

export default function About() {
  const links = [
    { href: "/", Icon: Bus, t: "Find a path", d: "Plan a bus journey between towns or stops." },
    { href: "/routes", Icon: Route, t: "Explore bus routes", d: "Look up route numbers, destinations and fares." },
    { href: "/stops", Icon: MapPin, t: "Find a bus stop", d: "Search by name or ID and see location accuracy." },
    { href: "/contribute?type=general", Icon: Flag, t: "Send a correction", d: "Tell us when a stop or route is wrong." },
  ];
  return (
    <Container className="py-6 space-y-4">
      <PageBanner title="About Pathfinder LK" subtitle="A guide to inter-provincial bus travel in Sri Lanka." />
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <section className="card p-6">
          <h2 className="text-[1.3125rem] font-bold tracking-[-0.03em] mb-3">Planning a journey</h2>
          <ul className="divide-y divide-line">
            {links.map(({ href, Icon, t, d }) => (
              <li key={href}>
                <Link href={href} className="group flex items-center gap-3.5 py-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-tint text-blue"><Icon size={18} /></span>
                  <span className="flex-1"><span className="block font-semibold text-blue group-hover:underline">{t}</span><span className="text-[0.8438rem] text-muted">{d}</span></span>
                  <ChevronRight size={17} className="text-blue" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-6 space-y-3 text-[0.9375rem] leading-7 text-muted">
          <h2 className="text-[1.3125rem] font-bold tracking-[-0.03em] text-ink">Routes, fares and maps</h2>
          <p>Every route, stop order and fare comes from the National Transport Commission (NTC) normal fare tables. Expressway services use a separate fare table and are not included.</p>
          <p>Bus times come from the timetables the NTC publishes, for the routes that have one. They are scheduled times, not live times; times between the printed timing points are estimated from the road distance.</p>
          <p>Stop positions were found automatically from OpenStreetMap and Google Maps. Maps use OpenStreetMap data through OpenFreeMap. The data is open: see the <a className="font-semibold text-blue hover:underline" href={REPO}>Sri Lanka bus network dataset</a>.</p>
        </section>
        <section className="card p-6 text-[0.9375rem] leading-7 text-muted">
          <h2 className="text-[1.3125rem] font-bold tracking-[-0.03em] text-ink mb-2">How accurate is it?</h2>
          <p>Each stop shows how precisely its position is known:</p>
          <ul className="mt-2 space-y-1.5">
            <li><b className="text-emerald-700">Precise</b>: matched to a named bus stop, landmark or place.</li>
            <li><b className="text-amber-700">Approximate</b>: matched, but less certain.</li>
            <li><b className="text-violet-700">Estimated</b>: not found on any map; placed on the road between found stops by its fare stage.</li>
          </ul>
        </section>
        <section className="card p-6 text-[0.9375rem] leading-7 text-muted">
          <h2 className="text-[1.3125rem] font-bold tracking-[-0.03em] text-ink mb-2">How corrections work</h2>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li><Link className="font-semibold text-blue hover:underline" href="/register">Create a contributor account</Link> (name, email, password).</li>
            <li>On any stop or route, report it as correct, wrong, or give the correct details (drag a pin, fix a name).</li>
            <li>Maintainers review each report and mark it accepted, rejected or needing more information; you can follow it in <Link className="font-semibold text-blue hover:underline" href="/contributions">My contributions</Link>.</li>
            <li>Accepted fixes go into the next dataset release, and the site then shows the updated data.</li>
          </ol>
        </section>
      </div>
      <p className="px-1 text-[0.8125rem] text-soft">Data: Open Database License (ODbL) 1.0. Contains information from OpenStreetMap contributors, NTC fare tables and Google Maps.</p>
    </Container>
  );
}
