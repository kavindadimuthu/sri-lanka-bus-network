"use client";
// NTC timetable of one route: direction and day type, departures at the printed timing points, times at a
// selected stop (estimated between timing points). Schedules, not live times.
import { useEffect, useMemo, useState } from "react";
import { clock, DAY_LABEL, duration, serviceLabel, timetableP, tripTime, type Stop, type Timetable, type TTGroup } from "@/lib/data";
import { CardHeader } from "@/components/ui";
import { Clock, ExternalLink } from "@/components/icons";

type Row = { stop: Stop; stage: number; k: number };
const fmtDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const DAY_ORDER = ["all", "normal_day", "special_day"];
const SVC_ORDER = ["normal", "semi_luxury", "luxury"];

function nowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function Pick<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  if (options.length < 2) return null;
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-line bg-paper p-0.5">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`rounded-md px-2.5 py-1 text-[0.7812rem] font-semibold transition ${value === v ? "bg-white text-blue shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}>{l}</button>
      ))}
    </div>
  );
}

/** first time of a trip (at its first printed point) */
const startOf = (g: TTGroup, i: number) => {
  const t = g.trips[i];
  return t.t[g.rev ? t.t.length - 1 : 0] ?? t.t.find((x) => x != null) ?? 0;
};

export default function RouteTimetable({ routeId, rows, sel }: { routeId: string; rows: Row[]; sel: number | null }) {
  const [tt, setTt] = useState<Timetable | null>(null);
  const [dir, setDir] = useState("");
  const [pick, setPick] = useState("");
  const [now] = useState(nowMinutes);
  useEffect(() => { timetableP(routeId).then(setTt).catch(() => setTt(null)); }, [routeId]);
  const dirs = useMemo(() => [...new Set((tt?.groups || []).map((g) => g.dir))], [tt]);
  const d = dirs.includes(dir) ? dir : dirs[0];
  // one choice per timetable in this direction (service type and day type), normal service and normal days first
  const opts = useMemo(() => (tt?.groups || []).filter((g) => g.dir === d)
    .sort((a, b) => SVC_ORDER.indexOf(a.service) - SVC_ORDER.indexOf(b.service) || DAY_ORDER.indexOf(a.days) - DAY_ORDER.indexOf(b.days))
    .map((g) => g.src), [tt, d]);
  const g = tt?.groups.find((x) => x.dir === d && x.src === (opts.includes(pick) ? pick : opts[0]));
  const day = g?.days ?? "all";
  const optLabel = (src: string) => {
    const x = tt!.groups.find((y) => y.dir === d && y.src === src)!;
    const many = new Set(tt!.groups.filter((y) => y.dir === d).map((y) => y.service)).size > 1;
    return [many ? serviceLabel(x.service) : "", x.days !== "all" ? DAY_LABEL[x.days] ?? x.days : ""].filter(Boolean).join(" · ") || "Every day";
  };
  const order = useMemo(() => (g ? g.trips.map((_, i) => i).sort((a, b) => startOf(g, a) - startOf(g, b)) : []), [g]);
  if (!tt || !g) return null;
  const src = tt.sources[g.src];
  const name = (k: number) => rows[k]?.stop.en ?? "";
  const dirLabel = (x: string) => {
    const gg = tt.groups.find((y) => y.dir === x)!;
    return `${gg.names?.[0] || name(gg.cols[0])} → ${gg.names?.[gg.cols.length - 1] || name(gg.cols[gg.cols.length - 1])}`;
  };
  const trips = order.map((i) => g.trips[i]);
  const starts = order.map((i) => startOf(g, i));
  const nextIdx = starts.findIndex((m) => m % 1440 >= now);
  const journeys = trips.map((t) => { const v = t.t.filter((x) => x != null) as number[]; return Math.abs(v[v.length - 1] - v[0]); }).sort((a, b) => a - b);
  const typical = journeys[Math.floor(journeys.length / 2)];
  const perHour = Array.from({ length: 24 }, (_, h) => starts.filter((m) => Math.floor((m % 1440) / 60) === h).length);
  const maxH = Math.max(...perHour);
  const age = new Date().getFullYear() - Number(src.eff.slice(0, 4));
  const at = sel != null ? trips.map((t) => ({ m: tripTime(t, sel), printed: t.p.includes(sel) })).filter((x) => x.m != null) as { m: number; printed: boolean }[] : [];
  const atSorted = at.sort((a, b) => a.m - b.m);
  const atNext = atSorted.filter((x) => x.m % 1440 >= now).concat(atSorted).slice(0, 8);
  return (
    <section className="card overflow-hidden" id="timetable">
      <CardHeader title="Timetable"
        sub={<>{src.pub} timetable · effective {fmtDate(src.eff)}{g.service !== "normal" ? ` · ${serviceLabel(g.service)} buses` : ""}</>}
        right={src.url ? <a className="btn-link text-[0.8125rem]" href={src.url} target="_blank" rel="noreferrer">Source<ExternalLink size={13} /></a> : undefined} />
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <Pick label="Direction" value={d} onChange={setDir} options={dirs.map((x) => [x, dirLabel(x)] as [string, string])} />
        <Pick label="Timetable" value={g.src} onChange={setPick} options={opts.map((x) => [x, optLabel(x)] as [string, string])} />
        {opts.length < 2 && <span className="text-[0.8125rem] text-muted">{DAY_LABEL[day] ?? day}</span>}
      </div>
      {day === "special_day" && <p className="mx-4 mb-3 rounded-lg bg-paper px-3 py-2 text-[0.8125rem] text-muted">NTC runs a separate timetable on special days (probably public holidays and festivals). It doesn&rsquo;t say which days these are.</p>}
      {age >= 5 && <p className="mx-4 mb-3 rounded-lg bg-[#fff7e6] px-3 py-2 text-[0.8125rem] text-[#8a5a00]">This timetable is from {src.eff.slice(0, 4)}. Times may have changed since.</p>}
      <div className="grid gap-3 border-t border-line px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <dl className="grid grid-cols-4 gap-x-5 gap-y-1 text-[0.8125rem] sm:grid-cols-2">
          <dt className="text-muted">Buses</dt><dd className="font-bold tabular-nums">{trips.length}</dd>
          <dt className="text-muted">First</dt><dd className="font-bold tabular-nums">{clock(starts[0])}</dd>
          <dt className="text-muted">Last</dt><dd className="font-bold tabular-nums">{clock(starts[starts.length - 1])}</dd>
          <dt className="text-muted">Journey</dt><dd className="font-bold tabular-nums">{typical > 0 ? duration(typical) : "–"}</dd>
        </dl>
        <div aria-label="Departures per hour" className="flex h-16 items-end gap-[2px]">
          {perHour.map((n, h) => (
            <div key={h} title={`${h}:00 – ${n} bus${n === 1 ? "" : "es"}`} className="flex flex-1 flex-col items-center justify-end">
              <div className="w-full rounded-t-[2px] bg-blue/70" style={{ height: `${maxH ? (n / maxH) * 52 : 0}px` }} />
              {h % 6 === 0 && <span className="mt-0.5 text-[0.625rem] text-soft">{h}</span>}
            </div>
          ))}
        </div>
      </div>
      {sel != null && rows[sel] && (
        <div className="border-t border-line bg-blue-tint/40 px-4 py-2.5 text-[0.8125rem]">
          <b>{rows[sel].stop.en}</b>{" "}
          {atNext.length ? <>· next buses <span className="tabular-nums">{atNext.map((x, i) => <span key={i} className={x.printed ? "font-bold" : ""}>{i ? ", " : ""}{clock(x.m)}</span>)}</span>
            {atNext.some((x) => !x.printed) && <span className="text-muted"> (estimated from the timetable)</span>}</> : <span className="text-muted">· no buses in this direction stop here in the timetable</span>}
        </div>
      )}
      <div className="max-h-[420px] overflow-auto border-t border-line">
        <table className="w-full text-[0.8438rem]">
          <thead className="sticky top-0 bg-[#eef4fd] text-left">
            <tr>{g.cols.map((k, j) => <th key={k} className="th whitespace-nowrap text-right" title={name(k)}>{g.names?.[j] || name(k)}</th>)}<th className="th">Notes</th></tr>
          </thead>
          <tbody>
            {trips.map((t, i) => (
              <tr key={i} className={`border-t border-line ${i === nextIdx ? "bg-[#fff7e6]" : ""}`}>
                {g.cols.map((k) => { const m = t.p.includes(k) ? tripTime(t, k) : null; return <td key={k} className="px-3 py-1.5 text-right tabular-nums">{m != null ? clock(m) : <span className="text-soft">–</span>}</td>; })}
                <td className="px-3 py-1.5 text-[0.7812rem] text-muted">
                  {i === nextIdx && <span className="mr-1.5 rounded bg-[#f59e0b] px-1.5 py-0.5 font-bold text-white">Next</span>}
                  {t.s && t.s !== "normal" && t.s !== g.service && <span className="mr-1.5 rounded bg-[#fff1d6] px-1.5 py-0.5 font-semibold text-[#8a5a00]">{serviceLabel(t.s)}</span>}
                  {t.o === "SLTB" && <span className="mr-1.5 rounded bg-paper px-1.5 py-0.5 font-semibold text-ink">SLTB</span>}
                  {t.p.length > 1 && t.end !== g.cols[g.cols.length - 1] && !t.n && `ends at ${name(t.end)}`}
                  {t.n}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex items-start gap-1.5 border-t border-line px-4 py-2.5 text-[0.75rem] text-muted"><Clock size={13} className="mt-0.5 shrink-0" />Scheduled times from the timetable, not live times. Private buses often vary. Select a stop above to see times there.</p>
    </section>
  );
}
