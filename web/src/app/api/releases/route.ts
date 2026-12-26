import { sql, ready } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/auth";
import { requireAdmin } from "@/lib/server/admin";
import { notify, withPhotos } from "@/lib/server/community";
import type { Credit } from "@/lib/server/content";


/** Dataset releases with the contributors credited in each. */
export async function GET() {
  await ready();
  const db = sql();
  const [releases, [last]] = await Promise.all([
    db`select id, version, notes, released_at, credits from releases order by released_at desc limit 50`,
    db`select max(released_at) as at from releases`,
  ]);
  // who will be credited in the next release so far
  const pending = await db`
    select u.id as user_id, u.name, u.public_profile as public, count(*)::int as accepted
    from submissions s join users u on u.id = s.user_id
    where s.status = 'accepted' and s.reviewed_at > ${last?.at ?? new Date(0)}
    group by u.id order by accepted desc`;
  const withP = async (cs: Credit[]) => withPhotos(cs as unknown as Record<string, unknown>[]);
  const relP = await Promise.all(releases.map(async (r) => ({ ...r, credits: await withP(r.credits || []) })));
  return Response.json({ releases: relP, pending: await withP(pending as unknown as Credit[]), since: last?.at ?? null });
}

/** Admin: record a release; credits = contributors whose reports were accepted since the previous release. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  const version = String(b.version || "").trim().slice(0, 60);
  if (!/^[\w.\-]{3,}$/.test(version)) return bad("Enter a version like 2026.07.06-r2.");
  const notes = String(b.notes || "").trim().slice(0, 4000) || null;
  await ready();
  const db = sql();
  const [dup] = await db`select 1 from releases where version = ${version}`;
  if (dup) return bad("That version already exists.");
  const [last] = await db`select max(released_at) as at from releases`;
  const credits = await db<Credit[]>`
    select u.id as user_id, u.name, u.public_profile as public, count(*)::int as accepted
    from submissions s join users u on u.id = s.user_id
    where s.status = 'accepted' and s.reviewed_at > ${last?.at ?? new Date(0)}
    group by u.id order by accepted desc`;
  const [row] = await db`insert into releases (version, notes, credits, created_by) values (${version}, ${notes}, ${db.json(credits)}, ${a.id}) returning id`;
  const fixes = credits.reduce((n, c) => n + c.accepted, 0);
  if (b.announce !== false) {
    // with no community fixes to credit, say what changed instead of "0 community fixes"
    const body = fixes
      ? `${fixes} community fix${fixes === 1 ? "" : "es"} from ${credits.length} contributor${credits.length === 1 ? "" : "s"} included. Thank you!`
      : notes || "The new data is on the site and on GitHub.";
    await db`insert into announcements (title, body, link, kind, pinned, expires_at, created_by)
      values (${`Dataset release ${version} is out`}, ${body},
              ${"/community/releases"}, ${"release"}, ${true}, ${new Date(Date.now() + 30 * 86400e3)}, ${a.id})`;
  }
  await Promise.all(credits.map((c) => notify(c.user_id, {
    kind: "credit", title: `You're credited in dataset release ${version}`,
    body: `${c.accepted} of your report${c.accepted === 1 ? "" : "s"} went into this release. Thank you!`, link: "/community/releases",
  }).catch(() => {})));
  return Response.json({ id: row.id, credited: credits.length, fixes });
}
