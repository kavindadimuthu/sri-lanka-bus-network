import { sql, ready } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { allBadges, ensureSpotlight, userStats, withPhotos } from "@/lib/server/community";

/** Public contributor page data. Hidden profiles are only visible to their owner. */
export async function GET(_req: Request, ctx: RouteContext<"/api/community/user/[id]">) {
  const { id } = await ctx.params;
  const uid = Number(id);
  if (!Number.isInteger(uid)) return Response.json({ error: "Not found." }, { status: 404 });
  await ready();
  await ensureSpotlight().catch(() => {});
  const [stats] = await userStats({ userId: uid });
  const me = await currentUser();
  if (!stats || (!stats.public_profile && me?.id !== uid)) return Response.json({ error: "This profile is not public." }, { status: 404 });
  const db = sql();
  const [recent, comments, rank, badges] = await Promise.all([
    db`select id, target_type, target_id, target_label, verdict, reviewed_at from submissions
       where user_id = ${uid} and status = 'accepted' order by reviewed_at desc nulls last limit 20`,
    db`select count(*)::int as n from comments where user_id = ${uid} and status = 'visible'`,
    stats.points > 0
      ? userStats({ publicOnly: true, limit: 1000 }).then((all) => all.findIndex((u) => u.user_id === uid) + 1 || null)
      : Promise.resolve(null),
    allBadges(stats),
  ]);
  return Response.json({
    user: { id: uid, name: stats.name, joined: stats.joined, public: stats.public_profile, photo: (await withPhotos([{ user_id: uid }], "user_id", me?.id))[0].photo },
    stats, badges, recent, comments: comments[0].n, rank,
  });
}
