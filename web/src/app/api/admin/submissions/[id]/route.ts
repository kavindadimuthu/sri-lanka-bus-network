import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";
import { bad, sameOrigin } from "@/lib/server/auth";
import { STATUSES } from "@/lib/review";
import { notify } from "@/lib/server/community";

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
  if (status !== "open") {
    const [s] = await sql()`select user_id, target_type, target_id, target_label from submissions where id = ${Number(id)}`;
    const word = { accepted: "was accepted", rejected: "was not accepted", needs_info: "needs more information" }[status as "accepted"];
    if (s && s.user_id !== a.id) await notify(s.user_id, {
      kind: "decision", title: `Your report on ${s.target_label || "a stop or route"} ${word}`,
      body: note || null, link: "/contributions",
    }).catch(() => {});
  }
  return Response.json(rows[0]);
}
