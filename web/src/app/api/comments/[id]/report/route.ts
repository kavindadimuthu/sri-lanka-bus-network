import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

/** Report a comment to the moderators. */
export async function POST(req: Request, ctx: RouteContext<"/api/comments/[id]/report">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in to report.", 401);
  const cid = Number((await ctx.params).id);
  const b = await req.json().catch(() => ({}));
  const reason = String(b.reason || "").slice(0, 300) || null;
  await ready();
  await sql()`insert into comment_reports (comment_id, user_id, reason) values (${cid}, ${me.id}, ${reason})
              on conflict (comment_id, user_id) do update set reason = excluded.reason, resolved = false`;
  return Response.json({ ok: true });
}
