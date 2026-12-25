"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { norm, stopsP, type Stop } from "@/lib/data";
import { ConfBadge, Pager } from "@/components/ui";
import { track } from "@/lib/track";

const PER = 60;
export default function StopDirectory() {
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
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">All stops</h1>
        <p className="text-sm text-slate-600">Every stop on the NTC routes, one entry per physical place, with a permanent ID (LKnnnnn).</p>
      </div>
      <div className="card p-3 grid gap-2 sm:grid-cols-[1fr_180px_170px_150px]">
        <input className="input" placeholder="Stop name (English, සිංහල, தமிழ்) or ID…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">All districts</option>{districts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All stop types</option>{types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as "routes" | "name")}>
          <option value="routes">Busiest first</option><option value="name">A – Z</option>
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{list.length.toLocaleString()} stops</span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.slice(page * PER, page * PER + PER).map((s) => (
          <Link key={s.id} href={`/stops/${s.id}`} className="card p-3 hover:border-brand-600">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{s.en}</div>
                <div className="si text-sm text-slate-600 truncate">{s.si}</div>
                {s.ta && <div className="ta text-xs text-slate-500 truncate">{s.ta}</div>}
              </div>
              <ConfBadge c={s.conf} />
            </div>
            <div className="mt-1 text-xs text-slate-500">{s.district || "?"} · {s.type} · {s.nRoutes} route{s.nRoutes === 1 ? "" : "s"} · {s.id}</div>
          </Link>
        ))}
      </div>
      <Pager page={page} pages={pages} setPage={setPage} />
    </div>
  );
}
