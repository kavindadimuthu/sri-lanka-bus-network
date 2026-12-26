import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { sql, ready } from "./db";

export type User = { id: number; email: string; name: string; role: "contributor" | "admin"; photo?: string | null; muted?: boolean };
const COOKIE = "slbn_session";

/** Address of a profile photo; changes with every update so it can be cached forever. */
export function photoUrl(id: number, v: number | null | undefined): string | null {
  return v ? `/api/avatar/${id}?v=${v}` : null;
}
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
    const rows = await sql()<(Omit<User, "photo"> & { avatar_v: number; suspended_at: Date | null; last_seen: Date | null })[]>`
      select id, email, name, role, avatar_v, muted, suspended_at, last_seen from users where id = ${Number(payload.uid)}`;
    const r = rows[0];
    if (!r || r.suspended_at) return null; // suspended accounts lose their session everywhere
    // "last active", written at most every 10 minutes
    if (!r.last_seen || Date.now() - new Date(r.last_seen).getTime() > 600e3) await sql()`update users set last_seen = now() where id = ${r.id}`;
    const { avatar_v, suspended_at: _s, last_seen: _l, ...rest } = r;
    void _s; void _l;
    const u: User = { ...rest, photo: photoUrl(r.id, avatar_v) };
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
