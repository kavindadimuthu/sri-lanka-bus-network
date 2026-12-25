import { sql, ready } from "@/lib/server/db";
import { bad, checkPassword, isAdminEmail, sameOrigin, startSession } from "@/lib/server/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");
  await ready();
  const rows = await sql()<{ id: number; email: string; name: string; role: string; password_hash: string }[]>`
    select id, email, name, role, password_hash from users where email = ${email}`;
  const u = rows[0];
  if (!u || !(await checkPassword(password, u.password_hash))) return bad("Wrong email or password.", 401);
  const user = { id: u.id, email: u.email, name: u.name, role: (isAdminEmail(u.email) ? "admin" : "contributor") as "admin" | "contributor" };
  await startSession(user);
  return Response.json({ user });
}
