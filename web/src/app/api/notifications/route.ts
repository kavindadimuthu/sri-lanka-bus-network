import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";

export async function GET() {
  const me = await currentUser();
  if (!me) return bad("Log in first.", 401);
  await ready();
  const db = sql();
  const [items, unread] = await Promise.all([
    db`select id, kind, title, body, link, read, created_at from notifications where user_id = ${me.id} order by created_at desc limit 30`,
    db`select count(*)::int as n from notifications where user_id = ${me.id} and not read`,
  ]);
  return Response.json({ items, unread: unread[0].n });
}

/** Mark one notification ({id}) or all of them ({}) as read. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const me = await currentUser();
  if (!me) return bad("Log in first.", 401);
  const b = await req.json().catch(() => ({}));
  await ready();
  if (b.id) await sql()`update notifications set read = true where user_id = ${me.id} and id = ${Number(b.id)}`;
  else await sql()`update notifications set read = true where user_id = ${me.id} and not read`;
  return Response.json({ ok: true });
}
