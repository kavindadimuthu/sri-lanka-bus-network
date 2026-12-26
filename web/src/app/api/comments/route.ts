import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";
import { notify, targetLink, withPhotos } from "@/lib/server/community";

const TYPES = new Set(["stop", "route"]);
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|lk|xyz|info|ru|io)\b)/i;

/** Comments on one stop or route, with helpful counts; replies are nested one level. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const tt = u.searchParams.get("target_type") || "", tid = u.searchParams.get("target_id") || "";
  if (!TYPES.has(tt) || !tid) return bad("Unknown target.");
  await ready();
  const me = await currentUser();
  const rows = await sql()`
    select c.id, c.parent_id, c.body, c.created_at, c.user_id, u.name as user_name, u.public_profile,
      (select count(*)::int from comment_votes v where v.comment_id = c.id) as helpful,
      exists (select 1 from comment_votes v where v.comment_id = c.id and v.user_id = ${me?.id ?? 0}) as voted,
      exists (select 1 from comment_reports r where r.comment_id = c.id and r.user_id = ${me?.id ?? 0}) as reported
    from comments c join users u on u.id = c.user_id
    where c.target_type = ${tt} and c.target_id = ${tid} and c.status = 'visible'
    order by c.created_at`;
  return Response.json({ comments: await withPhotos(rows as unknown as Record<string, unknown>[], "user_id", me?.id) });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in to comment.", 401);
  const b = await req.json().catch(() => ({}));
  const tt = String(b.target_type || ""), tid = String(b.target_id || "").slice(0, 80);
  const body = String(b.body || "").trim().replace(/\n{3,}/g, "\n\n").slice(0, 1000);
  if (!TYPES.has(tt) || !tid) return bad("Unknown target.");
  if (body.length < 2) return bad("Write a comment first.");
  if (LINK.test(body) && me.role !== "admin") return bad("Links aren't allowed in comments.");
  await ready();
  const db = sql();
  if (me.muted) return bad("Commenting is turned off for your account. You can still send reports.", 403);
  const recent = await db`select count(*)::int as n from comments where user_id = ${me.id} and created_at > now() - interval '10 minutes'`;
  if (recent[0].n >= 10) return bad("You're commenting very fast. Please wait a few minutes.", 429);
  let parent: { id: number; user_id: number; parent_id: number | null } | undefined;
  if (b.parent_id) {
    [parent] = await db<{ id: number; user_id: number; parent_id: number | null }[]>`
      select id, user_id, parent_id from comments where id = ${Number(b.parent_id)} and target_type = ${tt} and target_id = ${tid} and status = 'visible'`;
    if (!parent) return bad("That comment is no longer there.");
  }
  const parentId = parent ? parent.parent_id ?? parent.id : null; // one level of replies
  const [row] = await db`insert into comments (user_id, target_type, target_id, parent_id, body) values (${me.id}, ${tt}, ${tid}, ${parentId}, ${body}) returning id`;
  if (parent && parent.user_id !== me.id) {
    await notify(parent.user_id, { kind: "reply", title: `${me.name} replied to your comment`, body: body.slice(0, 140), link: `${targetLink(tt, tid)}#comment-${row.id}` });
  }
  return Response.json({ id: row.id });
}
