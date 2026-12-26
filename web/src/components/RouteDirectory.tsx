"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fareFor, metaP, norm, routesP, safeId, serviceLabel, type Meta, type Route } from "@/lib/data";
import { useRouter } from "next/navigation";
import { Container, PageBanner, Pager, RouteChip, RowArrow, SearchInput, Select } from "@/components/ui";
import { Clock, Route as RouteIcon } from "@/components/icons";
import { useSettings } from "@/lib/settings";
import { routeNames } from "@/lib/names";

const TYPE_LABEL: Record<string, string> = { base: "Main routes", variant: "Variants", combined: "Through routes" };

function routeKey(id: string) {
  return id.split(/[^0-9]+/).filter(Boolean).map((n) => n.padStart(4, "0")).join(".") + id;
}

export default function RouteDirectory() {
  const router = useRouter();
  const st = useSettings();
  const PER = st.perPage;
  const cols = st.routeCols, fl = st.routeFilters;
  const [routes, setRoutes] = useState<Route[]>([]);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [prov, setProv] = useState("");
  const [has, setHas] = useState<"" | "tt" | "lux">("");
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => { routesP().then(setRoutes); metaP().then(setMeta).catch(() => {}); }, []);
  const svc = st.fareService;
  const fullFare = (r: Route) => fareFor(meta, r.stages, svc) ?? (svc === "normal" ? r.fare : null);
  const fareHead = svc === "normal" ? "Full fare" : `Full fare (${serviceLabel(svc).toLowerCase()})`;
  const provinces = useMemo(() => [...new Set(routes.flatMap((r) => r.prov))].sort(), [routes]);
  const list = useMemo(() => {
    const n = norm(q);
    return routes
      .filter((r) => !type || r.type === type)
      .filter((r) => !prov || r.prov.includes(prov))
      .filter((r) => !has || (has === "tt" ? r.tt : r.sv?.length))
      .filter((r) => !n || norm(r.id).startsWith(n) || [r.o, r.d, r.via, r.o_si, r.d_si, ...r.dist].some((x) => x && norm(x).includes(n)))
      .sort(st.routeSort === "fare" ? (a, b) => (a.fare ?? 1e9) - (b.fare ?? 1e9)
        : st.routeSort === "distance" ? (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)
        : st.routeSort === "stops" ? (a, b) => a.n - b.n
        : (a, b) => routeKey(a.id).localeCompare(routeKey(b.id)));
  }, [routes, q, type, prov, has, st.routeSort]);
  const fkey = `${q}|${type}|${prov}|${has}|${st.routeSort}|${PER}`;
  const [pg, setPg] = useState({ key: "", page: 0 });
  const page = pg.key === fkey ? pg.page : 0;
  const setPage = (p: number) => setPg({ key: fkey, page: p });
  const pages = Math.ceil(list.length / PER);
  return (
    <Container className="py-6 space-y-4">
      <PageBanner title="Bus routes" subtitle="Browse inter-provincial routes, stops and full fares." stat={{ value: routes.length ? routes.length.toLocaleString() : "…", label: "Routes in the network", icon: <RouteIcon size={18} /> }} />
      <div className={`card p-2.5 grid gap-2 ${fl.type && fl.province ? "sm:grid-cols-[1fr_250px_250px]" : fl.type || fl.province ? "sm:grid-cols-[1fr_250px]" : ""}`}>
        <SearchInput value={q} onChange={setQ} placeholder="Search by route number, town or district" />
        {fl.type && <Select label="Route type" value={type} onChange={setType}>
          <option value="">All route types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>}
        {fl.province && <Select label="Province" value={prov} onChange={setProv}>
          <option value="">All provinces</option>
          {provinces.map((p) => <option key={p}>{p}</option>)}
        </Select>}
      </div>
      <div className="flex items-center justify-between px-1 text-[0.8125rem] font-semibold text-muted">
        <span>{list.length.toLocaleString()} route{list.length === 1 ? "" : "s"} · <span className="font-normal">numbers like 001-002 are variants of 001; numbers joined with / are through routes</span></span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div role="radiogroup" aria-label="Show" className="flex flex-wrap gap-1.5 px-1">
        {([["", "All routes"], ["tt", `With timetable (${routes.filter((r) => r.tt).length})`], ["lux", `Luxury or semi-luxury buses (${routes.filter((r) => r.sv?.length).length})`]] as const).map(([v, l]) => (
          <button key={v} role="radio" aria-checked={has === v} onClick={() => setHas(v)}
            className={`rounded-full border px-3 py-1 text-[0.8125rem] font-semibold ${has === v ? "border-blue bg-blue text-white" : "border-line bg-white text-muted hover:text-ink"}`}>{l}</button>
        ))}
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-[0.9375rem] hidden md:table">
          <thead className="bg-[#eef4fd] border-b border-line"><tr><th className="th">Route no.</th><th className="th">Route</th>{cols.via && <th className="th">Via</th>}{cols.distance && <th className="th text-right">Distance</th>}{cols.stops && <th className="th text-right">Stops</th>}{cols.fare && <th className="th text-right">{fareHead}</th>}<th className="w-10" /></tr></thead>
          <tbody>
            {list.slice(page * PER, page * PER + PER).map((r) => { const nm = routeNames(r, st); return (
              <tr key={r.id} className="group border-t border-line first:border-0 hover:bg-[#f7faff] cursor-pointer" onClick={() => router.push(`/routes/${safeId(r.id)}`)}>
                <td className="px-4 py-2.5"><RouteChip id={r.id} /></td>
                <td className="px-4 py-2.5"><Link href={`/routes/${safeId(r.id)}`} className={`font-semibold text-blue group-hover:underline ${nm.primary.cls}`}>{nm.primary.text}</Link>{r.tt ? <span title="Has an NTC timetable" className="ml-2 inline-flex items-center gap-1 rounded bg-blue-tint px-1.5 py-0.5 align-middle text-[0.6875rem] font-bold text-blue"><Clock size={11} />Timetable</span> : null}{r.sv?.length ? <span title={`${r.sv.map(serviceLabel).join(" and ")} buses in the NTC timetable`} className="ml-1.5 inline-flex rounded bg-[#fff1d6] px-1.5 py-0.5 align-middle text-[0.6875rem] font-bold text-[#8a5a00]">{r.sv.includes("luxury") ? "Luxury" : "Semi-luxury"}</span> : null}{nm.other && <div className={`text-[0.8125rem] text-muted ${nm.other.cls}`}>{nm.other.text}</div>}</td>
                {cols.via && <td className="px-4 py-2.5 text-muted">{r.via || "–"}</td>}
                {cols.distance && <td className="px-4 py-2.5 text-right tabular-nums">{r.km != null ? `${r.km} km` : "–"}</td>}
                {cols.stops && <td className="px-4 py-2.5 text-right tabular-nums">{r.n}</td>}
                {cols.fare && <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fullFare(r) != null ? `Rs. ${fullFare(r)!.toLocaleString()}` : "–"}</td>}
                <td className="pr-4"><RowArrow /></td>
              </tr>
            ); })}
          </tbody>
        </table>
        <ul className="md:hidden divide-y divide-line">
          {list.slice(page * PER, page * PER + PER).map((r) => { const nm = routeNames(r, st); return (
            <li key={r.id}>
              <Link href={`/routes/${safeId(r.id)}`} className="dens flex items-start gap-3 px-4 py-3">
                <RouteChip id={r.id} />
                <span className="flex-1 min-w-0">
                  <span className={`block font-semibold text-blue ${nm.primary.cls}`}>{nm.primary.text}{r.tt ? <span title="Has an NTC timetable" className="ml-2 inline-flex items-center gap-1 rounded bg-blue-tint px-1.5 py-0.5 align-middle text-[0.6875rem] font-bold text-blue"><Clock size={11} />Timetable</span> : null}{r.sv?.length ? <span title={`${r.sv.map(serviceLabel).join(" and ")} buses in the NTC timetable`} className="ml-1.5 inline-flex rounded bg-[#fff1d6] px-1.5 py-0.5 align-middle text-[0.6875rem] font-bold text-[#8a5a00]">{r.sv.includes("luxury") ? "Luxury" : "Semi-luxury"}</span> : null}</span>
                  {nm.other && <span className={`block text-[0.8125rem] text-muted ${nm.other.cls}`}>{nm.other.text}</span>}
                  <span className="mt-0.5 block text-[0.7812rem] text-soft">{[cols.distance && r.km != null ? `${r.km} km` : "", cols.stops ? `${r.n} stops` : "", cols.via && r.via ? `via ${r.via}` : ""].filter(Boolean).join(" · ")}</span>
                </span>
                {cols.fare && <span className="font-bold tabular-nums">{fullFare(r) != null ? `Rs. ${fullFare(r)!.toLocaleString()}` : ""}</span>}
              </Link>
            </li>
          ); })}
        </ul>
      </div>
      <div className="flex justify-end"><Pager page={page} pages={pages} setPage={setPage} /></div>
    </Container>
  );
}
