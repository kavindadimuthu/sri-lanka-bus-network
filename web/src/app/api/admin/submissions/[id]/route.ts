import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { bad, sameOrigin } from "@/lib/server/auth";
import { STATUSES } from "@/lib/review";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/submissions/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  const status = String(b.status || "");
  if (!(status in STATUSES)) return bad("Unknown status.");
  const note = b.admin_note == null ? null : String(b.admin_note).slice(0, 2000);
  await ready();
  const rows = await sql()`
    update submissions set status = ${status}, admin_note = ${note},
      reviewed_by = ${status === "open" ? null : a.id}, reviewed_at = ${status === "open" ? null : new Date()}
    where id = ${Number(id)} returning id, status`;
  if (!rows.length) return bad("Not found.", 404);
  return Response.json(rows[0]);
}
