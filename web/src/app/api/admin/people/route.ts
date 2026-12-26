import { sql, ready } from "@/lib/server/db";
import { photoUrl } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";

// People analytics for Insights → People: sign-ups, the contributor funnel, returning contributors,
// review speed and what people report on (mapped to districts in the page).
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const days = Math.min(400, Math.max(7, Number(new URL(req.url).searchParams.get("days") || 30)));
  const bucket = days <= 31 ? "day" : "week";
  await ready();
  const db = sql();
  const since = new Date(Date.now() - days * 86400e3);
  const [signups, tiles, funnel, returning, speed, buckets, queue, targets, top] = await Promise.all([
    // sign-ups per day (≤ 31 days) or per week
    db`select to_char(g, 'YYYY-MM-DD') as at, count(u.id)::int as n
       from generate_series(date_trunc(${bucket}, ${since}::timestamptz), date_trunc(${bucket}, now()), ('1 ' || ${bucket})::interval) g
       left join users u on u.created_at >= g and u.created_at < g + ('1 ' || ${bucket})::interval and u.created_at > ${since}
       group by g order by g`,
    db`select
         (select count(*)::int from users) as total,
         (select count(*)::int from users where created_at > ${since}) as new_users,
         (select count(*)::int from users where last_seen > ${since}) as active,
         (select count(distinct user_id)::int from submissions where created_at > ${since}) as reporters,
         (select count(distinct user_id)::int from comments where created_at > ${since} and status <> 'deleted') as commenters,
         (select count(distinct user_id)::int from submissions where status = 'accepted' and reviewed_at > ${since}) as accepted_people`,
    // of the people who joined in the period: how far did they get?
    db`with c as (select id from users where created_at > ${since}),
         s as (select user_id, count(*) as sent, count(*) filter (where status = 'accepted') as acc from submissions where user_id in (select id from c) group by user_id)
       select (select count(*)::int from c) as joined,
              count(*) filter (where sent >= 1)::int as reported,
              count(*) filter (where acc >= 1)::int as accepted,
              count(*) filter (where sent >= 2)::int as repeat
       from s`,
    // people who joined at least 30 days ago: did they come back after their first month?
    db`select count(*)::int as eligible,
              count(*) filter (where last_seen > created_at + interval '30 days')::int as came_back,
              count(*) filter (where exists (select 1 from submissions s where s.user_id = u.id and s.created_at > u.created_at + interval '30 days'))::int as reported_again
       from users u where created_at < now() - interval '30 days'`,
    // review speed for decisions made in the period (hours)
    db`select count(*)::int as decided,
              percentile_cont(0.5) within group (order by extract(epoch from reviewed_at - created_at) / 3600) as median_h,
              percentile_cont(0.9) within group (order by extract(epoch from reviewed_at - created_at) / 3600) as p90_h
       from submissions where reviewed_at > ${since} and status <> 'open'`,
    db`select case when h < 1 then '1' when h < 24 then '2' when h < 72 then '3' when h < 168 then '4' else '5' end as b, count(*)::int as n
       from (select extract(epoch from reviewed_at - created_at) / 3600 as h from submissions where reviewed_at > ${since} and status <> 'open') t
       group by 1 order by 1`,
    db`select count(*)::int as open, min(created_at) as oldest from submissions where status in ('open', 'needs_info')`,
    // what people reported on in the period (the page maps these to districts)
    db`select user_id, target_type, target_id from submissions
       where created_at > ${since} and target_type in ('stop', 'route_stop', 'route') limit 20000`,
    db`select u.id, u.name, u.avatar_v, count(*)::int as sent, count(*) filter (where s.status = 'accepted')::int as accepted
       from submissions s join users u on u.id = s.user_id where s.created_at > ${since}
       group by u.id order by accepted desc, sent desc limit 10`,
  ]);
  const LABEL: Record<string, string> = { "1": "Under 1 hour", "2": "1–24 hours", "3": "1–3 days", "4": "3–7 days", "5": "Over a week" };
  return Response.json({
    days, bucket, signups, tiles: tiles[0], funnel: funnel[0], returning: returning[0],
    speed: { ...speed[0], buckets: ["1", "2", "3", "4", "5"].map((b) => ({ k: LABEL[b], n: buckets.find((x) => x.b === b)?.n ?? 0 })) },
    queue: queue[0], targets,
    top: top.map(({ avatar_v, ...t }) => ({ ...t, photo: photoUrl(t.id, avatar_v) })),
  });
}
