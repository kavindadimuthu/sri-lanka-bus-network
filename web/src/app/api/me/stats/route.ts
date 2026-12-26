import { sql, ready } from "@/lib/server/db";
import { bad, currentUser } from "@/lib/server/auth";
import { allBadges, userStats } from "@/lib/server/community";

/** Numbers for the profile page and the header menu. */
export async function GET() {
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  await ready();
  const db = sql();
  const [joined, mine, recent, [points]] = await Promise.all([
    db`select created_at, public_profile from users where id = ${user.id}`,
    db`select status, count(*)::int as n from submissions where user_id = ${user.id} group by status`,
    db`select id, target_type, target_label, verdict, status, admin_note, created_at from submissions
       where user_id = ${user.id} order by created_at desc limit 5`,
    userStats({ userId: user.id }),
  ]);
  const by: Record<string, number> = { open: 0, accepted: 0, rejected: 0, needs_info: 0 };
  for (const r of mine) by[r.status] = r.n;
  let admin = null;
  if (user.role === "admin") {
    const [open, week, contributors] = await Promise.all([
      db`select count(*)::int as n from submissions where status = 'open'`,
      db`select count(*)::int as n from submissions where reviewed_at > now() - interval '7 days'`,
      db`select count(*)::int as n from users`,
    ]);
    admin = { open: open[0].n, decidedThisWeek: week[0].n, contributors: contributors[0].n };
  }
  return Response.json({ joined: joined[0]?.created_at ?? null, public_profile: joined[0]?.public_profile ?? true,
    points: points?.points ?? 0, badges: points ? await allBadges(points) : [], mine: by, total: Object.values(by).reduce((a, b) => a + b, 0), recent, admin });
}
