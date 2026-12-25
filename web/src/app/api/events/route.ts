import { sql, ready } from "@/lib/server/db";

// Anonymous usage events (see /privacy). Stores the event, the visitor's country code (from Vercel's edge header)
// and device type; never the IP address, user agent string or any account.
const KINDS: Record<string, string[]> = {
  trip_search: ["from", "to", "direct", "transfer"],
  stop_query_nomatch: ["q", "field"],
  route_view: ["id"],
  stop_view: ["id"],
  contribute_open: ["type", "id"],
};
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|httpclient/i;
const RETAIN_DAYS = 400;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return new Response(null, { status: 204 });
  const b = await req.json().catch(() => null);
  const fields = b && KINDS[b.kind];
  if (!fields || typeof b.data !== "object" || !b.data) return new Response(null, { status: 204 });
  const data: Record<string, string | number | boolean> = {};
  for (const f of fields) {
    const v = b.data[f];
    if (typeof v === "number" && Number.isFinite(v)) data[f] = v;
    else if (typeof v === "boolean") data[f] = v;
    else if (typeof v === "string" && v.trim()) data[f] = v.trim().slice(0, 60);
  }
  const country = (req.headers.get("x-vercel-ip-country") || "").slice(0, 2) || null;
  const device = /mobile|android|iphone|ipad/i.test(ua) ? "mobile" : "desktop";
  try {
    await ready();
    const db = sql();
    await db`insert into events (kind, data, country, device) values (${b.kind}, ${db.json(data)}, ${country}, ${device})`;
    if (Math.random() < 0.01) await db`delete from events where at < now() - make_interval(days => ${RETAIN_DAYS})`;
  } catch { /* never fail the page */ }
  return new Response(null, { status: 204 });
}
