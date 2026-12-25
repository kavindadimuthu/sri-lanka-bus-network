import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

// Visit-level insights: totals, journeys, sources, places, browsers, hours, recent visits.
function pageGroup(path: string): string {
  if (path === "/") return "Home";
  const seg = path.split("/").filter(Boolean);
  const names: Record<string, [string, string]> = {
    routes: ["Routes list", "Route page"], stops: ["Stops list", "Stop page"], admin: ["Admin", "Admin insights"],
  };
  if (names[seg[0]]) return seg.length > 1 ? names[seg[0]][1] : names[seg[0]][0];
  const one: Record<string, string> = { contribute: "Contribute form", login: "Log in", register: "Sign up", account: "My contributions", about: "About", privacy: "Privacy" };
  return one[seg[0]] || "Other";
}
const STEP: Record<string, string> = { trip_search: "Search", stop_query_nomatch: "Search: no match", contribute_sent: "Contribution sent" };

type Ev = { id: string; visit_id: string; at: Date; kind: string; path: string | null; data: Record<string, unknown> | null };

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const days = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get("days") || 30)));
  await ready();
  const db = sql();
  const since = db`now() - make_interval(days => ${days})`;
  const v = db`visit_id is not null and at > ${since}`;
  const [summary, uniq, hours, sources, refs, campaigns, cities, browsers, oses, devices, landing, pages, evs, starts] = await Promise.all([
    db`select count(distinct visit_id)::int as visits, count(*)::int as events from events where ${v}`,
    db`select coalesce(sum(n), 0)::int as visitors from (select date_trunc('day', at), count(distinct visitor_day) as n from events where ${v} group by 1) d`,
    db`select extract(hour from at at time zone 'Asia/Colombo')::int as hour, count(distinct visit_id)::int as n from events where ${v} group by 1 order by 1`,
    db`select coalesce(source, 'unknown') as source, count(*)::int as n from events where kind = 'visit_start' and ${v} group by 1 order by n desc`,
    db`select ref_domain, count(*)::int as n from events where kind = 'visit_start' and ref_domain is not null and ${v} group by 1 order by n desc limit 15`,
    db`select concat_ws(' / ', utm_source, utm_medium, utm_campaign) as campaign, count(*)::int as n from events where kind = 'visit_start' and utm_source is not null and ${v} group by 1 order by n desc limit 15`,
    db`select concat_ws(', ', city, region, country) as place, count(distinct visit_id)::int as n from events where ${v} group by 1 order by n desc limit 20`,
    db`select browser, count(distinct visit_id)::int as n from events where ${v} group by 1 order by n desc`,
    db`select os, count(distinct visit_id)::int as n from events where ${v} group by 1 order by n desc`,
    db`select device, count(distinct visit_id)::int as n from events where ${v} group by 1 order by n desc`,
    db`select path, count(*)::int as n from events where kind = 'visit_start' and ${v} group by 1 order by n desc limit 15`,
    db`select path, count(*)::int as n from events where kind = 'page_view' and ${v} group by 1 order by n desc limit 20`,
    db<Ev[]>`select id, visit_id, at, kind, path, data from events where ${v} and kind in ('page_view', 'trip_search', 'stop_query_nomatch', 'contribute_sent')
             order by at desc limit 30000`,
    db`select visit_id, at, source, ref_domain, city, region, country, browser, os, device from events where kind = 'visit_start' and ${v} order by at desc limit 3000`,
  ]);
  // build journeys per visit (consecutive repeats collapsed)
  const byVisit = new Map<string, Ev[]>();
  for (const e of evs) { const l = byVisit.get(e.visit_id); if (l) l.push(e); else byVisit.set(e.visit_id, [e]); }
  const steps = new Map<string, string[]>();
  const span = new Map<string, number>();
  for (const [id, l] of byVisit) {
    l.sort((x, y) => +new Date(x.at) - +new Date(y.at) || Number(x.id) - Number(y.id));
    const s: string[] = [];
    for (const e of l) {
      const label = e.kind === "page_view" ? pageGroup(e.path || "/") : STEP[e.kind];
      if (label && s[s.length - 1] !== label) s.push(label);
    }
    steps.set(id, s);
    span.set(id, (+new Date(l[l.length - 1].at) - +new Date(l[0].at)) / 1000);
  }
  const journeyCount = new Map<string, number>();
  let bounces = 0, pagesTotal = 0;
  const durations: number[] = [];
  for (const [id, s] of steps) {
    const key = s.slice(0, 5).join(" → ") + (s.length > 5 ? " → …" : "");
    journeyCount.set(key, (journeyCount.get(key) || 0) + 1);
    const pv = byVisit.get(id)!.filter((e) => e.kind === "page_view").length;
    pagesTotal += pv;
    if (s.length <= 1) bounces++;
    durations.push(span.get(id) || 0);
  }
  durations.sort((x, y) => x - y);
  const funnelSteps = ["Home", "Search", "Route page", "Contribute form", "Contribution sent"];
  const funnel = funnelSteps.map((st) => ({ step: st, n: [...steps.values()].filter((s) => s.includes(st)).length }));
  const recent = starts.slice(0, 60).map((s) => ({
    at: s.at, source: s.source, ref: s.ref_domain, place: [s.city, s.region, s.country].filter(Boolean).join(", "),
    device: `${s.device} · ${s.os} · ${s.browser}`, journey: (steps.get(s.visit_id) || []).join(" → "),
    seconds: Math.round(span.get(s.visit_id) || 0), pages: byVisit.get(s.visit_id)?.filter((e) => e.kind === "page_view").length || 0,
  }));
  const nVisits = steps.size || 1;
  return Response.json({
    days, visits: summary[0].visits, visitors: uniq[0].visitors,
    pagesPerVisit: steps.size ? pagesTotal / steps.size : 0, bounceRate: steps.size ? bounces / nVisits : 0,
    medianSeconds: durations.length ? durations[Math.floor(durations.length / 2)] : 0,
    hours, sources, refs, campaigns, cities, browsers, oses, devices, landing, pages,
    journeys: [...journeyCount.entries()].sort((x, y) => y[1] - x[1]).slice(0, 15).map(([j, n]) => ({ j, n })),
    funnel, recent,
  });
}
