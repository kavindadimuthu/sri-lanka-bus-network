import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { parseMission } from "@/lib/server/content";

// Missions: admin-made lists of stops/routes/districts to check, plus what the automatic missions need:
// stops people searched for recently and everything already checked by contributors.

export async function GET(req: Request) {
  const all = new URL(req.url).searchParams.get("all") === "1";
  await ready();
  const db = sql();
  const [missions, searched, checked] = await Promise.all([
    db`select id, title, description, kind, targets, active, created_at from missions where ${all} or active order by created_at desc`,
    db`select stop, count(*)::int as n from (
         select data->>'from' as stop from events where kind = 'trip_search' and at > now() - interval '30 days'
         union all select data->>'to' from events where kind = 'trip_search' and at > now() - interval '30 days'
       ) t where stop is not null group by stop order by n desc limit 40`,
    db`select distinct target_type, target_id from submissions
       where target_type in ('stop', 'route_stop', 'route') and (status = 'accepted' or (verdict = 'verified' and status <> 'rejected'))`,
  ]);
  return Response.json({ missions, searched, checked });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const v = parseMission(await req.json().catch(() => ({})));
  if ("error" in v) return bad(v.error!);
  await ready();
  const [row] = await sql()`insert into missions (title, description, kind, targets, active, created_by)
    values (${v.title}, ${v.description}, ${v.kind}, ${v.targets}, ${v.active}, ${a.id}) returning id`;
  return Response.json({ id: row.id });
}
