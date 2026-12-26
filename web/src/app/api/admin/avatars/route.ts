import { sql, ready } from "@/lib/server/db";
import { photoUrl } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";

/** Admin: profile photos, reported ones first (?all=1 lists every photo). */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const all = new URL(req.url).searchParams.get("all") === "1";
  await ready();
  const rows = await sql()`
    select u.id, u.name, u.email, u.avatar_v, count(r.reporter_id)::int as reports, max(r.created_at) as reported_at
    from users u left join avatar_reports r on r.user_id = u.id
    where u.avatar_v > 0 group by u.id
    having ${all} or count(r.reporter_id) > 0
    order by reports desc, reported_at desc nulls last, u.id desc limit 300`;
  return Response.json({ photos: rows.map(({ avatar_v, ...r }) => ({ ...r, photo: photoUrl(r.id, avatar_v) })) });
}
