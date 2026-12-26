import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

/** Delete your own comment (admins can delete any). */
export async function DELETE(req: Request, ctx: RouteContext<"/api/comments/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in first.", 401);
  const { id } = await ctx.params;
  await ready();
  const rows = await sql()`update comments set status = 'deleted' where id = ${Number(id)} and (user_id = ${me.id} or ${me.role === "admin"}) returning id`;
  if (!rows.length) return bad("Not found.", 404);
  return Response.json({ ok: true });
}
