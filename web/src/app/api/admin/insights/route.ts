import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const days = Math.min(400, Math.max(1, Number(new URL(req.url).searchParams.get("days") || 30)));
  await ready();
  const db = sql();
  const since = db`now() - make_interval(days => ${days})`;
  const [daily, totals, trips, noRoute, noMatch, routes, stops, countries, devices, funnel, decisions] = await Promise.all([
    db`select to_char(date_trunc('day', at), 'YYYY-MM-DD') as day, kind, count(*)::int as n from events where at > ${since} group by 1, 2 order by 1`,
    db`select kind, count(*)::int as n from events where at > ${since} group by kind`,
    db`select data->>'from' as "from", data->>'to' as "to", count(*)::int as n,
              sum(case when (data->>'direct')::int > 0 then 1 else 0 end)::int as with_direct
       from events where kind = 'trip_search' and at > ${since} group by 1, 2 order by n desc limit 25`,
    db`select data->>'from' as "from", data->>'to' as "to", count(*)::int as n
       from events where kind = 'trip_search' and at > ${since}
         and coalesce((data->>'direct')::int, 0) = 0 and coalesce((data->>'transfer')::int, 0) = 0
       group by 1, 2 order by n desc limit 25`,
    db`select data->>'q' as q, count(*)::int as n, max(data->>'field') as field
       from events where kind = 'stop_query_nomatch' and at > ${since} group by 1 order by n desc limit 30`,
    db`select data->>'id' as id, count(*)::int as n from events where kind = 'route_view' and at > ${since} group by 1 order by n desc limit 20`,
    db`select data->>'id' as id, count(*)::int as n from events where kind = 'stop_view' and at > ${since} group by 1 order by n desc limit 20`,
    db`select coalesce(country, '??') as country, count(*)::int as n from events where at > ${since} group by 1 order by n desc limit 12`,
    db`select device, count(*)::int as n from events where at > ${since} group by 1 order by n desc`,
    db`select (select count(*)::int from events where kind = 'contribute_open' and at > ${since}) as opened,
              (select count(*)::int from submissions where created_at > ${since}) as sent,
              (select count(*)::int from submissions where created_at > ${since} and status <> 'open') as decided,
              (select count(*)::int from users where created_at > ${since}) as new_users`,
    db`select percentile_cont(0.5) within group (order by extract(epoch from reviewed_at - created_at) / 3600) as median_hours
       from submissions where reviewed_at is not null and created_at > ${since}`,
  ]);
  return Response.json({
    days, daily, totals, trips, noRoute, noMatch, routes, stops, countries, devices,
    funnel: funnel[0], medianDecisionHours: decisions[0]?.median_hours ?? null,
  });
}
