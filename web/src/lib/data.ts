// Client-side access to the compact dataset files in /data (written by scripts/export_web.py).
export type Stop = {
  i: number; id: string; en: string; si: string; ta: string; lat: number; lon: number; type: string;
  district: string; province: string; nRoutes: number; conf: "h" | "m" | "l" | "e"; method: string;
};
export type Route = {
  id: string; base: string; type: string; o: string; d: string; o_si: string; d_si: string; via: string;
  km: number | null; fare: number | null; n: number; stages: number; prov: string[]; dist: string[]; hq: number | null;
  parts: string[];
  /** journey time in minutes; js: "t" timetable, "tl"/"ts" luxury/semi-luxury timetable, "e" estimated from road length */
  jm?: number | null; js?: "t" | "tl" | "ts" | "e" | null;
  /** 1 when the route has an NTC timetable (timetables/<id>.json) */
  tt?: number;
  /** service types other than normal that run on the route, from its timetable */
  sv?: Service[];
};
export type Meta = {
  version: string; built?: string; n_routes: number; n_stops: number; n_route_stops: number;
  /** [stages travelled, normal, semi-luxury, luxury] (older data files have the normal fare only) */
  fares: number[][]; fare_date: string; repo: string;
  /** average speed used for estimated journey times */
  kmh?: number | null;
};
/** NTC service types; each has its own national fare table */
export type Service = "normal" | "semi_luxury" | "luxury";
export const SERVICES: { id: Service; label: string }[] = [
  { id: "normal", label: "Normal" }, { id: "semi_luxury", label: "Semi-luxury" }, { id: "luxury", label: "Luxury" },
];
const SERVICE_COL: Record<Service, number> = { normal: 1, semi_luxury: 2, luxury: 3 };
export const serviceLabel = (s: Service) => SERVICES.find((x) => x.id === s)?.label ?? "Normal";
export type Seq = Record<string, [number[], number[]]>;

const cache = new Map<string, Promise<unknown>>();
function load<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(path) as Promise<T>;
}

