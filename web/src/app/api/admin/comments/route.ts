import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

/** Moderation list: reported comments first (open reports), or all recent comments. */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const filter = new URL(req.url).searchParams.get("filter") || "reported";
  await ready();
  const rows = await sql()`
    select c.id, c.body, c.status, c.created_at, c.target_type, c.target_id, c.parent_id, u.name as user_name, u.email as user_email,
      (select count(*)::int from comment_reports r where r.comment_id = c.id and not r.resolved) as open_reports,
      (select string_agg(coalesce(r.reason, '(no reason)'), ' · ') from comment_reports r where r.comment_id = c.id and not r.resolved) as reasons,
      (select count(*)::int from comment_votes v where v.comment_id = c.id) as helpful
    from comments c join users u on u.id = c.user_id
    where (${filter} = 'all' and c.status <> 'deleted')
       or (${filter} = 'hidden' and c.status = 'hidden')
       or (${filter} = 'reported' and exists (select 1 from comment_reports r where r.comment_id = c.id and not r.resolved))
    order by c.created_at desc limit 200`;
  const [counts] = await sql()`select (select count(distinct comment_id)::int from comment_reports where not resolved) as reported`;
  return Response.json({ comments: rows, reported: counts.reported });
}
