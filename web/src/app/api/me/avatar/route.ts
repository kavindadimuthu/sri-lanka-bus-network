import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, photoUrl, sameOrigin } from "@/lib/server/auth";

// Upload or remove your profile photo. The browser crops and shrinks it to 256×256 first;
// the body is the image itself (WebP, JPEG or PNG, at most 200 KB).
const MAX = 200 * 1024;

function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  if (Number(req.headers.get("content-length") || 0) > MAX) return bad("That photo is too large.");
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX) return bad("That photo is too large.");
  const type = sniff(buf);
  if (!type) return bad("Use a JPEG, PNG or WebP image.");
  await ready();
  const db = sql();
  // version = seconds since 2025, so it always grows and fits an integer
  const v = Math.max(1, Math.floor((Date.now() - Date.UTC(2025, 0, 1)) / 1000));
  await db`update users set avatar = ${Buffer.from(buf)}, avatar_type = ${type}, avatar_v = ${v} where id = ${user.id}`;
  await db`delete from avatar_reports where user_id = ${user.id}`;
  return Response.json({ photo: photoUrl(user.id, v) });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  await ready();
  await sql()`update users set avatar = null, avatar_type = null, avatar_v = 0 where id = ${user.id}`;
  return Response.json({ photo: null });
}
