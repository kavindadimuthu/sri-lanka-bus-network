import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export async function GET() {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  await ready();
  const db = sql();
  const byStatus = await db`select status, count(*)::int as n from submissions group by status`;
  const byVerdict = await db`select verdict, count(*)::int as n from submissions where status = 'open' group by verdict`;
  const users = await db`select count(*)::int as n from users`;
  const top = await db`
    select u.name, count(*)::int as n from submissions s join users u on u.id = s.user_id
    group by u.name order by n desc limit 10`;
  return Response.json({ byStatus, byVerdict, users: users[0].n, top });
}
