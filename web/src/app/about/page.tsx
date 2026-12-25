import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "About" };
export default function About() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6 text-sm leading-6">
      <h1 className="text-2xl font-semibold">About Pathfinder LK</h1>
      <p>Pathfinder LK shows every inter-provincial bus route in Sri Lanka&apos;s National Transport Commission (NTC) normal fare tables: the route, every fare stage (stop) in order, the fare, and where each stop is on the map. It is built on the open <a className="underline" href="https://github.com/kavindadimuthu/sri-lanka-bus-network">Sri Lanka bus network dataset</a>.</p>
      <h2 className="text-lg font-semibold">How accurate is it?</h2>
      <p>Route lists, stop order and fares come straight from the NTC tables. Stop positions were found automatically from OpenStreetMap and Google Maps; each stop shows how it was located:</p>
      <ul className="list-disc pl-6">
        <li><b className="text-emerald-700">precise</b>: matched to a named bus stop, landmark or place;</li>
        <li><b className="text-amber-700">approximate</b>: matched, but less certain;</li>
        <li><b className="text-violet-700">estimated</b>: not found on any map; placed on the road between found stops by its fare stage.</li>
      </ul>
      <p>Expressway services are not included (they use a separate fare table). Timetables are not included.</p>
      <h2 className="text-lg font-semibold">How corrections work</h2>
      <ol className="list-decimal pl-6 space-y-1">
        <li><Link className="underline" href="/register">Create a contributor account</Link> (name, email, password).</li>
        <li>On any stop or route, press ✎ and tell us it is correct, looks wrong, or what the correct details are (drag a pin to the right place, fix a name).</li>
        <li>Maintainers review each contribution and mark it accepted, rejected or needing more information. You can see the status under <Link className="underline" href="/account">My contributions</Link>.</li>
        <li>Accepted fixes are applied to the dataset in its next release; the site then shows the updated data.</li>
      </ol>
      <h2 className="text-lg font-semibold">Licence and sources</h2>
      <p>Data: Open Database License (ODbL) 1.0. Contains information from OpenStreetMap contributors (ODbL), NTC fare tables and Google Maps. Map tiles © OpenStreetMap contributors.</p>
    </div>
  );
}
