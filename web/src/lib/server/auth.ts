import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { sql, ready } from "./db";

export type User = { id: number; email: string; name: string; role: "contributor" | "admin" };
const COOKIE = "slbn_session";
const DAYS = 30;

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ characters)");
  return new TextEncoder().encode(s);
}

/** Emails listed in ADMIN_EMAILS (comma separated) are admins. */
export function isAdminEmail(email: string): boolean {
  return (process.env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function startSession(user: User): Promise<void> {
  const token = await new SignJWT({ uid: user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    await ready();
    const rows = await sql()<User[]>`select id, email, name, role from users where id = ${Number(payload.uid)}`;
    const u = rows[0];
    if (!u) return null;
    // ADMIN_EMAILS is the source of truth for admins
    const role = isAdminEmail(u.email) ? "admin" : "contributor";
    if (role !== u.role) await sql()`update users set role = ${role} where id = ${u.id}`;
    return { ...u, role };
  } catch {
    return null;
  }
}

/** Reject cross-site form posts (cookies are SameSite=Lax; this also blocks other origins). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") || req.headers.get("host"));
  } catch {
    return false;
  }
}

export const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });
