import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

export async function GET() {
  await ready(); // every page asks for /api/me, so opening the site prepares a fresh database
  return Response.json({ user: await currentUser() });
}

/** Change your display name. */
export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  const b = await req.json().catch(() => ({}));
  await ready();
  if (typeof b.public_profile === "boolean") {
    await sql()`update users set public_profile = ${b.public_profile} where id = ${user.id}`;
    if (b.name === undefined) return Response.json({ user, public_profile: b.public_profile });
  }
  const name = String(b.name || "").trim().slice(0, 60);
  if (name.length < 2) return bad("Enter your name (2+ characters).");
  await sql()`update users set name = ${name} where id = ${user.id}`;
  return Response.json({ user: { ...user, name } });
}
