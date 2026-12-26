"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfBadge, Container, Select } from "@/components/ui";
import { Crosshair, Flag } from "@/components/icons";
import { hav, routesP, seqP, stopsP, unsafeId, type Route, type Seq, type Stop } from "@/lib/data";
import { targetStop } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";

type AdminMission = { id: number; title: string; description: string | null; kind: "stops" | "route" | "district"; targets: string[]; active: boolean; created_at: string };
type Api = { missions: AdminMission[]; searched: { stop: string; n: number }[]; checked: { target_type: string; target_id: string }[] };
type M = { key: string; title: string; description: string; stops: Stop[]; admin?: AdminMission };

const SHOW = 8;

function MissionCard({ m, checked, admin, onChanged }: { m: M; checked: Set<string>; admin: boolean; onChanged: () => void }) {
  const done = m.stops.filter((s) => checked.has(s.id)).length;
  const todo = m.stops.filter((s) => !checked.has(s.id));
  const pct = m.stops.length ? (100 * done) / m.stops.length : 0;
  return (
    <section className={`card p-5 ${m.admin && !m.admin.active ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[1.125rem] font-bold tracking-[-0.03em]"><Flag size={17} className="text-blue" />{m.title}</h2>
          <p className="text-[0.8125rem] text-muted">{m.description}</p>
        </div>
        <span className="rounded-lg bg-blue-tint px-2 py-1 text-[0.8125rem] font-bold text-blue">{done} / {m.stops.length}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper"><div className="h-2 rounded-full bg-blue transition-all" style={{ width: `${pct}%` }} /></div>
      {m.stops.length === 0 ? <p className="mt-3 text-[0.875rem] text-muted">No stops match this mission.</p> : todo.length === 0 ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[0.875rem] font-semibold text-emerald-800">Mission complete. Thank you!</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {todo.slice(0, SHOW).map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <Link href={`/stops/${s.id}`} className="block truncate font-semibold text-blue hover:underline">{s.en}</Link>
                <span className="block truncate text-[0.75rem] text-soft">{s.district} · {s.nRoutes} route{s.nRoutes === 1 ? "" : "s"} · <span className="font-mono">{s.id}</span></span>
              </span>
              <ConfBadge c={s.conf} />
              <Link href={`/contribute?type=stop&id=${s.id}`} className="btn-primary px-3 py-1.5 text-[0.8125rem]">Check</Link>
            </li>
          ))}
          {todo.length > SHOW && <li className="pt-2 text-[0.8125rem] text-muted">and {todo.length - SHOW} more</li>}
        </ul>
      )}
      {admin && m.admin && (
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          <button className="btn-ghost px-3 py-1.5" onClick={async () => { await postJSON(`/api/missions/${m.admin!.id}`, { active: !m.admin!.active }, "PATCH"); onChanged(); }}>{m.admin.active ? "Close mission" : "Reopen"}</button>
          <button className="btn px-3 py-1.5 bg-red-600 text-white hover:bg-red-700" onClick={async () => { if (confirm("Delete this mission?")) { await fetch(`/api/missions/${m.admin!.id}`, { method: "DELETE" }); onChanged(); } }}>Delete</button>
        </div>
      )}
    </section>
  );
}

function NewMission({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ title: "", description: "", kind: "route", targets: "" });
  const [err, setErr] = useState("");
  return (
    <form className="card space-y-3 p-5" onSubmit={async (e) => {
      e.preventDefault(); setErr("");
      try { await postJSON("/api/missions", f); onDone(); } catch (x) { setErr((x as Error).message); }
    }}>
      <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">New mission</h2>
      <div><label className="label">Title</label><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Help verify route 032-008 (Colombo – Kirinda)" /></div>
      <div><label className="label">Description</label><textarea className="input min-h-20" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Why it matters, what to look for" /></div>
      <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
        <div><label className="label">Covers</label>
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="route">Routes (all their stops)</option><option value="district">Districts (approximate and estimated stops)</option><option value="stops">A list of stops</option></select></div>
        <div><label className="label">{f.kind === "route" ? "Route numbers" : f.kind === "district" ? "District names" : "Stop IDs"} (comma or space separated)</label>
          <input className="input" required value={f.targets} onChange={(e) => setF({ ...f, targets: e.target.value })} placeholder={f.kind === "route" ? "032-008, 098" : f.kind === "district" ? "Kandy, Galle" : "LK01870 LK05120"} /></div>
      </div>
      {err && <p className="rounded-xl bg-red-50 p-2.5 text-[0.875rem] text-red-700">{err}</p>}
      <div className="flex gap-2"><button className="btn-primary">Create mission</button><button type="button" className="btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export default function Missions() {
  const { user } = useMe();
  const admin = user?.role === "admin";
  const [api, setApi] = useState<Api | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [district, setDistrict] = useState("");
  const [here, setHere] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => { fetch(`/api/missions${admin ? "?all=1" : ""}`).then((r) => r.json()).then(setApi); }, [admin]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { Promise.all([stopsP(), routesP(), seqP()]).then(([s, r, q]) => { setStops(s); setRoutes(r); setSeq(q); }); }, []);
  const districts = useMemo(() => [...new Set(stops.map((s) => s.district).filter(Boolean))].sort(), [stops]);
  const checked = useMemo(() => {
    const set = new Set<string>();
    for (const c of api?.checked || []) { const s = targetStop(c.target_type, c.target_id, stops, seq); if (s) set.add(s.id); }
    return set;
  }, [api, stops, seq]);
  const byId = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, s])), [stops]);

  const missions: M[] = useMemo(() => {
    if (!stops.length || !api) return [];
    const weak = (s: Stop) => s.conf !== "h";
    const out: M[] = [];
    for (const a of api.missions) {
      let list: Stop[] = [];
      if (a.kind === "stops") list = a.targets.map((t) => byId[t.toUpperCase()]).filter(Boolean);
      else if (a.kind === "route" && seq) {
        const ids = new Set<number>();
        a.targets.forEach((t) => (seq[unsafeId(t)]?.[0] || []).forEach((i) => ids.add(i)));
        list = [...ids].map((i) => stops[i]);
      } else if (a.kind === "district") {
        const ds = new Set(a.targets.map((t) => t.toLowerCase().replace(/ district$/, "")));
        list = stops.filter((s) => ds.has(s.district.toLowerCase()) && weak(s)).sort((x, y) => y.nRoutes - x.nRoutes);
      }
      out.push({ key: `a${a.id}`, title: a.title, description: a.description || "", stops: list, admin: a });
    }
    out.push({
      key: "busy", title: "Busy stops that are only estimated",
      description: "Stops used by many routes whose position is a guess. Confirming or correcting these helps the most travellers.",
      stops: stops.filter((s) => s.conf === "l").sort((a, b) => b.nRoutes - a.nRoutes).slice(0, 40),
    });
    if (api.searched.length) out.push({
      key: "searched", title: "Stops people searched for this month",
      description: "Origins and destinations from recent trip searches that aren't precisely placed yet.",
      stops: api.searched.map((x) => byId[x.stop]).filter((s): s is Stop => !!s && weak(s)).slice(0, 30),
    });
    if (here) out.push({
      key: "near", title: "Stops near you",
      description: "Approximate or estimated stops within 15 km of where you are. You may know these best.",
      stops: stops.filter(weak).map((s) => ({ s, d: hav(here, [s.lat, s.lon]) })).filter((x) => x.d < 15000).sort((a, b) => a.d - b.d).slice(0, 25).map((x) => x.s),
    });
    if (district) out.push({
      key: "district", title: `Stops to check in ${district}`,
      description: "Approximate and estimated stops in this district, busiest first.",
      stops: stops.filter((s) => s.district === district && weak(s)).sort((a, b) => b.nRoutes - a.nRoutes).slice(0, 40),
    });
    return out;
  }, [stops, api, seq, byId, here, district]);

  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((p) => { setHere([p.coords.latitude, p.coords.longitude]); setLocating(false); }, () => setLocating(false), { timeout: 10000 });
  };

  return (
    <Container className="py-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[16rem]">
          <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Missions</h1>
          <p className="mt-1.5 text-[0.9375rem] text-muted">Pick a mission, open a stop, and confirm or correct it. Every check earns points and moves the community goal forward.</p>
        </div>
        {admin && !creating && <button className="btn-primary" onClick={() => setCreating(true)}>New mission</button>}
      </div>
      {admin && creating && <NewMission onDone={() => { setCreating(false); load(); }} />}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <button className="btn-ghost" onClick={locate} disabled={locating || !stops.length}><Crosshair size={16} />{locating ? "Locating…" : here ? "Update stops near me" : "Find stops near me"}</button>
        <div className="w-64"><Select label="District" value={district} onChange={setDistrict}><option value="">Choose your district…</option>{districts.map((d) => <option key={d}>{d}</option>)}</Select></div>
        {!user && <span className="text-[0.8125rem] text-muted"><Link href="/register?next=/community/missions" className="font-semibold text-blue">Create an account</Link> to send checks.</span>}
      </div>
      {!api || !stops.length ? <p className="text-muted">Loading…</p> : (
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          {missions.map((m) => <MissionCard key={m.key} m={m} checked={checked} admin={admin} onChanged={load} />)}
        </div>
      )}
      {routes.length > 0 && <p className="text-[0.75rem] text-soft">A stop counts as checked once someone confirms it (and it isn&apos;t rejected) or a correction to it is accepted.</p>}
    </Container>
  );
}
