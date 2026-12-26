import { sql, ready } from "@/lib/server/db";
import { badgesFor, userStats, withPhotos } from "@/lib/server/community";

// Community page data: leaderboard, wall of recent community work, and what has been checked by people (goal).
// Only users who keep "show me in the community" on appear; no emails.
export async function GET(req: Request) {
  const period = new URL(req.url).searchParams.get("period") === "all" ? "all" : "month";
  await ready();
  const db = sql();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [board, wall, checked, totals, work] = await Promise.all([
    userStats({ since: period === "month" ? monthStart : null, publicOnly: true, limit: 50 }),
    db`
      select * from (
        select 'accepted' as kind, s.reviewed_at as at, u.id as user_id, u.name, s.verdict, s.target_type, s.target_id, s.target_label, 1 as n
        from submissions s join users u on u.id = s.user_id
        where s.status = 'accepted' and s.verdict <> 'verified' and u.public_profile and s.reviewed_at is not null
        union all
        select 'confirmed', max(s.created_at), u.id, u.name, 'verified', min(s.target_type), min(s.target_id), min(s.target_label),
               count(distinct s.target_type || s.target_id)::int
        from submissions s join users u on u.id = s.user_id
        where s.verdict = 'verified' and s.status <> 'rejected' and u.public_profile
        group by u.id, u.name, date_trunc('day', s.created_at)
        union all
        select 'joined', u.created_at, u.id, u.name, null, null, null, null, 1 from users u where u.public_profile
        union all
        select 'comment', c.created_at, u.id, u.name, null, c.target_type, c.target_id, null, 1
        from comments c join users u on u.id = c.user_id where c.status = 'visible' and c.parent_id is null and u.public_profile
      ) w order by at desc limit 60`,
    db`select distinct target_type, target_id from submissions
       where target_type in ('stop', 'route_stop') and (verdict = 'verified' and status <> 'rejected' or status = 'accepted')`,
    db`select (select count(*)::int from users) as contributors,
              (select count(*)::int from submissions where status = 'accepted') as accepted,
              (select count(*)::int from comments where status = 'visible') as comments`,
    // accepted or confirmed work per public user, for district experts (districts come from the map data)
    db`select distinct s.user_id, u.name, s.target_type, s.target_id from submissions s join users u on u.id = s.user_id
       where u.public_profile and s.target_type in ('stop', 'route_stop')
         and (s.status = 'accepted' or (s.verdict = 'verified' and s.status <> 'rejected')) limit 20000`,
  ]);
  const allTime = period === "all" ? board : await userStats({ publicOnly: true, limit: 50 });
  const badges = Object.fromEntries(allTime.map((u) => [u.user_id, badgesFor(u).map((b) => b.id)]));
  const [leaderboard, wallP] = await Promise.all([
    withPhotos(board.filter((u) => u.points > 0).map((u) => ({ ...u, badges: badges[u.user_id] || [] }))),
    withPhotos(wall as unknown as Record<string, unknown>[]),
  ]);
  return Response.json({
    period, leaderboard, wall: wallP, checked, totals: totals[0], work,
  });
}
