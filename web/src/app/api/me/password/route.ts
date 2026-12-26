import { sql, ready } from "@/lib/server/db";
import { bad, checkPassword, currentUser, hashPassword, sameOrigin } from "@/lib/server/auth";

/** Change your password; the current one must be given. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  const b = await req.json().catch(() => ({}));
  const current = String(b.current || ""), next = String(b.next || "");
  if (next.length < 8 || next.length > 200) return bad("The new password must be at least 8 characters.");
  await ready();
  const db = sql();
  const rows = await db<{ password_hash: string }[]>`select password_hash from users where id = ${user.id}`;
  if (!rows[0] || !(await checkPassword(current, rows[0].password_hash))) return bad("Your current password is not correct.", 400);
  await db`update users set password_hash = ${await hashPassword(next)} where id = ${user.id}`;
  return Response.json({ ok: true });
}
