import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { bad, sameOrigin } from "@/lib/server/auth";

/** Hide, show or delete a comment; any decision closes its open reports. {action: "hide"|"show"|"delete"|"dismiss"} */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/comments/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const cid = Number((await ctx.params).id);
  const action = String((await req.json().catch(() => ({}))).action || "");
  const status = { hide: "hidden", show: "visible", delete: "deleted", dismiss: null }[action as "hide"];
  if (status === undefined) return bad("Unknown action.");
  await ready();
  const db = sql();
  if (status) await db`update comments set status = ${status} where id = ${cid}`;
  await db`update comment_reports set resolved = true where comment_id = ${cid}`;
  return Response.json({ ok: true });
}
