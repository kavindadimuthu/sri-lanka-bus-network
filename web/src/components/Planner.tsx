"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map, { type MapLine, type MapPoint } from "@/components/Map";
import StopPicker from "@/components/StopPicker";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import { SaveButton, ShareButton } from "@/components/SaveShare";
import { addRecent, clearRecent, getSettings, removeSaved, savedHref, useRecent, useSaved, useSettings } from "@/lib/settings";
import { Star, Trash2 } from "@/components/icons";
import { ArrowRight, ArrowUpDown, Calendar, ChevronRight, CircleDot, Crosshair, MapIcon, MapPin, Route as RouteIcon } from "@/components/icons";
import { Container } from "@/components/ui";
import { FareServiceNote, FareServicePicker } from "@/components/FareService";
import { track } from "@/lib/track";
import {
  decodePolyline, duration, fareFor, findTrips, hav, metaP, overviewP, routesP, safeId, seqP, shapeP, stopsP,
  type Meta, type Route, type Seq, type Service, type Stop, type Trip,
} from "@/lib/data";

const LEG_COLORS = ["#1b55b2", "#ea580c"];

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
      const home = getSettings().homeStop;
      if (f) setFrom(s.find((x) => x.id === f) || null);
      else if (home) setFrom(s.find((x) => x.id === home) || null); // the user's home stop
      if (t) setTo(s.find((x) => x.id === t) || null);
    });
    overviewP().then(setOverview);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once; the URL is only read at start
  }, []);
  const routeById = useMemo(() => Object.fromEntries(routes.map((r) => [r.id, r])), [routes]);
  const example = useMemo(() => {
    const a = stops.find((s) => s.id === "LK01870"), b = stops.filter((s) => s.en === "Kegalle").sort((x, y) => y.nRoutes - x.nRoutes)[0];
    return a && b ? [a, b] as const : null;
  }, [stops]);


  const cfg = useSettings();
  const saved = useSaved();
  const recent = useRecent();
  const res = useMemo(() => {
    if (!(from && to && seq && meta)) return null;
    const r = findTrips(stops, seq, meta, from, to);
    return cfg.showTransfers ? r : { ...r, transfer: [] };
  }, [from, to, seq, meta, stops, cfg.showTransfers]);
  const sel = picked && res && [...res.direct, ...res.transfer].includes(picked) ? picked : res ? res.direct[0] || res.transfer[0] || null : null;
  useEffect(() => {
    if (from && to && res) {
      track("trip_search", { from: from.id, to: to.id, direct: res.direct.length, transfer: res.transfer.length });
      addRecent({ kind: "trip", id: `${from.id}>${to.id}`, label: `${from.en} → ${to.en}` });
    }
  }, [from, to, res]);
  useEffect(() => {
    // keep the trip in the address (shareable), without a router round trip: that would fail and loop offline
    if (!from || !to) return;
    const url = `/?${new URLSearchParams({ from: from.id, to: to.id })}`;
    if (location.pathname + location.search !== url) window.history.replaceState(null, "", url);
  }, [from, to]);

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
    if (cfg.homeNetwork) for (const [id, p] of Object.entries(overview)) lines.push({ id, coords: decodePolyline(p), color: "#1b55b2", weight: 1.6, opacity: 0.55 });
    for (const s of [from, to]) if (s) points.push({ id: s.id, lat: s.lat, lon: s.lon, radius: 8, ring: true, label: s.en });
  }
  const fitKey = sel ? sel.legs.map((l) => `${l.route}:${l.from}:${l.to}`).join("|") + (sel.legs.every((l) => shapes[l.route]) ? "+" : "") : "all";

  const trip = sel ? `${stops[sel.legs[0].from]?.en} → ${stops[sel.legs[sel.legs.length - 1].to]?.en}` : null;
  return (
    <>
      <Container className="pt-5 empty:hidden"><AnnouncementBanner /></Container>
      <Container className="pt-8 lg:pt-12 pb-6 grid gap-8 lg:gap-10 lg:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
        <section className="min-w-0">
          <h1 className="display text-[3.375rem] sm:text-[4.5rem] lg:text-[5.125rem]">Find your<br /><span className="text-blue">journey path</span></h1>
          <p className="mt-5 text-[1.0625rem] leading-7 text-muted">Plan a bus journey across Sri Lanka.<br className="hidden sm:block" /> Find routes, stops, and fares along the way.</p>
          <div className="card mt-7 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[1.3125rem] font-bold tracking-[-0.03em]">Plan your trip</h2>
              <button className="btn-link" onClick={nearestToMe} disabled={!stops.length || locating}><Crosshair size={15} />{locating ? "Locating…" : "Nearest stop"}</button>
            </div>
            <div className="relative space-y-2">
              <StopPicker boxed label="From" icon={<CircleDot size={18} />} stops={stops} value={from} onChange={setFrom} placeholder="Starting town or stop" />
              <button aria-label="Swap from and to" onClick={() => { setFrom(to); setTo(from); }}
                className="absolute right-4 top-1/2 z-10 -translate-y-1/2 grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-ink shadow-sm hover:bg-blue-tint"><ArrowUpDown size={16} /></button>
              <StopPicker boxed label="To" icon={<MapPin size={18} />} stops={stops} value={to} onChange={setTo} placeholder="Destination town or stop" />
            </div>
            <button className="btn-primary mt-3 w-full justify-between py-3 text-[0.9375rem]" disabled={!from || !to}
              onClick={() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {from && to && res ? `${res.direct.length + res.transfer.length ? `${res.direct.length} direct, ${res.transfer.length} with a change` : "No bus found"}` : "Find a path"}<ArrowRight size={17} />
            </button>
            {example && !from && !to && (
              <p className="mt-3 text-[0.8125rem] text-muted">Try <button className="font-semibold text-blue underline underline-offset-2" onClick={() => { setFrom(example[0]); setTo(example[1]); }}>Colombo → Kegalle</button></p>
            )}
          </div>
          <div className="mt-5 flex gap-6">
            <Link href="/routes" className="btn-link"><RouteIcon size={16} />Browse routes<ChevronRight size={15} /></Link>
            <Link href="/stops" className="btn-link"><MapPin size={16} />Browse stops<ChevronRight size={15} /></Link>
          </div>
          {res && meta && from && to && (
            <div id="results" className="mt-6 scroll-mt-24 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex-1 text-[1.1875rem] font-bold tracking-[-0.03em]">{from.en} → {to.en}</h2>
                <SaveButton item={{ kind: "trip", id: `${from.id}>${to.id}`, label: `${from.en} → ${to.en}`, sub: res.direct.length ? `${res.direct.length} direct bus${res.direct.length === 1 ? "" : "es"}` : undefined }} />
                <ShareButton title={`Bus from ${from.en} to ${to.en}`} path={`/?from=${from.id}&to=${to.id}`} />
              </div>
              {cfg.showFares && (res.direct.length > 0 || res.transfer.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-[0.8125rem] font-semibold text-muted">Fares for</span><FareServicePicker />
                  <FareServiceNote service={cfg.fareService} className="basis-full" />
                </div>
              )}
              <Results res={res} sel={sel} setSel={setSel} stops={stops} routeById={routeById} showFares={cfg.showFares} meta={meta} service={cfg.fareService} />
            </div>
          )}
          {!res && (saved.length > 0 || recent.length > 0) && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {saved.length > 0 && (
                <div className="card p-4">
                  <h2 className="mb-2 flex items-center gap-2 text-[0.9375rem] font-bold"><Star size={16} className="text-amber-500" fill="currentColor" />Saved</h2>
                  <ul className="divide-y divide-line">
                    {saved.slice(0, 6).map((x) => (
                      <li key={x.kind + x.id} className="flex items-center gap-2 py-2">
                        <Link href={savedHref(x)} className="flex-1 min-w-0"><span className="block truncate text-[0.9062rem] font-semibold text-blue">{x.label}</span>{x.sub && <span className="block truncate text-[0.75rem] text-soft">{x.sub}</span>}</Link>
                        <button aria-label={`Remove ${x.label}`} onClick={() => removeSaved(x.kind, x.id)} className="rounded-lg p-1.5 text-soft hover:bg-paper hover:text-red-700"><Trash2 size={15} /></button>
                      </li>
                    ))}
                  </ul>
                  {saved.length > 6 && <Link href="/settings" className="btn-link mt-1 text-[0.8125rem]">All saved<ChevronRight size={14} /></Link>}
                </div>
              )}
              {recent.length > 0 && (
                <div className="card p-4">
                  <div className="mb-2 flex items-center justify-between"><h2 className="text-[0.9375rem] font-bold">Recent searches</h2><button onClick={clearRecent} className="text-[0.75rem] font-semibold text-soft hover:text-ink">Clear</button></div>
                  <ul className="divide-y divide-line">
                    {recent.slice(0, 5).map((x) => (
                      <li key={x.id}><Link href={savedHref(x)} className="flex items-center gap-2 py-2 text-[0.9062rem] font-semibold hover:text-blue"><MapIcon size={15} className="text-soft" /><span className="truncate">{x.label}</span></Link></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
        <section className="min-w-0 lg:sticky lg:top-[88px] h-fit">
          <Map lines={lines} points={points} fitKey={fitKey} className="h-[56vh] min-h-[380px] lg:h-[calc(100vh-120px)] lg:max-h-[640px]"
            panel={sel ? { title: trip || "Your trip", sub: sel.legs.map((l) => `Route ${l.route}`).join(" + "), icon: <RouteIcon size={15} /> } : { title: "Explore Sri Lanka", sub: "Inter-provincial bus routes", icon: <MapIcon size={15} /> }}
            legend={<span className="flex items-center gap-2 font-semibold"><span className="h-[3px] w-6 rounded bg-blue" />{sel ? "Your bus" : "Bus routes"}{sel && sel.legs.length > 1 && <><span className="ml-2 h-[3px] w-6 rounded bg-orange-600" />Second bus</>}</span>} />
        </section>
      </Container>
      <Container className="pb-8">
        <div className="card grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line bg-[#eef4fd]">
          {[[<RouteIcon key="r" size={18} />, meta ? meta.n_routes.toLocaleString() : "…", "Inter-provincial routes"],
            [<MapPin key="s" size={18} />, meta ? meta.n_stops.toLocaleString() : "…", "Bus stops"],
            [<Calendar key="c" size={18} />, meta ? new Date(meta.fare_date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "…", "NTC fare table in use"]]
            .map(([icon, v, k], i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-tint text-blue">{icon}</span>
                <span><span className="block text-[1.5rem] font-extrabold tracking-[-0.03em] leading-tight">{v}</span><span className="text-[0.8125rem] text-muted">{k}</span></span>
              </div>
            ))}
        </div>
      </Container>
    </>
  );
}

function Results({ res, sel, setSel, stops, routeById, showFares, meta, service }: {
  res: { direct: Trip[]; transfer: Trip[] }; sel: Trip | null; setSel: (t: Trip) => void; stops: Stop[]; routeById: Record<string, Route>; showFares: boolean;
  meta: Meta; service: Service;
}) {
  const fare = (stages: number) => fareFor(meta, stages, service);
  // journey time of a leg: the route's own minutes per fare stage (from its timetable, or estimated from road length)
  const legMin = (rid: string, stages: number) => { const r = routeById[rid]; return r?.jm && r.stages ? Math.round((r.jm / r.stages) * stages) : null; };
  const tripMin = (t: Trip) => t.legs.reduce<number | null>((sum, l) => { const m = legMin(l.route, l.stages); return sum == null || m == null ? null : sum + m; }, 0);
  const total = (t: Trip) => t.legs.reduce<number | null>((sum, l) => { const f = fare(l.stages); return sum == null || f == null ? null : sum + f; }, 0);
  if (!res.direct.length && !res.transfer.length)
    return <div className="card p-5 text-[0.9375rem]">No route found with at most one change. Try a nearby bigger town.</div>;
  const item = (t: Trip, i: number) => {
    const on = sel === t;
    return (
      <li key={i}>
        <div role="button" tabIndex={0} onClick={() => setSel(t)} onKeyDown={(e) => e.key === "Enter" && setSel(t)}
          className={`card cursor-pointer p-4 transition ${on ? "border-blue ring-4 ring-blue-light/50" : "hover:border-blue/40"}`}>
          {t.legs.map((l, k) => {
            const r = routeById[l.route];
            return (
              <div key={k} className={k ? "mt-3 pt-3 border-t border-dashed border-line" : ""}>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md px-2 py-0.5 font-mono text-[0.7812rem] font-bold text-white" style={{ background: LEG_COLORS[k] }}>{l.route}</span>
                  <span className="flex-1 truncate font-semibold">{r ? `${r.o} – ${r.d}` : ""}</span>
                  {showFares && fare(l.stages) != null && <span className="font-bold tabular-nums">Rs. {fare(l.stages)!.toFixed(0)}</span>}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-3 text-[0.8125rem] text-muted">
                  <span className="truncate">{stops[l.from].en} → {stops[l.to].en} · {l.stages} stage{l.stages === 1 ? "" : "s"}{legMin(l.route, l.stages) ? ` · about ${duration(legMin(l.route, l.stages)!)}` : ""}</span>
                  <Link href={`/routes/${safeId(l.route)}`} onClick={(e) => e.stopPropagation()} className="btn-link text-[0.8125rem] shrink-0">Route<ChevronRight size={14} /></Link>
                </div>
              </div>
            );
          })}
          {t.legs.length > 1 && <div className="mt-3 rounded-lg bg-paper px-3 py-2 text-[0.8125rem]">Change at <b>{stops[t.transfer!].en}</b>{showFares && total(t) != null && <> · total about <b>Rs. {total(t)!.toFixed(0)}</b></>}{tripMin(t) ? <> · about <b>{duration(tripMin(t)!)}</b> on the buses</> : null}</div>}
        </div>
      </li>
    );
  };
  return (
    <div className="space-y-5">
      {res.direct.length > 0 && <div><h2 className="mb-2.5 text-[0.9375rem] font-bold">Direct buses <span className="font-normal text-muted">({res.direct.length})</span></h2><ul className="space-y-2.5">{res.direct.map(item)}</ul></div>}
      {res.transfer.length > 0 && <div><h2 className="mb-2.5 text-[0.9375rem] font-bold">With one change</h2><ul className="space-y-2.5">{res.transfer.map(item)}</ul></div>}
      <p className="text-[0.7812rem] text-soft">Fares are estimates from the NTC normal fare scale. Check with the conductor; timetables are not included.</p>
    </div>
  );
}
