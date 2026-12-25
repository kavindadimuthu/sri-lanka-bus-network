"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { type MapLine, type MapPoint } from "@/components/Map";
import StopPicker from "@/components/StopPicker";
import { track } from "@/lib/track";
import {
  decodePolyline, findTrips, hav, metaP, overviewP, routesP, safeId, seqP, shapeP, stopsP,
  type Leg, type Meta, type Route, type Seq, type Stop, type Trip,
} from "@/lib/data";

const LEG_COLORS = ["#1e3a8a", "#ea580c"];

function sliceShape(shape: [number, number][], a: Stop, b: Stop): [number, number][] {
  const near = (s: Stop) => {
    let bi = 0, bd = Infinity;
    shape.forEach((p, i) => { const d = (p[0] - s.lat) ** 2 + (p[1] - s.lon) ** 2; if (d < bd) { bd = d; bi = i; } });
    return bi;
  };
  const i = near(a), j = near(b);
  return i <= j ? shape.slice(i, j + 1) : shape.slice(j, i + 1).reverse();
}

export default function Planner() {
  const router = useRouter();
  const sp = useSearchParams();
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [overview, setOverview] = useState<Record<string, string> | null>(null);
  const [from, setFrom] = useState<Stop | null>(null);
  const [to, setTo] = useState<Stop | null>(null);
  const [picked, setSel] = useState<Trip | null>(null);
  const [shapes, setShapes] = useState<Record<string, [number, number][]>>({});
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    Promise.all([stopsP(), routesP(), seqP(), metaP()]).then(([s, r, q, m]) => {
      setStops(s); setRoutes(r); setSeq(q); setMeta(m);
      // restore a search from the URL (?from=LK..&to=LK..)
      const f = sp.get("from"), t = sp.get("to");
      if (f) setFrom(s.find((x) => x.id === f) || null);
      if (t) setTo(s.find((x) => x.id === t) || null);
    });
    overviewP().then(setOverview);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once; the URL is only read at start
  }, []);
  const routeById = useMemo(() => Object.fromEntries(routes.map((r) => [r.id, r])), [routes]);


  const res = useMemo(() => (from && to && seq && meta ? findTrips(stops, seq, meta, from, to) : null), [from, to, seq, meta, stops]);
  const sel = picked && res && [...res.direct, ...res.transfer].includes(picked) ? picked : res ? res.direct[0] || res.transfer[0] || null : null;
  useEffect(() => {
    if (from && to && res) track("trip_search", { from: from.id, to: to.id, direct: res.direct.length, transfer: res.transfer.length });
  }, [from, to, res]);
  useEffect(() => {
    if (from && to) router.replace(`/?${new URLSearchParams({ from: from.id, to: to.id })}`, { scroll: false });
  }, [from, to, router]);

  useEffect(() => {
    if (!sel) return;
    sel.legs.forEach((l) => {
      if (shapes[l.route]) return;
      shapeP(l.route).then((s) => setShapes((m) => ({ ...m, [l.route]: decodePolyline(s.p) })));
    });
  }, [sel, shapes]);

  function nearestToMe() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      const me: [number, number] = [pos.coords.latitude, pos.coords.longitude];
      let best: Stop | null = null, bd = Infinity;
      for (const s of stops) { const d = hav(me, [s.lat, s.lon]); if (d < bd) { bd = d; best = s; } }
      setFrom(best); setLocating(false);
    }, () => setLocating(false), { enableHighAccuracy: true, timeout: 10000 });
  }

  const lines: MapLine[] = [];
  const points: MapPoint[] = [];
  if (sel) {
    sel.legs.forEach((l, k) => {
      const sh = shapes[l.route];
      const a = stops[l.from], b = stops[l.to];
      if (sh) {
        lines.push({ id: l.route + "-all", coords: sh, color: "#94a3b8", weight: 3, opacity: 0.6 });
        lines.push({ id: l.route, coords: sliceShape(sh, a, b), color: LEG_COLORS[k], weight: 6, tooltip: `Route ${l.route}` });
      }
      for (const s of [a, b]) points.push({ id: s.id + k, lat: s.lat, lon: s.lon, color: LEG_COLORS[k], radius: 8, ring: true, label: s.en });
    });
  } else if (overview) {
    for (const [id, p] of Object.entries(overview)) lines.push({ id, coords: decodePolyline(p), color: "#1e3a8a", weight: 1.5, opacity: 0.35 });
    for (const s of [from, to]) if (s) points.push({ id: s.id, lat: s.lat, lon: s.lon, radius: 8, ring: true, label: s.en });
  }
  const fitKey = sel ? sel.legs.map((l) => `${l.route}:${l.from}:${l.to}`).join("|") + (sel.legs.every((l) => shapes[l.route]) ? "+" : "") : "all";

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 grid gap-5 lg:grid-cols-[400px_1fr]">
      <section className="space-y-4">
        <div className="card p-4 space-y-3">
          <h1 className="text-lg font-semibold">Find a bus between two places</h1>
          <p className="text-xs text-slate-500">
            {meta ? `${meta.n_routes} NTC inter-provincial routes · ${meta.n_stops.toLocaleString()} stops · fares from ${meta.fare_date}` : "Loading the network…"}
          </p>
          <StopPicker label="From" stops={stops} value={from} onChange={setFrom} placeholder="e.g. Colombo, Kandy, Matara" />
          <div className="flex gap-2">
            <button className="btn-ghost text-xs" onClick={nearestToMe} disabled={!stops.length || locating}>{locating ? "Locating…" : "📍 Nearest stop to me"}</button>
            <button className="btn-ghost text-xs" onClick={() => { setFrom(to); setTo(from); }}>⇅ Swap</button>
          </div>
          <StopPicker label="To" stops={stops} value={to} onChange={setTo} placeholder="Destination town or stop" />
        </div>
        {res && meta && (
          <Results res={res} sel={sel} setSel={setSel} stops={stops} routeById={routeById} />
        )}
        {!res && (
          <div className="card p-4 text-sm text-slate-600 space-y-2">
            <p>Type a town or stop name in English, සිංහල or தமிழ். The finder lists direct buses first, then trips with one change.</p>
            <p>Fares follow the NTC normal fare scale for the number of fare stages travelled.</p>
            <p className="flex gap-3"><Link className="underline" href="/routes">Browse all routes</Link><Link className="underline" href="/stops">Browse all stops</Link></p>
          </div>
        )}
      </section>
      <section className="lg:sticky lg:top-20 h-fit">
        <Map lines={lines} points={points} fitKey={fitKey} className="h-[60vh] lg:h-[calc(100vh-7rem)]" />
      </section>
    </div>
  );
}

