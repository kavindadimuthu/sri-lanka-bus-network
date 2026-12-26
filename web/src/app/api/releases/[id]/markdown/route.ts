import { sql, ready } from "@/lib/server/db";
import type { Credit } from "@/lib/server/content";

/** Credits as Markdown, for the dataset CHANGELOG and GitHub release notes. Hidden profiles are counted, not named. */
export async function GET(_req: Request, ctx: RouteContext<"/api/releases/[id]/markdown">) {
  await ready();
  const [r] = await sql()`select version, released_at, notes, credits from releases where id = ${Number((await ctx.params).id)}`;
  if (!r) return new Response("Not found", { status: 404 });
  const credits = (r.credits || []) as Credit[];
  const named = credits.filter((c) => c.public), hidden = credits.filter((c) => !c.public);
  const fixes = credits.reduce((n, c) => n + c.accepted, 0);
  const lines = [
    `### Community credits (${r.version})`, "",
    `${fixes} accepted report${fixes === 1 ? "" : "s"} from ${credits.length} contributor${credits.length === 1 ? "" : "s"} on Pathfinder LK (https://pathfinder-lk.vercel.app). Thank you:`, "",
    ...named.map((c) => `- ${c.name} (${c.accepted})`),
    ...(hidden.length ? [`- and ${hidden.length} contributor${hidden.length === 1 ? "" : "s"} who prefer not to be named`] : []),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
