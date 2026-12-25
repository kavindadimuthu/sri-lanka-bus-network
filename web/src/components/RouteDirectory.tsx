"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { norm, routesP, safeId, type Route } from "@/lib/data";
import { Pager } from "@/components/ui";

const PER = 50;
const TYPE_LABEL: Record<string, string> = { base: "main route", variant: "variant", combined: "combined / through route" };

function routeKey(id: string) {
  return id.split(/[^0-9]+/).filter(Boolean).map((n) => n.padStart(4, "0")).join(".") + id;
}

export default function RouteDirectory() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [prov, setProv] = useState("");
  useEffect(() => { routesP().then(setRoutes); }, []);
  const provinces = useMemo(() => [...new Set(routes.flatMap((r) => r.prov))].sort(), [routes]);
  const list = useMemo(() => {
    const n = norm(q);
    return routes
      .filter((r) => !type || r.type === type)
      .filter((r) => !prov || r.prov.includes(prov))
      .filter((r) => !n || norm(r.id).startsWith(n) || [r.o, r.d, r.via, r.o_si, r.d_si, ...r.dist].some((x) => x && norm(x).includes(n)))
      .sort((a, b) => routeKey(a.id).localeCompare(routeKey(b.id)));
  }, [routes, q, type, prov]);
  const fkey = `${q}|${type}|${prov}`;
  const [pg, setPg] = useState({ key: "", page: 0 });
  const page = pg.key === fkey ? pg.page : 0;
  const setPage = (p: number) => setPg({ key: fkey, page: p });
  const pages = Math.ceil(list.length / PER);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">All routes</h1>
        <p className="text-sm text-slate-600">Every route in the NTC normal fare tables. Route numbers like <code>001-002</code> are variants of route 001; numbers joined with <code>/</code> are through routes combining several.</p>
      </div>
      <div className="card p-3 grid gap-2 sm:grid-cols-[1fr_200px_220px]">
        <input className="input" placeholder="Route number, town or district…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All route types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" value={prov} onChange={(e) => setProv(e.target.value)}>
          <option value="">All provinces</option>
          {provinces.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{list.length} route{list.length === 1 ? "" : "s"}</span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr><th className="px-3 py-2">No.</th><th className="px-3 py-2">Route</th><th className="px-3 py-2 hidden md:table-cell">Via</th><th className="px-3 py-2 text-right">km</th><th className="px-3 py-2 text-right hidden sm:table-cell">Stops</th><th className="px-3 py-2 text-right">Full fare</th></tr>
          </thead>
          <tbody>
            {list.slice(page * PER, page * PER + PER).map((r) => (
              <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono font-semibold"><Link className="text-brand-700 hover:underline" href={`/routes/${safeId(r.id)}`}>{r.id}</Link></td>
                <td className="px-3 py-2">
                  <Link href={`/routes/${safeId(r.id)}`} className="hover:underline">{r.o} – {r.d}</Link>
                  <div className="si text-xs text-slate-500">{r.o_si} – {r.d_si}</div>
                </td>
                <td className="px-3 py-2 hidden md:table-cell text-slate-600">{r.via}</td>
                <td className="px-3 py-2 text-right">{r.km ?? "–"}</td>
                <td className="px-3 py-2 text-right hidden sm:table-cell">{r.n}</td>
                <td className="px-3 py-2 text-right">{r.fare != null ? `Rs. ${r.fare.toLocaleString()}` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={pages} setPage={setPage} />
    </div>
  );
}