function legText(l: Leg, stops: Stop[]) {
  return `${stops[l.from].en} → ${stops[l.to].en}`;
}

function Results({ res, sel, setSel, stops, routeById }: {
  res: { direct: Trip[]; transfer: Trip[] }; sel: Trip | null; setSel: (t: Trip) => void; stops: Stop[]; routeById: Record<string, Route>;
}) {
  if (!res.direct.length && !res.transfer.length)
    return <div className="card p-4 text-sm">No route found with at most one change. Try a nearby bigger town.</div>;
  const item = (t: Trip, i: number) => {
    const on = sel === t;
    return (
      <li key={i}>
        <button onClick={() => setSel(t)} className={`w-full text-left p-3 rounded-lg border ${on ? "border-brand-600 bg-brand-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
          {t.legs.map((l, k) => {
            const r = routeById[l.route];
            return (
              <div key={k} className={k ? "mt-2 pt-2 border-t border-dashed border-slate-300" : ""}>
                <div className="flex items-center gap-2">
                  <span className="rounded px-1.5 py-0.5 text-xs font-semibold text-white" style={{ background: LEG_COLORS[k] }}>{l.route}</span>
                  <span className="text-sm font-medium truncate">{r ? `${r.o} – ${r.d}` : ""}</span>
                </div>
                <div className="text-xs text-slate-600 mt-1">{legText(l, stops)} · {l.stages} stage{l.stages === 1 ? "" : "s"}{l.fare != null ? ` · Rs. ${l.fare.toFixed(0)}` : ""}</div>
                <Link href={`/routes/${safeId(l.route)}`} onClick={(e) => e.stopPropagation()} className="text-xs text-brand-700 underline">Route details</Link>
              </div>
            );
          })}
          {t.legs.length > 1 && <div className="mt-2 text-xs text-slate-700">Total ≈ Rs. {t.fare?.toFixed(0)} · change at <b>{stops[t.transfer!].en}</b></div>}
        </button>
      </li>
    );
  };
  return (
    <div className="space-y-4">
      {res.direct.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-2">Direct buses ({res.direct.length})</h2>
          <ul className="space-y-2">{res.direct.map(item)}</ul>
        </div>
      )}
      {res.transfer.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-2">With one change</h2>
          <ul className="space-y-2">{res.transfer.map(item)}</ul>
        </div>
      )}
      <p className="text-xs text-slate-500">Fares are estimates from the NTC normal fare scale. Check with the conductor; timetables are not included.</p>
    </div>
  );
}
