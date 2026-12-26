import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

/** Toggle your "Helpful" vote (not on your own comment). */
export async function POST(req: Request, ctx: RouteContext<"/api/comments/[id]/helpful">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in to vote.", 401);
  const cid = Number((await ctx.params).id);
  await ready();
  const db = sql();
  const [c] = await db`select user_id from comments where id = ${cid} and status = 'visible'`;
  if (!c) return bad("Not found.", 404);
  if (c.user_id === me.id) return bad("You can't mark your own comment as helpful.");
  const del = await db`delete from comment_votes where comment_id = ${cid} and user_id = ${me.id} returning comment_id`;
  if (!del.length) await db`insert into comment_votes (comment_id, user_id) values (${cid}, ${me.id}) on conflict do nothing`;
  const [n] = await db`select count(*)::int as n from comment_votes where comment_id = ${cid}`;
  return Response.json({ voted: !del.length, helpful: n.n });
}
