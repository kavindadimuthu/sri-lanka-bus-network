import { sql, ready } from "@/lib/server/db";
import { bad, currentUser, sameOrigin } from "@/lib/server/auth";
import { REASONS, STOP_TYPES, TARGETS, VERDICTS } from "@/lib/review";

const txt = (v: unknown, n = 2000) => (v == null || v === "" ? null : String(v).trim().slice(0, n) || null);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const user = await currentUser();
  if (!user) return bad("Log in to contribute.", 401);
  const b = await req.json().catch(() => ({}));
  const target_type = String(b.target_type || "");
  const verdict = String(b.verdict || "");
  if (!(target_type in TARGETS)) return bad("Unknown target.");
  if (!(verdict in VERDICTS)) return bad("Choose what you want to tell us.");
  if (target_type !== "general" && !txt(b.target_id, 80)) return bad("Missing stop or route.");
  const reasons: string[] = Array.isArray(b.reasons) ? b.reasons.map(String).filter((r: string) => r in REASONS).slice(0, 14) : [];
  let lat = b.sug_lat == null || b.sug_lat === "" ? null : Number(b.sug_lat);
  let lon = b.sug_lon == null || b.sug_lon === "" ? null : Number(b.sug_lon);
  if (lat != null || lon != null) {
    if (!(lat! > 5.5 && lat! < 10 && lon! > 79.3 && lon! < 82.2)) return bad("Suggested position must be in Sri Lanka.");
  } else { lat = null; lon = null; }
  const stopType = txt(b.sug_stop_type, 40);
  if (stopType && !STOP_TYPES.includes(stopType)) return bad("Unknown stop type.");
  const sug = { lat, lon, si: txt(b.sug_name_si, 200), en: txt(b.sug_name_en, 200), ta: txt(b.sug_name_ta, 200), type: stopType, same: txt(b.sug_same_as, 40) };
  const note = txt(b.note);
  if (verdict === "suggest" && ![sug.lat, sug.si, sug.en, sug.ta, sug.type, sug.same].some(Boolean) && !note)
    return bad("Add the correct details (position, name, type) or describe them in the note.");
  if ((verdict === "suspect" || verdict === "comment") && !reasons.length && !note) return bad("Pick a reason or write a note.");
  await ready();
  const db = sql();
  const recent = await db`select count(*)::int as n from submissions where user_id = ${user.id} and created_at > now() - interval '1 hour'`;
  if (recent[0].n >= 60) return bad("Too many contributions in the last hour. Please try again later.", 429);
  const snapshot = b.snapshot && typeof b.snapshot === "object" && JSON.stringify(b.snapshot).length <= 4000 ? b.snapshot : null;
  const rows = await db`
    insert into submissions (user_id, dataset_version, target_type, target_id, target_label, verdict, reasons, note,
      sug_lat, sug_lon, sug_name_si, sug_name_en, sug_name_ta, sug_stop_type, sug_same_as, snapshot)
    values (${user.id}, ${txt(b.dataset_version, 40)}, ${target_type}, ${txt(b.target_id, 80)}, ${txt(b.target_label, 300)},
      ${verdict}, ${reasons}, ${note}, ${sug.lat}, ${sug.lon}, ${sug.si}, ${sug.en}, ${sug.ta}, ${sug.type}, ${sug.same},
      ${snapshot ? db.json(snapshot) : null})
    returning id`;
  return Response.json({ id: rows[0].id });
}

/** The signed-in contributor's own submissions, or every submission about one stop/route (?target_type=&target_id=). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  await ready();
  const db = sql();
  const tt = u.searchParams.get("target_type"), tid = u.searchParams.get("target_id");
  if (tt && tid) {
    const rows = await db`
      select s.id, s.verdict, s.reasons, s.note, s.status, s.created_at, s.target_type, s.target_id, s.target_label,
             s.sug_lat, s.sug_lon, s.sug_name_en, s.sug_name_si, u.name as user_name
      from submissions s join users u on u.id = s.user_id
      where s.target_type = ${tt} and s.target_id = ${tid} order by s.created_at desc limit 50`;
    return Response.json({ submissions: rows });
  }
  const user = await currentUser();
  if (!user) return bad("Log in first.", 401);
  const rows = await db`select * from submissions where user_id = ${user.id} order by created_at desc limit 500`;
  return Response.json({ submissions: rows });
}
