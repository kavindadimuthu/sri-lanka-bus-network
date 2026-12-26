import { sql, ready } from "@/lib/server/db";
import { bad, hashPassword, sameOrigin, startSession, type User } from "@/lib/server/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const b = await req.json().catch(() => ({}));
  if (b.website) return bad("rejected"); // honeypot field, invisible to people
  const email = String(b.email || "").trim().toLowerCase();
  const name = String(b.name || "").trim().slice(0, 60);
  const password = String(b.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return bad("Enter a valid email address.");
  if (name.length < 2) return bad("Enter your name (2+ characters).");
  if (password.length < 8 || password.length > 200) return bad("Password must be at least 8 characters.");
  await ready();
  const db = sql();
  const exists = await db`select 1 from users where email = ${email}`;
  if (exists.length) return bad("An account with this email already exists. Log in instead.", 409);
  const role = "contributor"; // nobody becomes admin by signing up; see `npm run admin`
  const rows = await db<User[]>`
    insert into users (email, name, password_hash, role) values (${email}, ${name}, ${await hashPassword(password)}, ${role})
    returning id, email, name, role`;
  await startSession(rows[0]);
  return Response.json({ user: rows[0] });
}
