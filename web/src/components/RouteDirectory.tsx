"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { norm, routesP, safeId, type Route } from "@/lib/data";
import { useRouter } from "next/navigation";
import { Container, PageBanner, Pager, RouteChip, RowArrow, SearchInput, Select } from "@/components/ui";
import { Route as RouteIcon } from "@/components/icons";

const PER = 50;
const TYPE_LABEL: Record<string, string> = { base: "Main routes", variant: "Variants", combined: "Through routes" };

function routeKey(id: string) {
  return id.split(/[^0-9]+/).filter(Boolean).map((n) => n.padStart(4, "0")).join(".") + id;
}

export default function RouteDirectory() {
  const router = useRouter();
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
    <Container className="py-6 space-y-4">
      <PageBanner title="Bus routes" subtitle="Browse inter-provincial routes, stops and full fares." stat={{ value: routes.length ? routes.length.toLocaleString() : "…", label: "Routes in the network", icon: <RouteIcon size={18} /> }} />
      <div className="card p-2.5 grid gap-2 sm:grid-cols-[1fr_250px_250px]">
        <SearchInput value={q} onChange={setQ} placeholder="Search by route number, town or district" />
        <Select label="Route type" value={type} onChange={setType}>
          <option value="">All route types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="Province" value={prov} onChange={setProv}>
          <option value="">All provinces</option>
          {provinces.map((p) => <option key={p}>{p}</option>)}
        </Select>
      </div>
      <div className="flex items-center justify-between px-1 text-[13px] font-semibold text-muted">
        <span>{list.length.toLocaleString()} route{list.length === 1 ? "" : "s"} · <span className="font-normal">numbers like 001-002 are variants of 001; numbers joined with / are through routes</span></span>
        <Pager page={page} pages={pages} setPage={setPage} />
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-[15px] hidden md:table">
          <thead className="bg-[#eef4fd] border-b border-line"><tr><th className="th">Route no.</th><th className="th">Route</th><th className="th">Via</th><th className="th text-right">Distance</th><th className="th text-right">Stops</th><th className="th text-right">Full fare</th><th className="w-10" /></tr></thead>
          <tbody>
            {list.slice(page * PER, page * PER + PER).map((r) => (
              <tr key={r.id} className="group border-t border-line first:border-0 hover:bg-[#f7faff] cursor-pointer" onClick={() => router.push(`/routes/${safeId(r.id)}`)}>
                <td className="px-4 py-2.5"><RouteChip id={r.id} /></td>
                <td className="px-4 py-2.5"><Link href={`/routes/${safeId(r.id)}`} className="font-semibold text-blue group-hover:underline">{r.o} – {r.d}</Link><div className="si text-[13px] text-muted">{r.o_si} – {r.d_si}</div></td>
                <td className="px-4 py-2.5 text-muted">{r.via || "–"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.km != null ? `${r.km} km` : "–"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.n}</td>
                <td className="px-4 py-2.5 text-right font-bold tabular-nums">{r.fare != null ? `Rs. ${r.fare.toLocaleString()}` : "–"}</td>
                <td className="pr-4"><RowArrow /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="md:hidden divide-y divide-line">
          {list.slice(page * PER, page * PER + PER).map((r) => (
            <li key={r.id}>
              <Link href={`/routes/${safeId(r.id)}`} className="flex items-start gap-3 px-4 py-3">
                <RouteChip id={r.id} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-blue">{r.o} – {r.d}</span>
                  <span className="si block text-[13px] text-muted">{r.o_si} – {r.d_si}</span>
                  <span className="mt-0.5 block text-[12.5px] text-soft">{r.km != null ? `${r.km} km · ` : ""}{r.n} stops{r.via ? ` · via ${r.via}` : ""}</span>
                </span>
                <span className="font-bold tabular-nums">{r.fare != null ? `Rs. ${r.fare.toLocaleString()}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex justify-end"><Pager page={page} pages={pages} setPage={setPage} /></div>
    </Container>
  );
}
