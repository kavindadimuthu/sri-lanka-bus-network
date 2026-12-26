"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { norm, stopsP, type Stop } from "@/lib/data";
import { useRouter } from "next/navigation";
import { ConfBadge, Container, PageBanner, Pager, SearchInput, Select } from "@/components/ui";
import { MapPin } from "@/components/icons";
import { track } from "@/lib/track";
import { useSettings } from "@/lib/settings";
import { stopNames } from "@/lib/names";

export default function StopDirectory() {
  const router = useRouter();
  const [stops, setStops] = useState<Stop[]>([]);
  const [q, setQ] = useState("");
  const [district, setDistrict] = useState("");
  const [type, setType] = useState("");
  const cfg = useSettings();
  const PER = cfg.perPage;
  const cols = cfg.stopCols, fl = cfg.stopFilters;
  const [sortPick, setSort] = useState<"routes" | "name" | null>(null);
  const sort = sortPick ?? cfg.stopSort;
  useEffect(() => { stopsP().then(setStops); }, []);
  const districts = useMemo(() => [...new Set(stops.map((s) => s.district).filter(Boolean))].sort(), [stops]);
  const types = useMemo(() => [...new Set(stops.map((s) => s.type).filter(Boolean))].sort(), [stops]);
  const list = useMemo(() => {
    const n = norm(q);
    const l = stops.filter((s) => (!district || s.district === district) && (!type || s.type === type)
      && (!n || [s.en, s.si, s.ta, s.id].some((x) => x && norm(x).includes(n))));
    return l.sort(sort === "name" ? (a, b) => a.en.localeCompare(b.en) : (a, b) => b.nRoutes - a.nRoutes || a.en.localeCompare(b.en));
  }, [stops, q, district, type, sort]);
  const fkey = `${q}|${district}|${type}|${sort}|${PER}`;
  const [pg, setPg] = useState({ key: "", page: 0 });
  const page = pg.key === fkey ? pg.page : 0;
  const setPage = (p: number) => setPg({ key: fkey, page: p });
  const pages = Math.ceil(list.length / PER);
  useEffect(() => {
    const t = q.trim();
    if (!stops.length || t.length < 3 || list.length) return;
    const h = setTimeout(() => track("stop_query_nomatch", { q: t.toLowerCase(), field: "Stops page" }), 1500);
    return () => clearTimeout(h);
  }, [q, list.length, stops.length]);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, " ");
  const nm = (st: Stop) => stopNames(st, cfg);
  return (
    <Container className="py-6 space-y-4">
      <PageBanner title="Bus stops" subtitle="Find a stop by name or ID and see which buses serve it." stat={{ value: stops.length ? stops.length.toLocaleString() : "…", label: "Stops in the network", icon: <MapPin size={18} /> }} />
      <div className="card p-2.5 grid gap-2 sm:grid-cols-2 lg:flex lg:[&>*]:min-w-[11rem] lg:[&>*:first-child]:flex-1">
        <div className="sm:col-span-2 lg:col-span-1"><SearchInput value={q} onChange={setQ} placeholder="Stop name (English, සිංහල, தமிழ்) or ID" /></div>
        {fl.district && <Select label="District" value={district} onChange={setDistrict}>
          <option value="">All districts</option>{districts.map((d) => <option key={d}>{d}</option>)}
        </Select>}
        {fl.type && <Select label="Stop type" value={type} onChange={setType}>
          <option value="">All stop types</option>{types.map((t) => <option key={t} value={t}>{cap(t)}</option>)}
        </Select>}
        {fl.sort && <Select label="Sort" value={sort} onChange={(v) => setSort(v as "routes" | "name")}>
          <option value="routes">Busiest first</option><option value="name">A – Z</option>
        </Select>}
      </div>
      <div className="flex items-center justify-between px-1 text-[0.8125rem] font-semibold text-muted">
        <span>{list.length.toLocaleString()} stops</span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-[0.9375rem] hidden md:table">
          <thead className="bg-[#eef4fd] border-b border-line"><tr><th className="th">Stop name</th>{cols.district && <th className="th">District</th>}{cols.id && <th className="th">Stop ID</th>}{cols.routes && <th className="th text-right">Routes</th>}{cols.accuracy && <th className="th">Location accuracy</th>}</tr></thead>
          <tbody>
            {list.slice(page * PER, page * PER + PER).map((st) => (
              <tr key={st.id} className="group border-t border-line first:border-0 hover:bg-[#f7faff] cursor-pointer" onClick={() => router.push(`/stops/${st.id}`)}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-tint text-blue"><MapPin size={16} /></span>
                    <span className="min-w-0"><Link href={`/stops/${st.id}`} className={`font-semibold text-blue group-hover:underline ${nm(st).primary.cls}`}>{nm(st).primary.text}</Link>
                      {nm(st).others.length > 0 && <span className="block truncate text-[0.8125rem] text-muted">{nm(st).others.map((o, i) => <span key={i} className={o.cls}>{i ? " · " : ""}{o.text}</span>)}</span>}</span>
                  </div>
                </td>
                {cols.district && <td className="px-4 py-2.5 text-muted">{st.district || "–"}</td>}
                {cols.id && <td className="px-4 py-2.5 font-mono text-[0.8125rem] text-muted">{st.id}</td>}
                {cols.routes && <td className="px-4 py-2.5 text-right font-bold tabular-nums">{st.nRoutes}</td>}
                {cols.accuracy && <td className="px-4 py-2.5"><ConfBadge c={st.conf} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="md:hidden divide-y divide-line">
          {list.slice(page * PER, page * PER + PER).map((st) => (
            <li key={st.id}>
              <Link href={`/stops/${st.id}`} className="dens flex items-start gap-3 px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-tint text-blue"><MapPin size={16} /></span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-start justify-between gap-2"><span className={`font-semibold text-blue ${nm(st).primary.cls}`}>{nm(st).primary.text}</span>{cols.accuracy && <ConfBadge c={st.conf} />}</span>
                  {nm(st).others.length > 0 && <span className="block truncate text-[0.8125rem] text-muted">{nm(st).others.map((o, i) => <span key={i} className={o.cls}>{i ? " · " : ""}{o.text}</span>)}</span>}
                  <span className="mt-0.5 flex justify-between gap-2 text-[0.7812rem] text-soft">{cols.district && <span>{st.district}</span>}{cols.id && <span className="font-mono">{st.id}</span>}{cols.routes && <span className="font-semibold text-ink">{st.nRoutes} routes</span>}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex justify-end"><Pager page={page} pages={pages} setPage={setPage} /></div>
    </Container>
  );
}
