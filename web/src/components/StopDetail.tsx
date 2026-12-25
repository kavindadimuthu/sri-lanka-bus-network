"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { type MapPoint } from "@/components/Map";
import Community from "@/components/Community";
import { ConfBadge } from "@/components/ui";
import { track } from "@/lib/track";
import { CONF_COLOR, METHOD_LABEL, hav, routesP, safeId, seqP, stopsP, type Route, type Seq, type Stop } from "@/lib/data";

export default function StopDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  useEffect(() => { Promise.all([stopsP(), routesP(), seqP()]).then(([s, r, q]) => { setStops(s); setRoutes(r); setSeq(q); }); }, []);
  const stop = useMemo(() => stops.find((s) => s.id === id), [stops, id]);
  useEffect(() => { if (stop) track("stop_view", { id: stop.id }); }, [stop]);
  const serving = useMemo(() => {
    if (!stop || !seq) return [];
    const byId = Object.fromEntries(routes.map((r) => [r.id, r]));
    const out: { r: Route; stage: number; pos: number; n: number }[] = [];
    for (const [rid, [ss, st]] of Object.entries(seq)) {
      const k = ss.indexOf(stop.i);
      if (k >= 0 && byId[rid]) out.push({ r: byId[rid], stage: st[k], pos: k, n: ss.length });
    }
    return out.sort((a, b) => a.r.id.localeCompare(b.r.id, undefined, { numeric: true }));
  }, [stop, seq, routes]);
  const near = useMemo(() => stop ? stops.filter((s) => s.i !== stop.i && Math.abs(s.lat - stop.lat) < 0.03 && Math.abs(s.lon - stop.lon) < 0.03)
    .map((s) => ({ s, d: hav([stop.lat, stop.lon], [s.lat, s.lon]) })).filter((x) => x.d < 2500).sort((a, b) => a.d - b.d).slice(0, 12) : [], [stop, stops]);
  if (!stops.length) return <div className="p-8 text-slate-500">Loading…</div>;
  if (!stop) return <div className="p-8">Stop {id} not found. <Link className="underline" href="/stops">All stops</Link></div>;
  const points: MapPoint[] = [
    ...near.map(({ s }) => ({ id: s.id, lat: s.lat, lon: s.lon, color: "#94a3b8", radius: 5, label: s.en, onClick: () => router.push(`/stops/${s.id}`) })),
    { id: stop.id, lat: stop.lat, lon: stop.lon, color: CONF_COLOR[stop.conf], radius: 10, ring: true, label: stop.en },
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-500 font-mono">{stop.id}</div>
          <h1 className="text-2xl font-semibold">{stop.en}</h1>
          <div className="si text-lg text-slate-700">{stop.si}</div>
          {stop.ta && <div className="ta text-slate-600">{stop.ta}</div>}
          <div className="mt-1 text-sm text-slate-600">{stop.type} · {stop.district}{stop.province ? `, ${stop.province}` : ""}</div>
        </div>
        <Link className="btn-primary" href={`/contribute?type=stop&id=${stop.id}`}>✎ Correct or confirm this stop</Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          <Map points={points} fitKey={stop.id} fitTo={[[stop.lat, stop.lon]]} className="h-[50vh]" />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <ConfBadge c={stop.conf} />
            <span className="text-slate-600">Position: {METHOD_LABEL[stop.method] || stop.method}</span>
            <a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lon}`}>Open in Google Maps</a>
            <span className="text-slate-400 font-mono text-xs">{stop.lat.toFixed(5)}, {stop.lon.toFixed(5)}</span>
          </div>
        </div>
        <div className="space-y-3">
          <div className="card">
            <h2 className="px-3 pt-3 text-sm font-semibold">Routes through this stop ({serving.length})</h2>
            <ul className="divide-y divide-slate-100 max-h-[50vh] overflow-auto">
              {serving.map(({ r, stage }) => (
                <li key={r.id}>
                  <Link href={`/routes/${safeId(r.id)}`} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50">
                    <span className="rounded bg-brand-700 px-1.5 py-0.5 font-mono text-xs font-semibold text-white">{r.id}</span>
                    <span className="flex-1 truncate text-sm">{r.o} – {r.d}</span>
                    <span className="text-xs text-slate-500">stage {stage}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {near.length > 0 && (
            <div className="card p-3">
              <h2 className="text-sm font-semibold mb-1">Nearby stops</h2>
              <ul className="text-sm space-y-1">
                {near.map(({ s, d }) => <li key={s.id}><Link className="hover:underline" href={`/stops/${s.id}`}>{s.en}</Link> <span className="text-xs text-slate-500">{d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}</span></li>)}
              </ul>
            </div>
          )}
          <Community type="stop" id={stop.id} />
        </div>
      </div>
    </div>
  );
}