type StopRow = [string, string, string, string, number, number, string, string, string, number, Stop["conf"], string];
export async function getStops(): Promise<Stop[]> {
  const rows = await load<StopRow[]>("/data/stops.json");
  return rows.map((r, i) => ({
    i, id: r[0], en: r[1], si: r[2], ta: r[3], lat: r[4], lon: r[5], type: r[6], district: r[7], province: r[8],
    nRoutes: r[9], conf: r[10], method: r[11],
  }));
}
let stopsMemo: Promise<Stop[]> | null = null;
export const stopsP = () => (stopsMemo ??= getStops());
export const routesP = () => load<Route[]>("/data/routes.json");
export const seqP = () => load<Seq>("/data/seq.json");
export const metaP = () => load<Meta>("/data/meta.json");
export const overviewP = () => load<Record<string, string>>("/data/overview.json");
export const safeId = (id: string) => id.replace(/\//g, "~");
export const unsafeId = (s: string) => decodeURIComponent(s).replace(/~/g, "/");
// ---------------------------------------------------------------- timetables
export type TTTrip = {
  /** first position in the route's stop list; t[i] = minutes after midnight at position k0 + i (null = no time) */
  k0: number; t: (number | null)[];
  /** positions with a printed (timetable) time; the rest are estimated */
  p: number[]; end: number; o: string; n: string;
  /** service type of this trip (timetables can mix normal, semi-luxury and luxury buses) */
  s?: Service;
};
export type TTGroup = { src: string; dir: string; rev: boolean; cols: number[]; names?: string[]; days: string; service: Service; trips: TTTrip[] };
export type TTSource = { title: string; service: Service; days: string; eff: string; url: string; pub: string };
export type Timetable = { id: string; sources: Record<string, TTSource>; groups: TTGroup[] };
export const timetableP = (id: string) => load<Timetable>(`/data/timetables/${encodeURIComponent(safeId(id))}.json`);
export const DAY_LABEL: Record<string, string> = { all: "Every day", normal_day: "Normal days", special_day: "Special days" };
/** minutes after midnight -> "6:35" (times past midnight wrap: 24:15 -> "0:15") */
export const clock = (m: number) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`;
/** minutes -> "2 h 20 min" */
export const duration = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);
/** time of a trip at a stop position, or null */
export const tripTime = (t: TTTrip, k: number) => (k >= t.k0 && k < t.k0 + t.t.length ? t.t[k - t.k0] : null);

export const shapeP = (id: string) => load<{ id: string; p: string }>(`/data/shapes/${encodeURIComponent(safeId(id))}.json`);

export function decodePolyline(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = s.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lon += d;
    }
    out.push([lat / 1e5, lon / 1e5]);
  }
  return out;
}

/** NTC fare for a number of stages travelled, for one service type */
export function fareFor(meta: Meta | null | undefined, stages: number, service: Service = "normal"): number | null {
  const f = meta?.fares.find((x) => x[0] === stages);
  return f?.[SERVICE_COL[service]] ?? null;
}

export function hav(a: [number, number], b: [number, number]): number {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export const CONF_LABEL: Record<Stop["conf"], string> = {
  h: "precise", m: "approximate", l: "estimated", e: "unknown",
};
export const CONF_COLOR: Record<Stop["conf"], string> = { h: "#059669", m: "#d97706", l: "#7c3aed", e: "#94a3b8" };
export const METHOD_LABEL: Record<string, string> = {
  google_bus_stop: "Google bus-stop pin", google_place: "Google Maps place", google_geocode: "Google geocode",
  osm_bus_stop: "OpenStreetMap bus stop", osm_bus_station: "OpenStreetMap bus station", osm_feature: "OpenStreetMap junction/bridge",
  osm_poi: "OpenStreetMap landmark", osm_place: "OpenStreetMap village/town point", manual_review: "manually reviewed",
  route_interpolated: "estimated on the road between found stops", route_extrapolated: "rough estimate beyond the last found stop",
};

// ---------------------------------------------------------------- search helpers
export function norm(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9඀-෿஀-௿]+/g, "");
}

export function searchStops(stops: Stop[], q: string, limit = 12): Stop[] {
  const n = norm(q);
  if (!n) return [];
  const scored: [number, Stop][] = [];
  for (const s of stops) {
    const names = [norm(s.en), norm(s.si), norm(s.ta), s.id.toLowerCase()];
    let best = 0;
    for (const x of names) {
      if (!x) continue;
      if (x === n) best = Math.max(best, 100);
      else if (x.startsWith(n)) best = Math.max(best, 80);
      else if (x.includes(n)) best = Math.max(best, 50);
    }
    if (best) scored.push([best + Math.min(s.nRoutes, 150) / 10, s]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, limit).map((x) => x[1]);
}

// ---------------------------------------------------------------- trip search
export type Leg = { route: string; from: number; to: number; fromStage: number; toStage: number; stages: number; fare: number | null };
export type Trip = { legs: Leg[]; stages: number; fare: number | null; transfer?: number };

/** stops within `m` metres of stop s (the same town often has several stops) */
export function nearbyStops(stops: Stop[], s: Stop, m = 700): number[] {
  const out = [s.i];
  for (const t of stops) {
    if (t.i !== s.i && Math.abs(t.lat - s.lat) < 0.01 && Math.abs(t.lon - s.lon) < 0.01 && hav([s.lat, s.lon], [t.lat, t.lon]) <= m) out.push(t.i);
  }
  return out;
}

/** Direct routes and one-change trips between two stops. Buses run both ways along a route. */
export function findTrips(stops: Stop[], seq: Seq, meta: Meta, from: Stop, to: Stop): { direct: Trip[]; transfer: Trip[] } {
  const O = new Set(nearbyStops(stops, from)), D = new Set(nearbyStops(stops, to));
  const at = new Map<number, string[]>();
  for (const [rid, [ss]] of Object.entries(seq)) for (const s of new Set(ss)) {
    const l = at.get(s); if (l) l.push(rid); else at.set(s, [rid]);
  }
  const best = (rid: string, A: Set<number>, B: Set<number>): Leg | null => {
    const [ss, st] = seq[rid];
    let leg: Leg | null = null;
    for (let i = 0; i < ss.length; i++) {
      if (!A.has(ss[i])) continue;
      for (let j = 0; j < ss.length; j++) {
        if (j === i || !B.has(ss[j])) continue;
        const stages = Math.abs(st[j] - st[i]);
        if (stages === 0) continue;
        if (!leg || stages < leg.stages) leg = { route: rid, from: ss[i], to: ss[j], fromStage: st[i], toStage: st[j], stages, fare: fareFor(meta, stages) };
      }
    }
    return leg;
  };
  const viaO = new Set<string>(); O.forEach((s) => at.get(s)?.forEach((r) => viaO.add(r)));
  const viaD = new Set<string>(); D.forEach((s) => at.get(s)?.forEach((r) => viaD.add(r)));
  const direct: Trip[] = [];
  for (const r of viaO) if (viaD.has(r)) {
    const l = best(r, O, D);
    if (l) direct.push({ legs: [l], stages: l.stages, fare: l.fare });
  }
  direct.sort((a, b) => a.stages - b.stages);
  const transfer: Trip[] = [];
  if (direct.length < 5) {
    const seen = new Map<string, Trip>();
    for (const a of viaO) {
      if (viaD.has(a)) continue;           // already a direct bus
      const [sa] = seq[a];
      for (const x of new Set(sa)) {
        if (O.has(x) || D.has(x)) continue;
        for (const b of at.get(x) || []) {
          if (b === a || !viaD.has(b) || viaO.has(b)) continue; // second bus also starts here: that is a direct trip
          const key = a + "|" + b;
          const l1 = best(a, O, new Set([x])); if (!l1) continue;
          const l2 = best(b, new Set([x]), D); if (!l2) continue;
          const stages = l1.stages + l2.stages;
          const prev = seen.get(key);
          if (!prev || stages < prev.stages) seen.set(key, { legs: [l1, l2], stages, fare: l1.fare != null && l2.fare != null ? l1.fare + l2.fare : null, transfer: x });
        }
      }
    }
    // one trip per change stop and route pair; prefer shortest, then busy change points
    const list = [...seen.values()].sort((p, q) => p.stages - q.stages);
    const byStop = new Set<string>();
    for (const t of list) {
      const k = `${t.transfer}|${t.legs[0].route.split("-")[0]}|${t.legs[1].route.split("-")[0]}`;
      if (byStop.has(k)) continue;
      byStop.add(k); transfer.push(t);
      if (transfer.length >= 12) break;
    }
  }
  return { direct: direct.slice(0, 30), transfer };
}

