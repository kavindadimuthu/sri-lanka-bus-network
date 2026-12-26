"use client";
import { useEffect, useState } from "react";
import { clock, DAY_LABEL, fareFor, serviceLabel, SERVICES, timetableP, type Meta, type Route, type Stop, type Timetable } from "@/lib/data";

/** departures from each end, for the printed sheet */
function PrintTimetable({ route, rows }: { route: Route; rows: { stop: Stop }[] }) {
  const [tt, setTt] = useState<Timetable | null>(null);
  useEffect(() => { if (route.tt) timetableP(route.id).then(setTt).catch(() => {}); }, [route]);
  if (!tt) return null;
  return (
    <div className="mt-4 break-inside-avoid">
      <b className="text-[11pt]">Departures</b>
      {tt.groups.map((g, i) => {
        const first = g.cols[0], src = tt.sources[g.src];
        const deps = g.trips.map((t) => (first >= t.k0 && first < t.k0 + t.t.length ? t.t[first - t.k0] : null)).filter((m): m is number => m != null).sort((a, b) => a - b);
        return (
          <div key={i} className="mt-1.5">
            <div className="text-[9.5pt] font-semibold">From {rows[first]?.stop.en} to {rows[g.cols[g.cols.length - 1]]?.stop.en} · {DAY_LABEL[g.days] ?? g.days}{g.service !== "normal" ? ` · ${serviceLabel(g.service)}` : ""} · NTC timetable {src.eff}</div>
            <div className="text-[9pt] tabular-nums leading-snug">{deps.map(clock).join("  ")}</div>
          </div>
        );
      })}
      <p className="mt-1 text-[8.5pt]">Scheduled times, not live times. Buses starting at other places are not listed.</p>
    </div>
  );
}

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
      <PrintTimetable route={route} rows={rows} />
      <p className="mt-3 text-[8.5pt]">
        Fares are from {route.o}; between two stops the fare is the NTC normal fare for the number of stages between them
        {meta?.fare_date ? ` (fare table effective ${meta.fare_date})` : ""}. Check with the conductor. Printed {new Date().toLocaleDateString("en-GB")} from {url}
      </p>
    </div>
  );
}
