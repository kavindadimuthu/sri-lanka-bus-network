"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import StopDepartures from "@/components/StopDepartures";
import Map, { type MapPoint } from "@/components/Map";
import Community from "@/components/Community";
import { Breadcrumb, CardHeader, ConfBadge, Container, Loading, RouteChip, RowArrow, SearchInput } from "@/components/ui";
import { Check, Crosshair, ExternalLink, MapPin } from "@/components/icons";
import { track } from "@/lib/track";
import { useSettings } from "@/lib/settings";
import { stopNames } from "@/lib/names";
import { SaveButton, ShareButton } from "@/components/SaveShare";
import Discussion from "@/components/Discussion";
import { METHOD_LABEL, hav, norm as normQ, routesP, safeId, seqP, stopsP, type Route, type Seq, type Stop } from "@/lib/data";

export default function StopDetail({ stopId }: { stopId?: string }) {
  const params = useParams<{ id: string }>();
  const id = stopId ?? decodeURIComponent(params.id);
  const router = useRouter();
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [filter, setFilter] = useState("");
  const cfg = useSettings();
  useEffect(() => { Promise.all([stopsP(), routesP(), seqP()]).then(([s, r, q]) => { setStops(s); setRoutes(r); setSeq(q); }); }, []);
  const stop = useMemo(() => stops.find((s) => s.id === id), [stops, id]);
  useEffect(() => {
    if (!stop) return;
    track("stop_view", { id: stop.id });
    document.title = `${stop.en} (${stop.id}) · Pathfinder LK`;
  }, [stop]);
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
  if (!stops.length) return <Loading />;
  if (!stop) return <Container className="py-10">Stop {id} not found. <Link className="btn-link" href="/stops">All stops</Link></Container>;
  const points: MapPoint[] = [
    ...(cfg.showNearby ? near : []).map(({ s }) => ({ id: s.id, lat: s.lat, lon: s.lon, color: "#94a3b8", radius: 5, label: s.en, onClick: () => router.push(`/stops/${s.id}`) })),
    { id: stop.id, lat: stop.lat, lon: stop.lon, color: "#1b55b2", radius: 10, ring: true, label: stop.en },
  ];
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, " ");
  const n = normQ(filter);
  const shown = serving.filter(({ r }) => !n || normQ(r.id).startsWith(n) || normQ(`${r.o} ${r.d}`).includes(n));
  return (
    <>
      <Breadcrumb items={[["Stops", "/stops"], [stop.en, null]]} />
      <Container className="py-6 space-y-4">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className={`display text-[2.375rem] sm:text-[3.25rem] ${stopNames(stop, cfg).primary.cls}`}>{stopNames(stop, cfg).primary.text}</h1>
              <RouteChip id={stop.id} dark />
              {cfg.showAccuracy && <ConfBadge c={stop.conf} />}
            </div>
            <p className="mt-2 text-[1rem] text-muted">
              {stopNames(stop, cfg).others.map((o, i) => <span key={i} className={o.cls}>{o.text} · </span>)}{cap(stop.type)} in {stop.district}{stop.province ? `, ${stop.province}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SaveButton item={{ kind: "stop", id: stop.id, label: stop.en, sub: `${stop.district} · ${stop.id}` }} />
            <ShareButton title={`Bus stop ${stop.en} (${stop.id})`} path={`/stops/${stop.id}`} />
            <Link className="btn-ghost" href={`/contribute?type=stop&id=${stop.id}`}><Check size={16} />Confirm or correct stop</Link>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_480px]">
          <div className="space-y-3 min-w-0">
            <Map points={points} fitKey={stop.id} fitTo={[[stop.lat, stop.lon]]} className="h-[46vh] min-h-[340px] lg:h-[460px]"
              panel={{ title: "Stop location", sub: `${stop.district}${stop.province ? ` · ${stop.province}` : ""}`, icon: <MapPin size={15} /> }} />
            <div className="card flex flex-wrap items-center gap-3 p-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-tint text-blue"><Crosshair size={16} /></span>
              <span className="flex-1 min-w-0">
                <span className="block font-mono text-[0.875rem] font-semibold">{stop.lat.toFixed(5)}, {stop.lon.toFixed(5)}</span>
                <span className="block text-[0.8125rem] text-muted">Position source: {METHOD_LABEL[stop.method] || stop.method}</span>
              </span>
              <a className="btn-ghost px-3 py-2 text-[0.8438rem]" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lon}#map=17/${stop.lat}/${stop.lon}`}>OpenStreetMap<ExternalLink size={14} /></a>
              <a className="btn-ghost px-3 py-2 text-[0.8438rem]" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lon}`}>Google Maps<ExternalLink size={14} /></a>
            </div>
          </div>
          <div className="space-y-4">
            {seq && <StopDepartures stop={stop} serving={serving.map((x) => x.r)} stops={stops} seq={seq} />}
            <div className="card overflow-hidden">
              <CardHeader title="Routes at this stop" sub={`${shown.length === serving.length ? "All" : shown.length} of ${serving.length} shown`} right={<span className="rounded-lg bg-blue-tint px-2 py-1 text-[0.7812rem] font-bold text-blue">{serving.length} routes</span>} />
              <div className="px-3 pb-2"><SearchInput value={filter} onChange={setFilter} placeholder="Filter by route number or destination" /></div>
              <ul className="max-h-[300px] overflow-y-auto border-t border-line">
                {shown.map(({ r, stage }) => (
                  <li key={r.id}>
                    <Link href={`/routes/${safeId(r.id)}`} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0 hover:bg-[#f7faff]">
                      <RouteChip id={r.id} />
                      <span className="flex-1 truncate text-[0.9062rem] font-semibold">{r.o} – {r.d}</span>
                      <span className="text-[0.75rem] text-soft">Stage {stage}</span>
                      <RowArrow />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            {cfg.showNearby && near.length > 0 && (
              <div className="card p-4">
                <h2 className="mb-2 text-[1.0625rem] font-bold tracking-[-0.02em]">Nearby stops</h2>
                <ul className="divide-y divide-line text-[0.875rem]">
                  {near.slice(0, 8).map(({ s, d }) => (
                    <li key={s.id}><Link className="flex justify-between py-1.5 hover:text-blue" href={`/stops/${s.id}`}><span className="font-semibold">{s.en}</span><span className="text-muted tabular-nums">{d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}</span></Link></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <Discussion type="stop" id={stop.id} label={stop.en} />
        {cfg.showCommunity && <Community type="stop" id={stop.id} />}
      </Container>
    </>
  );
}
