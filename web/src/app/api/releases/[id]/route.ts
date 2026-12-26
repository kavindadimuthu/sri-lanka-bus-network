import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";

export async function DELETE(req: Request, ctx: RouteContext<"/api/releases/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  await ready();
  await sql()`delete from releases where id = ${Number((await ctx.params).id)}`;
  return Response.json({ ok: true });
}
