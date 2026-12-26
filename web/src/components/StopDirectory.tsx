"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { norm, stopsP, type Stop } from "@/lib/data";
import { useRouter } from "next/navigation";
import { ConfBadge, Container, PageBanner, Pager, SearchInput, Select } from "@/components/ui";
import { MapPin } from "@/components/icons";
import { track } from "@/lib/track";

const PER = 60;
export default function StopDirectory() {
  const router = useRouter();
  const [stops, setStops] = useState<Stop[]>([]);
  const [q, setQ] = useState("");
  const [district, setDistrict] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<"routes" | "name">("routes");
  useEffect(() => { stopsP().then(setStops); }, []);
  const districts = useMemo(() => [...new Set(stops.map((s) => s.district).filter(Boolean))].sort(), [stops]);
  const types = useMemo(() => [...new Set(stops.map((s) => s.type).filter(Boolean))].sort(), [stops]);
  const list = useMemo(() => {
    const n = norm(q);
    const l = stops.filter((s) => (!district || s.district === district) && (!type || s.type === type)
      && (!n || [s.en, s.si, s.ta, s.id].some((x) => x && norm(x).includes(n))));
    return l.sort(sort === "name" ? (a, b) => a.en.localeCompare(b.en) : (a, b) => b.nRoutes - a.nRoutes || a.en.localeCompare(b.en));
  }, [stops, q, district, type, sort]);
  const fkey = `${q}|${district}|${type}|${sort}`;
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
  const names = (st: Stop) => [st.si, st.ta].filter(Boolean).join(" · ");
  return (
    <Container className="py-6 space-y-4">
      <PageBanner title="Bus stops" subtitle="Find a stop by name or ID and see which buses serve it." stat={{ value: stops.length ? stops.length.toLocaleString() : "…", label: "Stops in the network", icon: <MapPin size={18} /> }} />
      <div className="card p-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_220px_200px_190px]">
        <div className="sm:col-span-2 lg:col-span-1"><SearchInput value={q} onChange={setQ} placeholder="Stop name (English, සිංහල, தமிழ்) or ID" /></div>
        <Select label="District" value={district} onChange={setDistrict}>
          <option value="">All districts</option>{districts.map((d) => <option key={d}>{d}</option>)}
        </Select>
        <Select label="Stop type" value={type} onChange={setType}>
          <option value="">All stop types</option>{types.map((t) => <option key={t} value={t}>{cap(t)}</option>)}
        </Select>
        <div className="sm:col-span-2 lg:col-span-1">
          <Select label="Sort" value={sort} onChange={(v) => setSort(v as "routes" | "name")}>
            <option value="routes">Busiest first</option><option value="name">A – Z</option>
          </Select>
        </div>
      </div>
      <div className="flex items-center justify-between px-1 text-[13px] font-semibold text-muted">
        <span>{list.length.toLocaleString()} stops</span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-[15px] hidden md:table">
          <thead className="bg-[#eef4fd] border-b border-line"><tr><th className="th">Stop name</th><th className="th">District</th><th className="th">Stop ID</th><th className="th text-right">Routes</th><th className="th">Location accuracy</th></tr></thead>
          <tbody>
            {list.slice(page * PER, page * PER + PER).map((st) => (
              <tr key={st.id} className="group border-t border-line first:border-0 hover:bg-[#f7faff] cursor-pointer" onClick={() => router.push(`/stops/${st.id}`)}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-tint text-blue"><MapPin size={16} /></span>
                    <span className="min-w-0"><Link href={`/stops/${st.id}`} className="font-semibold text-blue group-hover:underline">{st.en}</Link><span className="block truncate text-[13px] text-muted">{names(st)}</span></span>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-muted">{st.district || "–"}</td>
                <td className="px-4 py-2.5 font-mono text-[13px] text-muted">{st.id}</td>
                <td className="px-4 py-2.5 text-right font-bold tabular-nums">{st.nRoutes}</td>
                <td className="px-4 py-2.5"><ConfBadge c={st.conf} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="md:hidden divide-y divide-line">
          {list.slice(page * PER, page * PER + PER).map((st) => (
            <li key={st.id}>
              <Link href={`/stops/${st.id}`} className="flex items-start gap-3 px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-tint text-blue"><MapPin size={16} /></span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-start justify-between gap-2"><span className="font-semibold text-blue">{st.en}</span><ConfBadge c={st.conf} /></span>
                  <span className="block truncate text-[13px] text-muted">{names(st)}</span>
                  <span className="mt-0.5 flex justify-between text-[12.5px] text-soft"><span>{st.district}</span><span className="font-mono">{st.id}</span><span className="font-semibold text-ink">{st.nRoutes} routes</span></span>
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
