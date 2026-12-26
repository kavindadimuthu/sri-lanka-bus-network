"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { routesP, safeId, stopsP, type Route, type Stop } from "@/lib/data";
import { useMe } from "@/lib/me";
import { Container, Select } from "@/components/ui";
import { BarChart3, ClipboardCheck, ExternalLink, LayoutDashboard, Search, User as UserIcon, Users } from "@/components/icons";
import InsightsPeople from "@/components/InsightsPeople";

type Row = Record<string, string | number | null>;
type Tab = "overview" | "searches" | "visits" | "contributions" | "people";
type Visits = {
  days: number; visits: number; visitors: number; pagesPerVisit: number; bounceRate: number; medianSeconds: number;
  hours: Row[]; sources: Row[]; refs: Row[]; campaigns: Row[]; cities: Row[]; browsers: Row[]; oses: Row[]; devices: Row[];
  landing: Row[]; pages: Row[]; journeys: Row[]; funnel: Row[];
  recent: { at: string; source: string | null; ref: string | null; place: string; device: string; journey: string; seconds: number; pages: number }[];
};
const fmtDur = (sec: number) => { const s = Math.round(sec); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
type Data = {
  days: number; daily: { day: string; kind: string; n: number }[]; totals: { kind: string; n: number }[];
  trips: Row[]; noRoute: Row[]; noMatch: Row[]; routes: Row[]; stops: Row[]; countries: Row[]; devices: Row[];
  funnel: { opened: number; sent: number; decided: number; new_users: number }; medianDecisionHours: number | null;
};

const KIND_LABEL: Record<string, string> = {
  trip_search: "Route searches", route_view: "Route pages", stop_view: "Stop pages", stop_query_nomatch: "Unmatched stop names", contribute_open: "Contribution forms opened",
};

function Bars({ rows, label, value = "n", empty = "Nothing yet." }: { rows: Row[]; label: (r: Row) => React.ReactNode; value?: string; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => Number(r[value]) || 0));
  if (!rows.length) return <p className="text-sm text-soft">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={i} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate">{label(r)}</span><span className="tabular-nums text-muted">{Number(r[value]).toLocaleString()}</span></div>
          <div className="mt-0.5 h-1.5 rounded bg-blue-tint"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${(100 * Number(r[value])) / max}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="text-[0.9375rem] font-bold">{title}</h2>
      {hint && <p className="text-xs text-soft mb-3">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  );
}

