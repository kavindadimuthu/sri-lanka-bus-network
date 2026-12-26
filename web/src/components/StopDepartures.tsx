"use client";
// Departure board of a stop: upcoming buses from it across all routes with a timetable. Scheduled, not live.
import Link from "next/link";
import { useMemo, useState } from "react";
import { clock, safeId, type Route, type Seq, type Stop } from "@/lib/data";
import { inputClock, nowMinutes, parseClock, stopDepartures, useRuns, type DayType, type Run } from "@/lib/schedule";
import { CardHeader } from "@/components/ui";
import { Clock } from "@/components/icons";

export default function StopDepartures({ stop, serving, stops, seq, extra }: {
  stop: Stop; serving: Route[]; stops: Stop[]; seq: Seq; extra?: (id: string) => Run[];
}) {
  const ids = useMemo(() => serving.filter((r) => r.tt).map((r) => r.id).sort(), [serving]);
  const runs = useRuns(ids, extra);
  const [at, setAt] = useState<number | null>(null); // null = now
  const [now] = useState(nowMinutes);
  const [day, setDay] = useState<DayType>("normal");
  const [more, setMore] = useState(false);
  const from = at ?? now;
  const deps = useMemo(() => Object.entries(runs).flatMap(([rid, rs]) => stopDepartures(rs, seq[rid][0], stop.i, day).map((d) => ({ ...d, rid })))
    .sort((a, b) => a.dep % 1440 - b.dep % 1440), [runs, seq, stop, day]);
  if (!ids.length) return null;
  const later = deps.filter((d) => d.dep % 1440 >= from);
  const shown = (later.length ? later : deps).slice(0, more ? 40 : 10);
  const loading = Object.keys(runs).length < ids.length;
  return (
    <section className="card overflow-hidden" id="departures">
      <CardHeader title="Departures" sub={`From the NTC timetables of ${ids.length} route${ids.length === 1 ? "" : "s"} here`} />
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-[0.8125rem]">
        <input type="time" aria-label="Departures from" value={inputClock(from)} step={300} onChange={(e) => setAt(parseClock(e.target.value))}
          className="rounded-lg border border-line bg-white px-2 py-1 font-semibold tabular-nums" />
        {at != null && <button className="btn-link text-[0.8125rem]" onClick={() => setAt(null)}>Now</button>}
        <select aria-label="Day type" value={day} onChange={(e) => setDay(e.target.value as DayType)} className="rounded-lg border border-line bg-white px-2 py-1.5 font-semibold">
          <option value="normal">Normal day</option><option value="special">Special day</option>
        </select>
      </div>
      {loading && !deps.length ? <p className="border-t border-line px-4 py-3 text-[0.8125rem] text-soft">Loading times…</p> :
        !deps.length ? <p className="border-t border-line px-4 py-3 text-[0.8125rem] text-muted">No timetabled bus leaves from this stop.</p> : (
        <ul className="border-t border-line">
          {!later.length && <li className="bg-paper px-4 py-2 text-[0.75rem] text-muted">No more buses today in the timetables. First buses of the day:</li>}
          {shown.map((d, i) => (
            <li key={i} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-0 text-[0.875rem]">
              <span className={`w-12 tabular-nums ${d.depPrinted ? "font-bold" : "font-semibold text-muted"}`} title={d.depPrinted ? "Printed in the timetable" : "Estimated between timing points"}>{clock(d.dep)}</span>
              <Link href={`/routes/${safeId(d.rid)}#timetable`} className="rounded-md bg-blue px-1.5 py-0.5 font-mono text-[0.75rem] font-bold text-white">{d.rid}</Link>
              <span className="flex-1 min-w-0 truncate">to <b>{stops[seq[d.rid][0][d.end]]?.en}</b></span>
              {d.run.service !== "normal" && <span className="rounded bg-[#fff1d6] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#8a5a00]">{d.run.service === "luxury" ? "Luxury" : "Semi-lux"}</span>}
              {d.run.trip.o === "SLTB" && <span className="rounded bg-paper px-1.5 py-0.5 text-[0.6875rem] font-semibold">SLTB</span>}
              {d.run.community && <span className="rounded bg-[#e8f5ee] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#17663a]">Community</span>}
            </li>
          ))}
        </ul>
      )}
      {deps.length > 10 && <button className="btn-link w-full justify-center border-t border-line py-2 text-[0.8125rem]" onClick={() => setMore(!more)}>{more ? "Fewer" : "More departures"}</button>}
      <p className="flex items-start gap-1.5 border-t border-line px-4 py-2.5 text-[0.75rem] text-muted"><Clock size={13} className="mt-0.5 shrink-0" />Scheduled times, not live. Lighter times are estimated between the timetable&rsquo;s timing points. Other routes here have no timetable yet.</p>
    </section>
  );
}
