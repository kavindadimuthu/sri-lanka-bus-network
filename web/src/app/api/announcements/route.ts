import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { parseAnnouncement } from "@/lib/server/content";


/** Current announcements (not expired), pinned first. ?all=1 for admins includes expired ones. */
export async function GET(req: Request) {
  const all = new URL(req.url).searchParams.get("all") === "1";
  await ready();
  const rows = await sql()`
    select id, title, body, link, kind, pinned, expires_at, created_at from announcements
    where ${all} or expires_at is null or expires_at > now()
    order by pinned desc, created_at desc limit 50`;
  return Response.json({ announcements: rows });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const v = parseAnnouncement(await req.json().catch(() => ({})));
  if ("error" in v) return bad(v.error!);
  await ready();
  const [row] = await sql()`insert into announcements (title, body, link, kind, pinned, expires_at, created_by)
    values (${v.title}, ${v.body}, ${v.link}, ${v.kind}, ${v.pinned}, ${v.expires_at}, ${a.id}) returning id`;
  return Response.json({ id: row.id });
}
