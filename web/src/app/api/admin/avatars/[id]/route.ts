import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { notify } from "@/lib/server/community";

/** Admin: {action: "remove"} deletes the photo and tells the person; {action: "dismiss"} clears the reports. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/avatars/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const uid = Number((await ctx.params).id);
  const b = await req.json().catch(() => ({}));
  await ready();
  const db = sql();
  if (b.action === "remove") {
    await db`update users set avatar = null, avatar_type = null, avatar_v = 0 where id = ${uid}`;
    await notify(uid, { kind: "photo", title: "Your profile photo was removed by a moderator", body: "Please choose a photo that follows the community guidelines.", link: "/profile" });
  } else if (b.action !== "dismiss") return bad("Unknown action.");
  await db`delete from avatar_reports where user_id = ${uid}`;
  return Response.json({ ok: true });
}