export default function Insights() {
  const { user, loading } = useMe();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const h = location.hash.slice(1) as Tab;
    if (["overview", "searches", "visits", "contributions", "people"].includes(h)) setTab(h); // eslint-disable-line react-hooks/set-state-in-effect -- read the section from the address once
  }, []);
  const pickTab = (t: Tab) => { setTab(t); history.replaceState(null, "", `#${t}`); };
  const [data, setData] = useState<Data | null>(null);
  const [vis, setVis] = useState<Visits | null>(null);
  const [err, setErr] = useState("");
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  useEffect(() => { stopsP().then(setStops); routesP().then(setRoutes); }, []);
  useEffect(() => {
    if (user?.role !== "admin") return;
    fetch(`/api/admin/insights?days=${days}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setData(j)));
    fetch(`/api/admin/visits?days=${Math.min(days, 90)}`).then((r) => r.json()).then((j) => { if (!j.error) setVis(j); });
  }, [user, days]);
  const stopById = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, s])), [stops]);
  const routeById = useMemo(() => Object.fromEntries(routes.map((r) => [r.id, r])), [routes]);
  const sn = (id: unknown) => stopById[String(id)]?.en || String(id);
  const daily = useMemo(() => {
    if (!data) return [];
    const by: Record<string, number> = {};
    data.daily.forEach((d) => { by[d.day] = (by[d.day] || 0) + d.n; });
    return Object.entries(by).map(([day, n]) => ({ day, n }));
  }, [data]);

  if (loading) return <Container className="py-10 text-muted">Loading…</Container>;
  if (!user) return <Container className="py-10">Please <Link className="btn-link" href="/login?next=/insights">log in</Link>.</Container>;
  if (user.role !== "admin") return <Container className="py-10 text-muted">Insights are for admins.</Container>;
  const total = (k: string) => data?.totals.find((t) => t.kind === k)?.n || 0;
  const searches = total("trip_search");
  const failed = data?.noRoute.reduce((a, r) => a + Number(r.n), 0) || 0;
  const maxDay = Math.max(1, ...daily.map((d) => d.n));
  const TABS: [Tab, string, React.ReactNode][] = [
    ["overview", "Overview", <LayoutDashboard key="o" size={16} />], ["searches", "Searches & data gaps", <Search key="s" size={16} />],
    ["visits", "Visits & journeys", <Users key="v" size={16} />], ["contributions", "Contributions", <ClipboardCheck key="c" size={16} />], ["people", "People", <UserIcon key="p" size={16} />],
  ];
  const tripsCard = (rows: Row[], n?: number) => (
    <Card title="Most searched trips" hint="Check these routes and stops first: the most people depend on them.">
      <Bars rows={n ? rows.slice(0, n) : rows} label={(r) => <Link className="hover:underline" href={`/?from=${r.from}&to=${r.to}`}>{sn(r.from)} → {sn(r.to)}{Number(r.with_direct) === 0 ? " · no direct bus" : ""}</Link>} />
    </Card>
  );
  const noRouteCard = (rows: Row[], n?: number) => (
    <Card title="Searches with no bus found" hint="Missing routes, missing stops, or stops placed in the wrong town.">
      <Bars rows={n ? rows.slice(0, n) : rows} label={(r) => <Link className="hover:underline" href={`/?from=${r.from}&to=${r.to}`}>{sn(r.from)} → {sn(r.to)}</Link>} empty="None: every search found a bus." />
    </Card>
  );

  return (
    <Container className="py-6 space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[16rem]">
          <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Insights &amp; analytics</h1>
          <p className="mt-1.5 text-[0.9375rem] text-muted">What people search for, how they use the site, where the data fails them, and how the contributor community grows. Visit data has no names, emails or IP addresses.</p>
        </div>
        <a className="btn-ghost" href="https://vercel.com/kavindadimuthus-projects/pathfinder-lk/analytics" target="_blank" rel="noreferrer"><BarChart3 size={16} />Vercel visitor stats<ExternalLink size={14} /></a>
        <div className="w-44"><Select label="Period" value={String(days)} onChange={(v) => setDays(Number(v))}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</Select></div>
      </div>
      <nav className="flex gap-6 overflow-x-auto border-b border-line">
        {TABS.map(([k, label, icon]) => (
          <button key={k} onClick={() => pickTab(k)} className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-[0.9375rem] font-semibold transition ${tab === k ? "border-blue text-blue" : "border-transparent text-muted hover:text-ink"}`}>{icon}{label}</button>
        ))}
      </nav>
      {err && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      {!data ? <div className="text-muted">Loading…</div> : (
        <>
          {tab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {[["Visits", vis ? vis.visits.toLocaleString() : "…"], ["Visitors (daily, summed)", vis ? vis.visitors.toLocaleString() : "…"], ["Route searches", searches.toLocaleString()],
                  ["No bus found", searches ? `${Math.round((100 * failed) / searches)}%` : "–"], ["Unmatched stop names", total("stop_query_nomatch").toLocaleString()], ["New contributors", data.funnel.new_users.toLocaleString()]]
                  .map(([k, v]) => <div key={k} className="card p-3"><div className="text-[0.7812rem] text-muted">{k}</div><div className="text-[1.375rem] font-extrabold tracking-[-0.03em] tabular-nums">{v}</div></div>)}
              </div>
              <Card title="Activity per day" hint="All recorded events: page views, searches and form opens.">
                {daily.length ? (
                  <div className="flex h-32 items-end gap-0.5">
                    {daily.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 rounded-t bg-blue" style={{ height: `${(100 * d.n) / maxDay}%`, minHeight: 2 }} />)}
                  </div>
                ) : <p className="text-sm text-muted">Nothing yet.</p>}
                {daily.length > 0 && <div className="mt-1 flex justify-between text-xs text-soft"><span>{daily[0].day}</span><span>{daily[daily.length - 1].day}</span></div>}
              </Card>
              <div className="grid gap-4 lg:grid-cols-2">{tripsCard(data.trips, 6)}{noRouteCard(data.noRoute, 6)}</div>
            </div>
          )}
          {tab === "searches" && (
            <div className="grid gap-4 lg:grid-cols-2">
              {tripsCard(data.trips)}
              {noRouteCard(data.noRoute)}
              <Card title="Stop names that matched nothing" hint="Spellings people actually use, or stops we don't have. Add them as name variants or new stops.">
                <Bars rows={data.noMatch} label={(r) => <span><span className="font-mono">{String(r.q)}</span> <span className="text-xs text-soft">({String(r.field)})</span></span>} />
              </Card>
              <Card title="Most viewed routes">
                <Bars rows={data.routes} label={(r) => <Link className="hover:underline" href={`/routes/${safeId(String(r.id))}`}><span className="font-mono">{String(r.id)}</span> {routeById[String(r.id)] ? `${routeById[String(r.id)].o} – ${routeById[String(r.id)].d}` : ""}</Link>} />
              </Card>
              <Card title="Most viewed stops">
                <Bars rows={data.stops} label={(r) => <Link className="hover:underline" href={`/stops/${r.id}`}>{sn(r.id)} <span className="text-xs text-soft">{String(r.id)}</span></Link>} />
              </Card>
            </div>
          )}
          {tab === "visits" && (vis ? <VisitsSection v={vis} /> : <p className="text-muted">Loading…</p>)}
          {tab === "people" && <InsightsPeople days={days} />}
          {tab === "contributions" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Contribution funnel" hint={`For the period. Median time to an admin decision: ${data.medianDecisionHours != null ? `${Number(data.medianDecisionHours).toFixed(1)} h` : "–"}.`}>
                <Bars rows={[{ k: "Forms opened", n: data.funnel.opened }, { k: "Sent", n: data.funnel.sent }, { k: "Decided by an admin", n: data.funnel.decided }]} label={(r) => String(r.k)} />
              </Card>
              <Card title="Contributors" hint="New accounts in the period.">
                <div className="text-[2.125rem] font-extrabold tracking-tight">{data.funnel.new_users}</div>
                <Link href="/contributions/review" className="btn-primary mt-3"><ClipboardCheck size={16} />Review contributions</Link>
              </Card>
            </div>
          )}
          <p className="text-xs text-soft">Event kinds counted: {data.totals.map((t) => `${KIND_LABEL[t.kind] || t.kind} ${t.n}`).join(" · ") || "none"}. Visit details are kept 90 days, counts about 13 months.</p>
        </>
      )}
    </Container>
  );
}

