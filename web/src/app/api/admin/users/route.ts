import { sql, ready } from "@/lib/server/db";
import { photoUrl } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { POINTS } from "@/lib/server/community";

/** Admin: every user with their numbers (filtering and sorting happen in the page), summary tiles and recent admin actions. */
type Row = { id: number; name: string; email: string; role: string; joined: string; last_seen: string | null; public_profile: boolean; avatar_v: number;
  muted: boolean; trusted: boolean; suspended_at: string | null; suspend_reason: string | null; has_note: boolean; sent: number; accepted: number;
  rejected: number; open: number; comments: number; last_report: string | null; points: number };

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  await ready();
  const db = sql();
  const [users, actions] = await Promise.all([
    db<Row[]>`
      with s as (
        select user_id, count(*)::int as sent,
          count(*) filter (where status = 'accepted')::int as accepted,
          count(*) filter (where status = 'rejected')::int as rejected,
          count(*) filter (where status in ('open', 'needs_info'))::int as open,
          count(*) filter (where verdict = 'suggest' and status = 'accepted')::int as fixes,
          count(*) filter (where verdict in ('suspect', 'comment') and status = 'accepted')::int as flags,
          count(distinct target_type || ':' || target_id) filter (where verdict = 'verified' and status <> 'rejected')::int as confirms,
          max(created_at) as last_report
        from submissions group by user_id
      ), c as (select user_id, count(*)::int as comments from comments where status <> 'deleted' group by user_id),
      h as (select c.user_id, count(*)::int as helpful from comment_votes v join comments c on c.id = v.comment_id where c.status = 'visible' group by c.user_id)
      select u.id, u.name, u.email, u.role, u.created_at as joined, u.last_seen, u.public_profile, u.avatar_v, u.muted, u.trusted,
        u.suspended_at, u.suspend_reason, u.admin_note is not null and u.admin_note <> '' as has_note,
        coalesce(s.sent, 0) as sent, coalesce(s.accepted, 0) as accepted, coalesce(s.rejected, 0) as rejected, coalesce(s.open, 0) as open,
        coalesce(c.comments, 0) as comments, s.last_report,
        (coalesce(s.fixes, 0) * ${POINTS.fix} + coalesce(s.flags, 0) * ${POINTS.flag} + coalesce(s.confirms, 0) * ${POINTS.confirm} + coalesce(h.helpful, 0) * ${POINTS.helpful})::int as points
      from users u left join s on s.user_id = u.id left join c on c.user_id = u.id left join h on h.user_id = u.id
      order by u.created_at desc limit 5000`,
    db`select a.id, a.action, a.detail, a.created_at, a.user_id, u.name as user_name, ad.name as admin_name
       from admin_actions a left join users u on u.id = a.user_id left join users ad on ad.id = a.admin_id
       order by a.created_at desc limit 30`,
  ]);
  const now = Date.now(), day = 86400e3;
  const rows = users.map(({ avatar_v, ...u }) => ({ ...u, role: u.role === "admin" ? "admin" : "contributor", photo: photoUrl(u.id, avatar_v) }));
  const summary = {
    total: rows.length,
    new7: rows.filter((u) => now - new Date(u.joined).getTime() < 7 * day).length,
    new30: rows.filter((u) => now - new Date(u.joined).getTime() < 30 * day).length,
    active30: rows.filter((u) => u.last_seen && now - new Date(u.last_seen).getTime() < 30 * day).length,
    contributors: rows.filter((u) => u.accepted > 0).length,
    hidden: rows.filter((u) => !u.public_profile).length,
    photos: rows.filter((u) => u.photo).length,
    suspended: rows.filter((u) => u.suspended_at).length,
  };
  return Response.json({ summary, users: rows, actions });
}
