"use client";
import { fareFor, SERVICES, type Meta, type Route, type Stop } from "@/lib/data";

/** Printable route sheet: hidden on screen, shown only when printing (window.print()). */
export default function PrintRoute({ route, rows, meta }: { route: Route; rows: { stop: Stop; stage: number; k: number }[]; meta: Meta | null }) {
  const services = SERVICES.filter((s) => fareFor(meta, 1, s.id) != null);   // older data: normal only
  const money = (v: number | null) => (v != null ? v.toFixed(0) : "");
  const url = typeof window !== "undefined" ? window.location.href.split("#")[0] : "";
  return (
    <div className="hidden print:block text-black text-[10.5pt] leading-snug">
      <div className="flex items-center justify-between border-b-2 border-black pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- plain image prints reliably */}
        <div className="flex items-center gap-2"><img src="/logo.png" alt="" width={26} height={26} /><b className="text-[12pt]">Pathfinder LK</b></div>
        <span className="text-[9pt]">Sri Lanka inter-provincial bus route</span>
      </div>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="rounded border border-black px-1.5 font-mono text-[13pt] font-bold">{route.id}</span>
        <h1 className="text-[20pt] font-extrabold tracking-tight">{route.o} – {route.d}</h1>
      </div>
      <p className="si mt-0.5 text-[11pt]">{route.o_si} – {route.d_si}{route.via ? `  ·  via ${route.via}` : ""}</p>
      <p className="mt-1 text-[9.5pt]">
        {route.km != null ? `${route.km} km · ` : ""}{route.n} stops · {route.stages} fare stages{route.fare != null ? ` · full fare Rs. ${route.fare.toLocaleString()}` : ""}
        {route.parts.length > 1 ? ` · through route: ${route.parts.join(" + ")}` : ""}
      </p>
      <table className="mt-3 w-full border-collapse text-[10pt]">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="w-[3.2rem] py-1 pr-2 text-right">Stage</th><th className="py-1 pr-2">Stop</th><th className="py-1 pr-2">සිංහල</th>{services.map((s) => <th key={s.id} className="w-[5.2rem] py-1 pl-1 text-right">{services.length > 1 ? s.label : "Fare"} (Rs.)</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k} className="break-inside-avoid border-b border-[#bbb]">
              <td className="py-[3px] pr-2 text-right font-mono">{r.stage}</td>
              <td className="py-[3px] pr-2 font-semibold">{r.stop.en}</td>
              <td className="si py-[3px] pr-2">{r.stop.si}</td>
              {services.map((s) => <td key={s.id} className="py-[3px] pl-1 text-right tabular-nums">{money(fareFor(meta, r.stage, s.id))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[8.5pt]">
        Fares are from {route.o}; between two stops the fare is the NTC normal fare for the number of stages between them
        {meta?.fare_date ? ` (fare table effective ${meta.fare_date})` : ""}. Check with the conductor. Printed {new Date().toLocaleDateString("en-GB")} from {url}
      </p>
    </div>
  );
}
