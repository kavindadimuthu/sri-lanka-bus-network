import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { parseAnnouncement } from "@/lib/server/content";

export async function PATCH(req: Request, ctx: RouteContext<"/api/announcements/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const v = parseAnnouncement(await req.json().catch(() => ({})));
  if ("error" in v) return bad(v.error!);
  await ready();
  await sql()`update announcements set title = ${v.title}, body = ${v.body}, link = ${v.link}, kind = ${v.kind}, pinned = ${v.pinned},
    expires_at = ${v.expires_at} where id = ${Number((await ctx.params).id)}`;
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/announcements/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  await ready();
  await sql()`delete from announcements where id = ${Number((await ctx.params).id)}`;
  return Response.json({ ok: true });
}
