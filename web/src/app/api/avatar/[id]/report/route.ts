import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

/** Report an inappropriate profile photo; admins see it in Comment moderation → Photos. */
export async function POST(req: Request, ctx: RouteContext<"/api/avatar/[id]/report">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in to report a photo.", 401);
  const uid = Number((await ctx.params).id);
  if (uid === me.id) return bad("That's your own photo.");
  await ready();
  const [u] = await sql()`select 1 from users where id = ${uid} and avatar_v > 0`;
  if (!u) return bad("No photo to report.");
  await sql()`insert into avatar_reports (user_id, reporter_id) values (${uid}, ${me.id}) on conflict do nothing`;
  return Response.json({ ok: true });
}
