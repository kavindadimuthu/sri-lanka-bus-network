import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "";
  const verdict = u.searchParams.get("verdict") || "";
  const target = u.searchParams.get("target_type") || "";
  const q = (u.searchParams.get("q") || "").trim();
  const page = Math.max(0, Number(u.searchParams.get("page") || 0));
  await ready();
  const db = sql();
  const like = `%${q}%`;
  const where = db`
    where (${status} = '' or s.status = ${status})
      and (${verdict} = '' or s.verdict = ${verdict})
      and (${target} = '' or s.target_type = ${target})
      and (${q} = '' or s.target_id ilike ${like} or s.target_label ilike ${like} or s.note ilike ${like} or u.name ilike ${like})`;
  const rows = await db`
    select s.*, u.name as user_name, u.email as user_email, u.trusted as user_trusted, r.name as reviewer_name
    from submissions s join users u on u.id = s.user_id left join users r on r.id = s.reviewed_by
    ${where} order by s.created_at desc limit 50 offset ${page * 50}`;
  const total = await db`select count(*)::int as n from submissions s join users u on u.id = s.user_id ${where}`;
  return Response.json({ submissions: rows, total: total[0].n });
}