function VisitsSection({ v }: { v: Visits }) {
  const maxH = Math.max(1, ...v.hours.map((h) => Number(h.n)));
  const hours = Array.from({ length: 24 }, (_, h) => Number(v.hours.find((x) => Number(x.hour) === h)?.n || 0));
  return (
    <div className="space-y-4">
      <h2 className="pt-2 text-base font-semibold">Visits <span className="text-xs font-normal text-soft">(last {v.days} days; visit details are kept 90 days; your own admin visits are not counted)</span></h2>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        {[["Visits", v.visits.toLocaleString()], ["Visitors (daily unique, summed)", v.visitors.toLocaleString()], ["Pages per visit", v.pagesPerVisit.toFixed(1)],
          ["Left after one step", `${Math.round(v.bounceRate * 100)}%`], ["Median visit length", fmtDur(v.medianSeconds)]]
          .map(([k, x]) => <div key={k} className="card p-3"><div className="text-xs text-soft">{k}</div><div className="text-lg font-semibold tabular-nums">{x}</div></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Common journeys" hint="The first steps of each visit (pages and actions, repeats collapsed).">
          <Bars rows={v.journeys} label={(r) => <span className="text-xs">{String(r.j)}</span>} />
        </Card>
        <Card title="Funnel" hint="Visits that reached each step at least once.">
          <Bars rows={v.funnel} label={(r) => String(r.step)} />
        </Card>
        <Card title="Where visits come from" hint="search = Google etc., social = Facebook etc., messaging = WhatsApp etc., direct = typed or no referrer.">
          <Bars rows={v.sources} label={(r) => String(r.source)} />
          {v.refs.length > 0 && <div className="mt-4"><div className="text-xs font-medium text-muted mb-1">Referring sites</div><Bars rows={v.refs} label={(r) => String(r.ref_domain)} /></div>}
          {v.campaigns.length > 0 && <div className="mt-4"><div className="text-xs font-medium text-muted mb-1">Campaign links (utm)</div><Bars rows={v.campaigns} label={(r) => String(r.campaign)} /></div>}
        </Card>
        <Card title="Visits by place" hint="City and region from the network (approximate).">
          <Bars rows={v.cities} label={(r) => String(r.place || "unknown")} />
        </Card>
        <Card title="Visits by hour (Sri Lanka time)">
          <div className="flex h-28 items-end gap-0.5">
            {hours.map((n, h) => <div key={h} title={`${h}:00 – ${n} visits`} className="flex-1 rounded-t bg-brand-600" style={{ height: `${(100 * n) / maxH}%`, minHeight: 2 }} />)}
          </div>
          <div className="mt-1 flex justify-between text-xs text-soft"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        </Card>
        <Card title="Devices, systems and browsers">
          <div className="grid gap-4 sm:grid-cols-3">
            <Bars rows={v.devices} label={(r) => String(r.device)} />
            <Bars rows={v.oses} label={(r) => String(r.os)} />
            <Bars rows={v.browsers} label={(r) => String(r.browser)} />
          </div>
        </Card>
        <Card title="Landing pages" hint="First page of each visit.">
          <Bars rows={v.landing} label={(r) => <span className="font-mono text-xs">{String(r.path)}</span>} />
        </Card>
        <Card title="Most viewed pages">
          <Bars rows={v.pages} label={(r) => <span className="font-mono text-xs">{String(r.path)}</span>} />
        </Card>
      </div>
      <Card title="Recent visits" hint="One row per visit. No IP addresses or accounts are stored.">
        {v.recent.length === 0 ? <p className="text-sm text-soft">Nothing yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-soft"><tr><th className="py-1 pr-3">Time</th><th className="pr-3">From</th><th className="pr-3">Place</th><th className="pr-3">Device</th><th className="pr-3">Length</th><th>Journey</th></tr></thead>
              <tbody>
                {v.recent.map((r, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{new Date(r.at).toLocaleString()}</td>
                    <td className="pr-3 whitespace-nowrap">{r.source}{r.ref ? ` (${r.ref})` : ""}</td>
                    <td className="pr-3">{r.place || "–"}</td>
                    <td className="pr-3 whitespace-nowrap">{r.device}</td>
                    <td className="pr-3 whitespace-nowrap">{fmtDur(r.seconds)} · {r.pages} pg</td>
                    <td>{r.journey}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
