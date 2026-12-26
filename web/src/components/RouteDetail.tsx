"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { type MapPoint } from "@/components/Map";
import Community from "@/components/Community";
import { Breadcrumb, CardHeader, ConfBadge, Container, Loading, RouteChip, StatStrip } from "@/components/ui";
import { Clock, Flag, MapPin, Printer, Route as RouteIcon } from "@/components/icons";
import { track } from "@/lib/track";
import { useSettings } from "@/lib/settings";
import { FareServiceNote, FareServicePicker } from "@/components/FareService";
import RouteTimetable from "@/components/RouteTimetable";
import { routeNames, stopNames } from "@/lib/names";
import { SaveButton, ShareButton } from "@/components/SaveShare";
import PrintRoute from "@/components/PrintRoute";
import Discussion from "@/components/Discussion";
import {
  CONF_COLOR, decodePolyline, duration, fareFor, metaP, routesP, safeId, seqP, serviceLabel, shapeP, stopsP, unsafeId, type Meta, type Route, type Seq, type Stop,
} from "@/lib/data";

export default function RouteDetail({ routeId }: { routeId?: string }) {
  const params = useParams<{ id: string }>();
  const id = routeId ?? unsafeId(params.id);
  const [route, setRoute] = useState<Route | null | undefined>(undefined);
  const [stops, setStops] = useState<Stop[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [shape, setShape] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const cfg = useSettings();
  useEffect(() => {
    routesP().then((rs) => setRoute(rs.find((r) => r.id === id) || null));
    Promise.all([stopsP(), seqP(), metaP()]).then(([s, q, m]) => { setStops(s); setSeq(q); setMeta(m); });
    shapeP(id).then((s) => setShape(decodePolyline(s.p))).catch(() => setShape([]));
  }, [id]);
  useEffect(() => {
    if (!route) return;
    track("route_view", { id: route.id });
    document.title = `${route.o} – ${route.d} (${route.id}) · Pathfinder LK`;
  }, [route]);
  const rows = useMemo(() => {
    if (!seq || !stops.length || !seq[id]) return [];
    const [ss, st] = seq[id];
    return ss.map((si, k) => ({ stop: stops[si], stage: st[k], k }));
  }, [seq, stops, id]);
  if (route === undefined) return <Loading />;
  if (route === null) return <Container className="py-10">Route {id} not found. <Link className="btn-link" href="/routes">All routes</Link></Container>;
  const fareAt = (stage: number) => fareFor(meta, stage, cfg.fareService);
  const fullFare = fareFor(meta, route.stages, cfg.fareService) ?? (cfg.fareService === "normal" ? route.fare : null);
  const last = rows.length - 1;
  const nm = routeNames(route, cfg);
  const points: MapPoint[] = rows.filter((r) => cfg.showEstimated || r.stop.conf !== "l" || r.k === 0 || r.k === last).map((r) => ({
    id: `${r.k}`, lat: r.stop.lat, lon: r.stop.lon, color: r.k === 0 || r.k === last ? "#1b55b2" : CONF_COLOR[r.stop.conf],
    radius: sel === r.k ? 9 : r.k === 0 || r.k === last ? 7 : 3.5,
    ring: sel === r.k, label: `${r.stage}. ${r.stop.en}`, onClick: () => { setSel(r.k); document.getElementById(`st-${r.k}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); },
  }));
  const s = sel != null ? rows[sel] : null;
  return (
    <>
      <PrintRoute route={route} rows={rows} meta={meta} />
      <div className="print:hidden">
      <Breadcrumb items={[["Routes", "/routes"], [`${route.o} – ${route.d}`, null]]} />
      <Container className="py-6 space-y-4">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className={`display text-[2.375rem] sm:text-[3.25rem] ${nm.primary.cls}`}>{nm.primary.text}</h1>
              <RouteChip id={route.id} dark />
            </div>
            <p className="mt-2 text-[1rem] text-muted">{nm.other && <span className={nm.other.cls}>{nm.other.text}</span>}{route.via && <>{nm.other ? " · " : ""}Via {route.via}</>}</p>
            {route.parts.length > 1 && (
              <p className="mt-1 text-[0.8438rem] text-muted">Through route made of {route.parts.map((p, i) => <span key={p}>{i ? " + " : ""}<Link className="font-semibold text-blue hover:underline" href={`/routes/${safeId(p)}`}>{p}</Link></span>)}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <SaveButton item={{ kind: "route", id: route.id, label: `${route.id} · ${route.o} – ${route.d}`, sub: route.via ? `via ${route.via}` : undefined }} />
            <ShareButton title={`Bus route ${route.id}: ${route.o} – ${route.d}`} path={`/routes/${safeId(route.id)}`} />
            <button className="btn-ghost" onClick={() => window.print()}><Printer size={16} />Print</button>
            <Link className="btn-ghost" href={`/contribute?type=route&id=${encodeURIComponent(route.id)}`}><Flag size={16} />Report an issue</Link>
          </div>
        </div>
        <StatStrip items={[["Distance", route.km != null ? `${route.km} km` : "–"],
          ["Journey" + (route.js === "e" ? " (estimated)" : route.js === "tl" ? " (luxury)" : route.js === "ts" ? " (semi-luxury)" : ""), route.jm ? `${route.js === "e" ? "~" : ""}${duration(route.jm)}` : "–"],
          ["Stops", route.n], ["Fare stages", route.stages],
          ...(cfg.showFares ? [[cfg.fareService === "normal" ? "Full fare" : `Full fare (${serviceLabel(cfg.fareService).toLowerCase()})`, fullFare != null ? `Rs. ${fullFare.toLocaleString()}` : "–"] as [string, string]] : []),
          ...(cfg.showAccuracy ? [["Precisely mapped", route.hq != null ? `${Math.round(route.hq * 100)}%` : "–"] as [string, string]] : [])]} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_480px]">
          <div className="space-y-2 min-w-0">
            <Map lines={shape.length ? [{ id: route.id, coords: shape, weight: 5 }] : []} points={points} fitKey={`${route.id}:${shape.length > 0}:${rows.length}`}
              className="h-[52vh] min-h-[360px] lg:h-[620px]" panel={{ title: `Route ${route.id}`, sub: `${route.o} → ${route.d}`, icon: <RouteIcon size={15} /> }}
              legend={<span className="flex flex-wrap gap-x-3 gap-y-1 font-semibold">{(["h", "m", "l"] as const).map((c) => <span key={c} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CONF_COLOR[c] }} />{({ h: "Precise", m: "Approximate", l: "Estimated" })[c]}</span>)}</span>} />
            <p className="px-1 text-[0.8125rem] text-muted">Select a stop to highlight it. Fares are from {route.o}; between two stops the fare is the NTC fare for the stages between them.</p>
          </div>
          <div className="card flex flex-col lg:h-[620px] overflow-hidden">
            <CardHeader title="Stops along the route" sub={`${route.o} → ${route.d}`} right={<span className="rounded-lg bg-blue-tint px-2 py-1 text-[0.7812rem] font-bold text-blue">{rows.length} stops</span>} />
            {s && (
              <div className="mx-3 mb-2 rounded-xl border border-blue/30 bg-blue-tint/60 p-3">
                <div className="text-[0.75rem] font-semibold text-muted">Stage {s.stage}</div>
                <div className="font-bold">{s.stop.en} <span className="si font-normal text-muted">{s.stop.si}</span></div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link className="btn-ghost px-3 py-1.5 text-[0.8125rem]" href={`/stops/${s.stop.id}`}><MapPin size={14} />Stop page</Link>
                  <Link className="btn-primary px-3 py-1.5 text-[0.8125rem]" href={`/contribute?type=route_stop&id=${encodeURIComponent(`${route.id}|${s.stage}`)}`}><Flag size={14} />Report this stop</Link>
                </div>
              </div>
            )}
            {cfg.showFares && (
              <div className="border-t border-line px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[0.8125rem] font-semibold text-muted">Fares for</span><FareServicePicker /></div>
                <FareServiceNote service={cfg.fareService} has={route.tt ? route.sv ?? [] : null} className="mt-1.5 text-[0.75rem]" />
              </div>
            )}
            <div className="flex justify-between border-y border-line bg-[#f3f7fd] px-4 py-2 text-[0.75rem] font-semibold text-muted"><span>Stage · stop</span>{cfg.showFares && <span>Fare from {route.o}</span>}</div>
            <ol className="flex-1 overflow-y-auto">
              {rows.map((r) => (
                <li key={r.k}>
                  <button id={`st-${r.k}`} onClick={() => setSel(r.k)} className={`relative flex w-full items-center gap-3 px-4 py-2 text-left ${sel === r.k ? "bg-blue-tint/70" : "hover:bg-[#f7faff]"}`}>
                    <span className="relative flex w-5 justify-center self-stretch">
                      {r.k > 0 && <span className="absolute top-0 h-1/2 w-px bg-line" />}
                      {r.k < last && <span className="absolute bottom-0 h-1/2 w-px bg-line" />}
                      <span className="relative mt-[13px] h-3.5 w-3.5 rounded-full border-[2.5px] bg-white" style={{ borderColor: r.k === 0 || r.k === last ? "#1b55b2" : CONF_COLOR[r.stop.conf] }} />
                    </span>
                    <span className="flex-1 min-w-0 py-0.5">
                      <span className={`block truncate text-[0.9062rem] font-semibold ${stopNames(r.stop, cfg).primary.cls}`}><span className="mr-1.5 font-mono text-[0.7188rem] text-soft">{r.stage}</span>{stopNames(r.stop, cfg).primary.text}</span>
                      {stopNames(r.stop, cfg).others.slice(0, 1).map((o, i) => <span key={i} className={`block truncate text-[0.7812rem] text-muted ${o.cls}`}>{o.text}</span>)}
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      {cfg.showFares && <span className="text-[0.8438rem] font-bold tabular-nums">{fareAt(r.stage) != null ? `Rs. ${fareAt(r.stage)!.toFixed(0)}` : ""}</span>}
                      {cfg.showAccuracy && <ConfBadge c={r.stop.conf} />}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
        {route.tt ? <RouteTimetable routeId={route.id} rows={rows} sel={sel} /> : (
          <p className="card flex items-center gap-2 px-4 py-3 text-[0.875rem] text-muted"><Clock size={16} className="shrink-0" />
            No timetable for this route yet.{route.jm ? ` The journey takes about ${duration(route.jm)}, estimated from the road distance.` : ""}</p>
        )}
        <Discussion type="route" id={route.id} label={`route ${route.id}`} />
        {cfg.showCommunity && <Community type="route" id={route.id} />}
      </Container>
      </div>
    </>
  );
}
