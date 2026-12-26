import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { ensureSpotlight, lastMonth, monthLabel, monthLeaders, notify, withPhotos } from "@/lib/server/community";

/** Contributor of the month: the latest pick, the hall of fame, and (for admins) last month's top five. */
export async function GET() {
  await ready();
  await ensureSpotlight();
  const month = lastMonth();
  const rows = await withPhotos(await sql()`
    select s.month, s.points, s.note, s.chosen_by is not null as chosen, u.id as user_id, u.name
    from spotlight s join users u on u.id = s.user_id where u.public_profile order by s.month desc limit 24`);
  const me = await currentUser();
  const candidates = me?.role === "admin" ? await monthLeaders(month, 5) : undefined;
  return Response.json({
    month, label: monthLabel(month),
    current: rows.find((r) => r.month === month) || null,
    history: rows.map((r) => ({ ...r, label: monthLabel(r.month) })),
    candidates,
  });
}

/** Admin: choose (or replace) a month's contributor, optionally with a note on why. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  const month = String(b.month || lastMonth());
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > lastMonth()) return bad("Choose a month that has ended.");
  const uid = Number(b.user_id);
  const note = String(b.note || "").trim().slice(0, 400) || null;
  await ready();
  const db = sql();
  const [u] = await db`select id, public_profile from users where id = ${uid}`;
  if (!u) return bad("No such contributor.");
  if (!u.public_profile) return bad("That contributor's profile is hidden, so they can't be featured.");
  const [prev] = await db`select user_id from spotlight where month = ${month}`;
  const pts = (await monthLeaders(month, 1000)).find((x) => x.user_id === uid)?.points ?? 0;
  await db`insert into spotlight (month, user_id, points, note, chosen_by) values (${month}, ${uid}, ${pts}, ${note}, ${a.id})
    on conflict (month) do update set user_id = excluded.user_id, points = excluded.points, note = excluded.note, chosen_by = excluded.chosen_by`;
  if (prev?.user_id !== uid) await notify(uid, {
    kind: "spotlight", title: `You're Pathfinder LK's contributor of the month for ${monthLabel(month)}!`,
    body: note || "Thank you! Share your card from your profile.", link: `/u/${uid}`,
  });
  return Response.json({ ok: true });
}
