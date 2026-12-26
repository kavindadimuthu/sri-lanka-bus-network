import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";

/** {active: boolean} to open/close a mission. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/missions/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  await ready();
  await sql()`update missions set active = ${!!b.active} where id = ${Number((await ctx.params).id)}`;
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/missions/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  await ready();
  await sql()`delete from missions where id = ${Number((await ctx.params).id)}`;
  return Response.json({ ok: true });
}
