import "server-only";
import { sql } from "./db";
import { photoUrl } from "./auth";

// Points reward accepted work, not volume (see /community):
//   accepted fix (suggest) 10 · accepted "looks wrong" (suspect) 5 · confirmation of a correct stop or route 2
//   (not rejected, once per target per person) · each "Helpful" vote received on a comment 1
export const POINTS = { fix: 10, flag: 5, confirm: 2, helpful: 1 };

export type UserStats = {
  user_id: number; name: string; public_profile: boolean; joined: string;
  fixes: number; flags: number; confirms: number; routes_confirmed: number; sent: number; helpful: number; points: number;
};

/** Points and the numbers behind them, for all users or one user; optionally only since a date. */
export async function userStats(opts: { userId?: number; since?: Date | null; until?: Date | null; publicOnly?: boolean; limit?: number } = {}): Promise<UserStats[]> {
  const db = sql();
  const since = opts.since ?? new Date(0);
  const until = opts.until ?? new Date("9999-01-01");
  const rows = await db<UserStats[]>`
    with s as (
      select user_id,
        count(*) filter (where verdict = 'suggest' and status = 'accepted' and coalesce(reviewed_at, created_at) >= ${since} and coalesce(reviewed_at, created_at) < ${until}) as fixes,
        count(*) filter (where verdict in ('suspect', 'comment') and status = 'accepted' and coalesce(reviewed_at, created_at) >= ${since} and coalesce(reviewed_at, created_at) < ${until}) as flags,
        count(distinct target_type || ':' || target_id) filter (where verdict = 'verified' and status <> 'rejected' and created_at >= ${since} and created_at < ${until}) as confirms,
        count(distinct target_id) filter (where verdict = 'verified' and target_type = 'route' and status <> 'rejected' and created_at >= ${since} and created_at < ${until}) as routes_confirmed,
        count(*) filter (where created_at >= ${since} and created_at < ${until}) as sent
      from submissions group by user_id
    ), h as (
      select c.user_id, count(*) as helpful from comment_votes v join comments c on c.id = v.comment_id
      where c.status = 'visible' and v.created_at >= ${since} and v.created_at < ${until} group by c.user_id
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

// ---- Contributor of the month ----
// Each month that has ended gets one contributor: the public profile with the most points earned in that month
// (Sri Lanka time). The pick is stored the first time anyone asks after the month ends, and the person is notified.
// Admins can replace it with someone else and a note.

const TZ = 5.5 * 3600e3; // Asia/Colombo, no daylight saving

/** "2026-11" for the month before the current one in Sri Lanka. */
export function lastMonth(now = new Date()): string {
  const d = new Date(now.getTime() + TZ);
  const y = d.getUTCMonth() === 0 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
  const m = d.getUTCMonth() === 0 ? 12 : d.getUTCMonth();
  return `${y}-${String(m).padStart(2, "0")}`;
}

export function monthRange(month: string): [Date, Date] {
  const [y, m] = month.split("-").map(Number);
  return [new Date(Date.UTC(y, m - 1, 1) - TZ), new Date(Date.UTC(y, m, 1) - TZ)];
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Top public contributors in a month (candidates for admins; the first is the automatic pick). */
export async function monthLeaders(month: string, limit = 5): Promise<UserStats[]> {
  const [since, until] = monthRange(month);
  return (await userStats({ since, until, publicOnly: true, limit })).filter((u) => u.points > 0);
}

/** Make sure last month's pick is stored (and its winner notified). Safe to call on every request. */
export async function ensureSpotlight(): Promise<void> {
  const month = lastMonth();
  const db = sql();
  const [have] = await db`select 1 from spotlight where month = ${month}`;
  if (have) return;
  const [top] = await monthLeaders(month, 1);
  if (!top) return;
  const ins = await db`insert into spotlight (month, user_id, points) values (${month}, ${top.user_id}, ${top.points})
    on conflict (month) do nothing returning month`;
  if (ins.length) await notify(top.user_id, {
    kind: "spotlight", title: `You're Pathfinder LK's contributor of the month for ${monthLabel(month)}!`,
    body: `${top.points} points that month. Thank you! Share your card from your profile.`, link: `/u/${top.user_id}`,
  });
}

/** Months a user was contributor of the month, newest first. */
export async function spotlightMonths(userId: number): Promise<string[]> {
  const rows = await sql()`select month from spotlight where user_id = ${userId} order by month desc`;
  return rows.map((r) => r.month as string);
}

/** Badges plus "Contributor of the month" when they have been picked. */
export async function allBadges(s: UserStats): Promise<Badge[]> {
  const b = badgesFor(s);
  const months = await spotlightMonths(s.user_id);
  if (months.length) b.unshift({ id: "month", label: "Contributor of the month", hint: months.map(monthLabel).join(", ") });
  return b;
}

/** Adds `photo` (URL or null) to rows that have a user id; only public profiles' photos are shown to others. */
export async function withPhotos<T extends Record<string, unknown>>(rows: T[], key = "user_id", viewerId?: number): Promise<(T & { photo: string | null })[]> {
  const ids = [...new Set(rows.map((r) => Number(r[key])).filter(Number.isFinite))];
  if (!ids.length) return rows.map((r) => ({ ...r, photo: null }));
  const found = await sql()`select id, avatar_v, public_profile from users where id = any(${ids}) and avatar_v > 0`;
  const map = new Map(found.filter((u) => u.public_profile || u.id === viewerId).map((u) => [u.id as number, photoUrl(u.id, u.avatar_v)]));
  return rows.map((r) => ({ ...r, photo: map.get(Number(r[key])) ?? null }));
}
