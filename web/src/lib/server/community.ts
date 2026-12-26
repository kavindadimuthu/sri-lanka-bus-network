import "server-only";
import { sql } from "./db";

// Points reward accepted work, not volume (see /community):
//   accepted fix (suggest) 10 · accepted "looks wrong" (suspect) 5 · confirmation of a correct stop or route 2
//   (not rejected, once per target per person) · each "Helpful" vote received on a comment 1
export const POINTS = { fix: 10, flag: 5, confirm: 2, helpful: 1 };

export type UserStats = {
  user_id: number; name: string; public_profile: boolean; joined: string;
  fixes: number; flags: number; confirms: number; routes_confirmed: number; sent: number; helpful: number; points: number;
};

/** Points and the numbers behind them, for all users or one user; optionally only since a date. */
export async function userStats(opts: { userId?: number; since?: Date | null; publicOnly?: boolean; limit?: number } = {}): Promise<UserStats[]> {
  const db = sql();
  const since = opts.since ?? new Date(0);
  const rows = await db<UserStats[]>`
    with s as (
      select user_id,
        count(*) filter (where verdict = 'suggest' and status = 'accepted' and coalesce(reviewed_at, created_at) >= ${since}) as fixes,
        count(*) filter (where verdict in ('suspect', 'comment') and status = 'accepted' and coalesce(reviewed_at, created_at) >= ${since}) as flags,
        count(distinct target_type || ':' || target_id) filter (where verdict = 'verified' and status <> 'rejected' and created_at >= ${since}) as confirms,
        count(distinct target_id) filter (where verdict = 'verified' and target_type = 'route' and status <> 'rejected' and created_at >= ${since}) as routes_confirmed,
        count(*) filter (where created_at >= ${since}) as sent
      from submissions group by user_id
    ), h as (
      select c.user_id, count(*) as helpful from comment_votes v join comments c on c.id = v.comment_id
      where c.status = 'visible' and v.created_at >= ${since} group by c.user_id
    )
    select u.id as user_id, u.name, u.public_profile, u.created_at as joined,
      coalesce(s.fixes, 0)::int as fixes, coalesce(s.flags, 0)::int as flags, coalesce(s.confirms, 0)::int as confirms,
      coalesce(s.routes_confirmed, 0)::int as routes_confirmed, coalesce(s.sent, 0)::int as sent, coalesce(h.helpful, 0)::int as helpful,
      (coalesce(s.fixes, 0) * ${POINTS.fix} + coalesce(s.flags, 0) * ${POINTS.flag} + coalesce(s.confirms, 0) * ${POINTS.confirm}
        + coalesce(h.helpful, 0) * ${POINTS.helpful})::int as points
    from users u left join s on s.user_id = u.id left join h on h.user_id = u.id
    where (${opts.userId ?? null}::int is null or u.id = ${opts.userId ?? null})
      and (${!!opts.publicOnly} = false or u.public_profile)
    order by points desc, u.created_at
    limit ${opts.limit ?? 1000}`;
  return rows;
}

export type Badge = { id: string; label: string; hint: string };

/** Badges from all-time numbers (district experts are worked out on the community page from the map data). */
export function badgesFor(s: UserStats): Badge[] {
  const b: Badge[] = [];
  if (s.sent >= 1) b.push({ id: "first", label: "First contribution", hint: "Sent a first report" });
  const accepted = s.fixes + s.flags;
  if (accepted >= 10) b.push({ id: "fixes10", label: "10 accepted", hint: "10 reports accepted by the maintainers" });
  if (accepted >= 50) b.push({ id: "fixes50", label: "50 accepted", hint: "50 reports accepted" });
  if (s.confirms >= 25) b.push({ id: "spotter", label: "Stop spotter", hint: "Confirmed 25 stops or routes" });
  if (s.routes_confirmed >= 1) b.push({ id: "route", label: "Route checker", hint: "Confirmed a whole route" });
  if (s.helpful >= 10) b.push({ id: "helpful", label: "Helpful voice", hint: "Comments marked helpful 10 times" });
  return b;
}

/** In-app notification (bell in the header). */
export async function notify(userId: number, n: { kind: string; title: string; body?: string | null; link?: string | null }) {
  await sql()`insert into notifications (user_id, kind, title, body, link) values (${userId}, ${n.kind}, ${n.title}, ${n.body ?? null}, ${n.link ?? null})`;
}

/** Where a submission or comment target lives on the site. */
export function targetLink(type: string, id: string | null): string | null {
  if (!id) return null;
  const safe = (r: string) => encodeURIComponent(r.replace(/\//g, "~"));
  if (type === "stop") return `/stops/${id}`;
  if (type === "route") return `/routes/${safe(id)}`;
  if (type === "route_stop") return `/routes/${safe(id.split("|")[0])}`;
  return null;
}
