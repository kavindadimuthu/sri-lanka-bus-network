// Departures from timetables: the planner's "Leave at / Arrive by", stop departure boards and chained changes.
// A "run" is one bus run on a route (an NTC timetable trip, or a checked community trip), with times at
// positions in the route's stop list. Schedules, not live times.
import { useEffect, useState } from "react";
import { timetableP, tripTime, type Service, type Timetable, type TTTrip } from "@/lib/data";

export type DayType = "normal" | "special";
export type Run = {
  trip: TTTrip; service: Service; days: string;
  /** who says so: "NTC timetable 2025-12-24", "Rider report", ... */
  label: string;
  /** source id (NTC) or community trip id */
  src: string;
  community?: boolean;
};
export type Dep = { run: Run; dep: number; arr: number | null; depPrinted: boolean; arrPrinted: boolean; k: number };

/** every run of a route's NTC timetable */
export function runsOf(tt: Timetable): Run[] {
  const out: Run[] = [];
  for (const g of tt.groups) {
    const src = tt.sources[g.src];
    for (const t of g.trips) out.push({ trip: t, service: t.s ?? g.service, days: g.days, src: g.src, label: `${src?.pub ?? "NTC"} timetable ${src?.eff.slice(0, 4) ?? ""}`.trim() });
  }
  return out;
}

export const dayOk = (days: string, day: DayType) => days === "all" || (day === "special" ? days !== "normal_day" : days !== "special_day");

/** positions of a stop (by stop index) in a route's stop list; loops can visit a stop twice */
export const positions = (ss: number[], stop: number) => ss.reduce<number[]>((a, s, k) => (s === stop ? (a.push(k), a) : a), []);

/** buses that call at `from` and later at `to` (both stop indices) on one route, any order of positions */
export function legDepartures(runs: Run[], ss: number[], from: number, to: number, day: DayType): Dep[] {
  const A = positions(ss, from), B = positions(ss, to), out: Dep[] = [];
  for (const run of runs) {
    if (!dayOk(run.days, day)) continue;
    let best: Dep | null = null;
    for (const ka of A) {
      const a = tripTime(run.trip, ka);
      if (a == null || ka === run.trip.end) continue;
      for (const kb of B) {
        const b = tripTime(run.trip, kb);
        if (b == null || b <= a) continue;
        if (!best || b - a < (best.arr! - best.dep)) best = { run, dep: a, arr: b, depPrinted: run.trip.p.includes(ka), arrPrinted: run.trip.p.includes(kb), k: ka };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((x, y) => x.dep % 1440 - y.dep % 1440);
}

/** buses leaving a stop (not ending there), with their destination position */
export function stopDepartures(runs: Run[], ss: number[], stop: number, day: DayType): (Dep & { end: number })[] {
  const out: (Dep & { end: number })[] = [];
  for (const run of runs) {
    if (!dayOk(run.days, day)) continue;
    for (const k of positions(ss, stop)) {
      const m = tripTime(run.trip, k);
      if (m == null || k === run.trip.end) continue;
      out.push({ run, dep: m, arr: null, depPrinted: run.trip.p.includes(k), arrPrinted: false, k, end: run.trip.end });
    }
  }
  return out.sort((x, y) => x.dep % 1440 - y.dep % 1440);
}

export type When = { mode: "now" | "dep" | "arr"; at: number; day: DayType };
export const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const parseClock = (s: string | null) => { const m = s?.match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const inputClock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * The departures to show for a time choice. Leave at / now: the next `n` from that time (wrapping to the next
 * morning, marked `tomorrow`). Arrive by: the last `n` that arrive by that time, earliest first.
 */
export function pick<T extends Dep>(deps: T[], when: When, n = 3): (T & { tomorrow?: boolean })[] {
  if (when.mode === "arr") {
    const ok = deps.filter((d) => d.arr != null && d.dep < 1440 && d.arr <= when.at);
    return ok.sort((a, b) => a.arr! - b.arr!).slice(-n);
  }
  const later = deps.filter((d) => d.dep % 1440 >= when.at);
  const out: (T & { tomorrow?: boolean })[] = later.slice(0, n);
  for (const d of deps) { if (out.length >= n) break; out.push({ ...d, tomorrow: true }); }
  return out;
}

/** load the runs of several routes (only routes with a timetable); community runs are merged in by `extra` */
export function useRuns(ids: string[], extra?: (id: string) => Run[]): Record<string, Run[]> {
  const [runs, setRuns] = useState<Record<string, Run[]>>({});
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    for (const id of key ? key.split(",") : []) {
      if (runs[id]) continue;
      timetableP(id).then((tt) => { if (live) setRuns((r) => ({ ...r, [id]: runsOf(tt) })); }).catch(() => {});
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only grows; reload when the id list changes
  }, [key]);
  if (!extra) return runs;
  const out: Record<string, Run[]> = {};
  for (const id of ids) { const e = extra(id); out[id] = e.length ? [...(runs[id] ?? []), ...e] : runs[id]; if (!out[id]) delete out[id]; }
  return out;
}
