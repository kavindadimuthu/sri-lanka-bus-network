import "server-only";
import { currentUser, type User } from "./auth";

export async function requireAdmin(): Promise<User | Response> {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Log in first." }, { status: 401 });
  if (u.role !== "admin") return Response.json({ error: "Admins only." }, { status: 403 });
  return u;
}
