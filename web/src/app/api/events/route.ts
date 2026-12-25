import { sql, ready } from "@/lib/server/db";
import { classifySource, parseUA, visitorDay } from "@/lib/server/visit";

// Usage events (see /privacy). Per event: kind, small data, a per-tab visit code from the browser, a daily-changing
// visitor code, country/region/city from Vercel's network headers, browser/OS/device class and the traffic source.
// Never stored: IP address, full user agent, full referrer URL, account.
const KINDS: Record<string, string[]> = {
  visit_start: ["path"],
  page_view: ["path"],
  trip_search: ["from", "to", "direct", "transfer"],
  stop_query_nomatch: ["q", "field"],
  route_view: ["id"],
  stop_view: ["id"],
  contribute_open: ["type", "id"],
  contribute_sent: ["type", "verdict"],
};
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|httpclient|vercel-screenshot/i;
const JOURNEY_DAYS = 90;  // visit-level details are removed after this
const RETAIN_DAYS = 400;  // anonymous counts are deleted after this
const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

type In = { kind?: string; data?: Record<string, unknown>; visit?: string; ref?: string; utm?: Record<string, string>; ago?: number };

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return new Response(null, { status: 204 });
  const b = await req.json().catch(() => null);
  const list: In[] = Array.isArray(b?.events) ? b.events.slice(0, 40) : b ? [b] : [];
  if (!list.length) return new Response(null, { status: 204 });
  const { browser, os, device } = parseUA(ua);
  const h = req.headers;
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const vday = visitorDay(ip, browser);
  const dec = (v: string | null) => { try { return v ? decodeURIComponent(v).slice(0, 60) : null; } catch { return null; } };
  const country = (h.get("x-vercel-ip-country") || "").slice(0, 2) || null;
  const region = dec(h.get("x-vercel-ip-country-region"));
  const city = dec(h.get("x-vercel-ip-city"));
  const ownHost = (h.get("x-forwarded-host") || h.get("host") || "").toLowerCase();
  const rows = [];
  const now = Date.now();
  for (const e of list) {
    const fields = e && typeof e.kind === "string" ? KINDS[e.kind] : undefined;
    if (!fields || typeof e.data !== "object" || !e.data) continue;
    const data: Record<string, string | number | boolean> = {};
    for (const f of fields) {
      const v = e.data[f];
      if (typeof v === "number" && Number.isFinite(v)) data[f] = v;
      else if (typeof v === "boolean") data[f] = v;
      else if (typeof v === "string" && v.trim()) data[f] = v.trim().slice(0, f === "path" ? 120 : 60);
    }
    let refDomain: string | null = null, source: string | null = null, utm = { s: null as string | null, m: null as string | null, c: null as string | null };
    if (e.kind === "visit_start") {
      try { refDomain = e.ref ? new URL(e.ref).hostname.toLowerCase().replace(/^www\./, "").slice(0, 80) : null; } catch { refDomain = null; }
      utm = { s: str(e.utm?.source, 60), m: str(e.utm?.medium, 60), c: str(e.utm?.campaign, 80) };
      source = classifySource(refDomain, utm.s, ownHost.replace(/^www\./, ""));
      if (source === "internal") refDomain = null;
    }
    const ago = typeof e.ago === "number" && Number.isFinite(e.ago) ? Math.min(Math.max(e.ago, 0), 3600e3) : 0;
    rows.push({
      at: new Date(now - ago), kind: e.kind!, data, country, device, region, city, browser, os,
      visit_id: str(e.visit, 40), visitor_day: vday, source, ref_domain: refDomain,
      utm_source: utm.s, utm_medium: utm.m, utm_campaign: utm.c, path: typeof data.path === "string" ? data.path : null,
    });
  }
  if (!rows.length) return new Response(null, { status: 204 });
  try {
    await ready();
    const db = sql();
    await db`insert into events ${db(rows.map((r) => ({ ...r, data: db.json(r.data) })) as never)}`;
    if (Math.random() < 0.01) {
      await db`update events set visit_id = null, visitor_day = null, region = null, city = null, ref_domain = null,
                 utm_campaign = null, path = null where visit_id is not null and at < now() - make_interval(days => ${JOURNEY_DAYS})`;
      await db`delete from events where at < now() - make_interval(days => ${RETAIN_DAYS})`;
    }
  } catch (err) {
    console.error("events insert failed", err);
  }
  return new Response(null, { status: 204 });
}
