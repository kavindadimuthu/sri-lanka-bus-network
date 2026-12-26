/* Pathfinder LK service worker: lets the installed app work offline.
 *
 * - pages: network first (4 s), then the saved copy; a route or stop page that was never saved
 *   redirects to /offline/route?id=… or /offline/stop?id=…, which render from the saved data files
 * - /data/*: saved copy first, refreshed in the background (stale-while-revalidate)
 * - /_next/static, icons, fonts: saved copy first (file names change with every build)
 * - map style, fonts and tiles (OpenFreeMap): saved copy first, refreshed in the background;
 *   at most MAX_TILES tiles are kept
 * - /api/*, analytics and other sites: never cached
 */
const VERSION = "v2";
const STATIC = `pf-static-${VERSION}`, PAGES = `pf-pages-${VERSION}`, DATA = "pf-data", TILES = "pf-tiles";
const KEEP = [STATIC, PAGES, DATA, TILES];
const MAX_TILES = 2500;
const SHELLS = ["/", "/routes", "/stops", "/settings", "/about", "/privacy", "/offline", "/offline/route", "/offline/stop"];
const DATA_FILES = ["/data/meta.json", "/data/stops.json", "/data/routes.json", "/data/seq.json", "/data/overview.json"];

async function cacheShellsAndAssets() {
  const pages = await caches.open(PAGES), stat = await caches.open(STATIC);
  const assets = new Set(["/icon-192.png", "/icon-512.png", "/logo.png", "/maplibre-gl-worker.mjs"]);
  await Promise.all(SHELLS.map(async (p) => {
    try {
      const r = await fetch(p, { cache: "no-store" });
      if (!r.ok) return;
      const html = await r.clone().text();
      for (const m of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) assets.add(m[1]);
      await pages.put(p, r);
    } catch { /* offline during install: cached later on visit */ }
  }));
  await Promise.all([...assets].map((a) => stat.add(a).catch(() => {})));
  const data = await caches.open(DATA);
  await Promise.all(DATA_FILES.map((d) => data.add(d).catch(() => {})));
}

self.addEventListener("install", (e) => {
  e.waitUntil(cacheShellsAndAssets().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("pf-") && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "refresh-shells") e.waitUntil(cacheShellsAndAssets());
  // pages report the app files they loaded (including ones loaded on demand, like the map code)
  if (e.data && e.data.type === "cache-assets" && Array.isArray(e.data.urls)) {
    e.waitUntil(caches.open(STATIC).then((c) => Promise.all(e.data.urls
      .filter((u) => typeof u === "string" && u.startsWith(self.location.origin + "/_next/static/"))
      .map(async (u) => { if (!(await c.match(u))) await c.add(u).catch(() => {}); }))));
  }
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }

async function trim(name, max) {
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function page(req) {
  const url = new URL(req.url);
  const pages = await caches.open(PAGES);
  try {
    const r = await Promise.race([fetch(req), timeout(4000)]);
    if (r.ok && r.type === "basic") pages.put(url.pathname, r.clone());
    return r;
  } catch {
    const hit = await pages.match(url.pathname, { ignoreSearch: true });
    if (hit) return hit;
    const m = url.pathname.match(/^\/(routes|stops)\/([^/]+)$/);
    if (m) return Response.redirect(new URL(`/offline/${m[1] === "routes" ? "route" : "stop"}?id=${m[2]}`, self.location.origin).href, 302);
    return (await pages.match("/offline")) || new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
  }
}

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}

async function staleWhileRevalidate(req, name, max) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const net = fetch(req).then((r) => {
    if (r.ok) { c.put(req, r.clone()).then(() => max && Math.random() < 0.05 && trim(name, max)); }
    return r;
  }).catch(() => hit);
  return hit || net;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_vercel/") || url.pathname === "/sw.js") return;
    if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return; // Next's client navigation data: let it fail offline
    if (req.mode === "navigate") return e.respondWith(page(req));
    if (url.pathname.startsWith("/data/")) return e.respondWith(staleWhileRevalidate(req, DATA));
    if (url.pathname.startsWith("/_next/static/") || /\.(png|ico|svg|mjs|woff2?)$/.test(url.pathname)) return e.respondWith(cacheFirst(req, STATIC));
    return;
  }
  if (url.hostname === "tiles.openfreemap.org") return e.respondWith(staleWhileRevalidate(req, TILES, MAX_TILES));
});
