import { sql, ready } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";

/** A profile photo. Public profiles' photos are cached for a year (the ?v= changes when the photo does). */
export async function GET(_req: Request, ctx: RouteContext<"/api/avatar/[id]">) {
  const uid = Number((await ctx.params).id);
  if (!Number.isInteger(uid)) return new Response("Not found", { status: 404 });
  await ready();
  const [u] = await sql()`select avatar, avatar_type, public_profile from users where id = ${uid} and avatar_v > 0`;
  if (!u?.avatar) return new Response("Not found", { status: 404 });
  if (!u.public_profile && (await currentUser())?.id !== uid) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(u.avatar), {
    headers: {
      "content-type": u.avatar_type || "image/jpeg",
      "cache-control": u.public_profile ? "public, max-age=31536000, immutable" : "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
