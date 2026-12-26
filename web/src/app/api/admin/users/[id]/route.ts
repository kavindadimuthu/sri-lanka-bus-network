import { sql, ready } from "@/lib/server/db";
import { bad, isAdminEmail, photoUrl, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { allBadges, notify, userStats } from "@/lib/server/community";

/** Admin: one user's overview, reports, comments and the admin actions taken on them. */
export async function GET(_req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const uid = Number((await ctx.params).id);
  await ready();
  const db = sql();
  const [u] = await db`select id, name, email, created_at as joined, last_seen, public_profile, avatar_v, muted, trusted,
    suspended_at, suspend_reason, admin_note from users where id = ${uid}`;
  if (!u) return bad("No such user.", 404);
  const [[stats], submissions, comments, actions, [photoReports], rankAll] = await Promise.all([
    userStats({ userId: uid }),
    db`select id, target_type, target_id, target_label, verdict, status, note, created_at, reviewed_at, admin_note as review_note
       from submissions where user_id = ${uid} order by created_at desc limit 200`,
    db`select id, target_type, target_id, body, status, created_at,
         (select count(*)::int from comment_votes v where v.comment_id = c.id) as helpful,
         (select count(*)::int from comment_reports r where r.comment_id = c.id and not r.resolved) as reports
       from comments c where user_id = ${uid} and status <> 'deleted' order by created_at desc limit 100`,
    db`select a.id, a.action, a.detail, a.created_at, ad.name as admin_name from admin_actions a
       left join users ad on ad.id = a.admin_id where a.user_id = ${uid} order by a.created_at desc limit 100`,
    db`select count(*)::int as n from avatar_reports where user_id = ${uid}`,
    userStats({ publicOnly: true }),
  ]);
  const { avatar_v, ...rest } = u;
  const rank = stats.points > 0 ? rankAll.findIndex((x) => x.user_id === uid) + 1 || null : null;
  return Response.json({
    user: { ...rest, role: isAdminEmail(u.email) ? "admin" : "contributor", photo: photoUrl(uid, avatar_v), photo_reports: photoReports.n },
    stats, badges: await allBadges(stats), rank, submissions, comments, actions,
  });
}

const LABEL: Record<string, string> = {
  suspend: "Suspended", unsuspend: "Unsuspended", mute: "Muted comments", unmute: "Unmuted comments", trust: "Marked trusted",
  untrust: "Removed trusted", note: "Updated note", reset_name: "Reset name", remove_photo: "Removed photo", message: "Sent message",
};

/** Admin actions on a user. Every action is written to the audit log. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const uid = Number((await ctx.params).id);
  const b = await req.json().catch(() => ({}));
  const action = String(b.action || "");
  if (!LABEL[action]) return bad("Unknown action.");
  await ready();
  const db = sql();
  const [u] = await db`select id, name, email from users where id = ${uid}`;
  if (!u) return bad("No such user.", 404);
  const isAdmin = isAdminEmail(u.email);
  if (["suspend", "mute", "reset_name"].includes(action) && (isAdmin || uid === a.id)) return bad("Admins can't be suspended, muted or renamed here.");
  let detail: string | null = null;
  switch (action) {
    case "suspend": {
      detail = String(b.reason || "").trim().slice(0, 300) || null;
      await db`update users set suspended_at = now(), suspend_reason = ${detail} where id = ${uid}`;
      break;
    }
    case "unsuspend": await db`update users set suspended_at = null, suspend_reason = null where id = ${uid}`; break;
    case "mute": await db`update users set muted = true where id = ${uid}`;
      await notify(uid, { kind: "admin", title: "Commenting was turned off for your account", body: String(b.reason || "").trim().slice(0, 300) || "You can still send reports.", link: "/profile" });
      detail = String(b.reason || "").trim().slice(0, 300) || null; break;
    case "unmute": await db`update users set muted = false where id = ${uid}`;
      await notify(uid, { kind: "admin", title: "You can comment again", body: null, link: null }); break;
    case "trust": await db`update users set trusted = true where id = ${uid}`; break;
    case "untrust": await db`update users set trusted = false where id = ${uid}`; break;
    case "note": {
      const note = String(b.note || "").trim().slice(0, 2000);
      await db`update users set admin_note = ${note || null} where id = ${uid}`;
      detail = note ? (note.length > 80 ? note.slice(0, 80) + "…" : note) : "cleared";
      break;
    }
    case "reset_name": {
      const name = `Contributor ${uid}`;
      await db`update users set name = ${name} where id = ${uid}`;
      detail = `${u.name} → ${name}`;
      await notify(uid, { kind: "admin", title: "Your display name was reset by a moderator", body: "Please choose a new name on your profile.", link: "/profile" });
      break;
    }
    case "remove_photo":
      await db`update users set avatar = null, avatar_type = null, avatar_v = 0 where id = ${uid}`;
      await db`delete from avatar_reports where user_id = ${uid}`;
      await notify(uid, { kind: "photo", title: "Your profile photo was removed by a moderator", body: "Please choose a photo that follows the community guidelines.", link: "/profile" });
      break;
    case "message": {
      const title = String(b.title || "").trim().slice(0, 140);
      const body = String(b.body || "").trim().slice(0, 1000);
      if (title.length < 3) return bad("Write a short title for the message.");
      await notify(uid, { kind: "admin", title, body: body || null, link: null });
      detail = title;
      break;
    }
  }
  await db`insert into admin_actions (admin_id, user_id, action, detail) values (${a.id}, ${uid}, ${LABEL[action]}, ${detail})`;
  return Response.json({ ok: true });
}
