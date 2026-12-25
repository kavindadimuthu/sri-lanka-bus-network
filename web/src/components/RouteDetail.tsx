"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { type MapPoint } from "@/components/Map";
import Community from "@/components/Community";
import { ConfBadge } from "@/components/ui";
import { track } from "@/lib/track";
import {
  CONF_COLOR, decodePolyline, metaP, routesP, safeId, seqP, shapeP, stopsP, unsafeId, type Meta, type Route, type Seq, type Stop,
} from "@/lib/data";

export default function RouteDetail() {
  const params = useParams<{ id: string }>();
  const id = unsafeId(params.id);
  const [route, setRoute] = useState<Route | null | undefined>(undefined);
  const [stops, setStops] = useState<Stop[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [shape, setShape] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    routesP().then((rs) => setRoute(rs.find((r) => r.id === id) || null));
    Promise.all([stopsP(), seqP(), metaP()]).then(([s, q, m]) => { setStops(s); setSeq(q); setMeta(m); });
    shapeP(id).then((s) => setShape(decodePolyline(s.p))).catch(() => setShape([]));
  }, [id]);
  useEffect(() => { if (route) track("route_view", { id: route.id }); }, [route]);
  const rows = useMemo(() => {
    if (!seq || !stops.length || !seq[id]) return [];
    const [ss, st] = seq[id];
    return ss.map((si, k) => ({ stop: stops[si], stage: st[k], k }));
  }, [seq, stops, id]);
  if (route === undefined) return <div className="p-8 text-slate-500">Loading…</div>;
  if (route === null) return <div className="p-8">Route {id} not found. <Link className="underline" href="/routes">All routes</Link></div>;
  const fareAt = (stage: number) => meta?.fares.find((f) => f[0] === stage)?.[1];
  const points: MapPoint[] = rows.map((r) => ({
    id: `${r.k}`, lat: r.stop.lat, lon: r.stop.lon, color: CONF_COLOR[r.stop.conf], radius: sel === r.k ? 9 : r.k === 0 || r.k === rows.length - 1 ? 7 : 3.5,
    ring: sel === r.k, label: `${r.stage}. ${r.stop.en}`, onClick: () => { setSel(r.k); document.getElementById(`st-${r.k}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); },
  }));
  const s = sel != null ? rows[sel] : null;
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="rounded-lg bg-brand-700 px-3 py-1.5 font-mono text-lg font-bold text-white">{route.id}</span>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-semibold">{route.o} – {route.d}</h1>
          <div className="si text-slate-600">{route.o_si} – {route.d_si}</div>
          {route.via && <div className="text-sm text-slate-600">via {route.via}</div>}
        </div>
        <Link className="btn-ghost" href={`/contribute?type=route&id=${encodeURIComponent(route.id)}`}>✎ Report about this route</Link>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        {[["Length", route.km != null ? `${route.km} km` : "–"], ["Stops", route.n], ["Fare stages", route.stages],
          ["Full fare", route.fare != null ? `Rs. ${route.fare.toLocaleString()}` : "–"], ["Precise stops", route.hq != null ? `${Math.round(route.hq * 100)}%` : "–"]]
          .map(([k, v]) => <div key={k as string} className="card p-3"><div className="text-xs text-slate-500">{k}</div><div className="font-semibold">{v}</div></div>)}
      </div>
      {route.parts.length > 1 && (
        <p className="text-sm text-slate-600">Through route made of: {route.parts.map((p, i) => <span key={p}>{i ? " + " : ""}<Link className="underline" href={`/routes/${safeId(p)}`}>{p}</Link></span>)}</p>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
        <div className="lg:sticky lg:top-20 h-fit space-y-3">
          <Map lines={shape.length ? [{ id: route.id, coords: shape, weight: 5 }] : []} points={points} fitKey={`${route.id}:${shape.length > 0}:${rows.length}`} className="h-[55vh] lg:h-[calc(100vh-8rem)]" />
          <div className="flex flex-wrap gap-3 text-xs text-slate-600">
            {(["h", "m", "l"] as const).map((c) => <span key={c} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: CONF_COLOR[c] }} />{({ h: "precise position", m: "approximate", l: "estimated on the road" })[c]}</span>)}
          </div>
        </div>
        <div className="space-y-3">
          {s && (
            <div className="card p-3 border-brand-600">
              <div className="text-xs text-slate-500">Stage {s.stage}</div>
              <div className="font-semibold">{s.stop.en} <span className="si font-normal text-slate-600">{s.stop.si}</span></div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link className="btn-ghost text-xs" href={`/stops/${s.stop.id}`}>Stop page</Link>
                <Link className="btn-primary text-xs" href={`/contribute?type=route_stop&id=${encodeURIComponent(`${route.id}|${s.stage}`)}`}>✎ Report this stop on this route</Link>
              </div>
            </div>
          )}
          <div className="card divide-y divide-slate-100">
            {rows.map((r) => (
              <button id={`st-${r.k}`} key={r.k} onClick={() => setSel(r.k)} className={`w-full text-left px-3 py-2 flex items-center gap-3 ${sel === r.k ? "bg-brand-50" : "hover:bg-slate-50"}`}>
                <span className="w-8 text-right font-mono text-xs text-slate-500">{r.stage}</span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-sm font-medium">{r.stop.en}</span>
                  <span className="block truncate si text-xs text-slate-500">{r.stop.si}</span>
                </span>
                <span className="text-right">
                  <span className="block text-xs text-slate-700">{fareAt(r.stage) != null ? `Rs. ${fareAt(r.stage)!.toFixed(0)}` : ""}</span>
                  <ConfBadge c={r.stop.conf} />
                </span>
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">Fares are from the route&apos;s start ({route.o}). Between two stops, the fare is the NTC fare for the number of stages between them.</p>
          <Community type="route" id={route.id} />
        </div>
      </div>
    </div>
  );
}
