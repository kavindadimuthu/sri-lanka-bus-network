"use client";
// Usage events for the admin Insights page (see /privacy). Events are batched and sent with a random visit code that
// lives in sessionStorage (it ends when the tab is closed). Admins' own visits are not recorded.
import { fetchMe } from "@/lib/me";

export type EventKind = "visit_start" | "page_view" | "trip_search" | "stop_query_nomatch" | "route_view" | "stop_view"
  | "contribute_open" | "contribute_sent";
type Ev = { kind: EventKind; data: Record<string, string | number | boolean | null | undefined>; visit: string; ref?: string; utm?: Record<string, string>; t: number; ago?: number };

const sent = new Set<string>();
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let allowed: boolean | null = null; // null until we know whether the visitor is an admin

function visitId(): { id: string; isNew: boolean } {
  try {
    let id = sessionStorage.getItem("pf_visit");
    if (id) return { id, isNew: false };
    id = (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 36);
    sessionStorage.setItem("pf_visit", id);
    return { id, isNew: true };
  } catch {
    return { id: "nostorage", isNew: false };
  }
}

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length || allowed === null) return;
  const now = Date.now();
  const batch = queue.splice(0, 40).map(({ t, ...e }) => ({ ...e, ago: Math.max(0, now - t) })); // ms since it happened
  if (!allowed) { queue = []; return; }
  const body = JSON.stringify({ events: batch });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
    else fetch("/api/events", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch { /* analytics must never break the page */ }
  if (queue.length) flush();
}

let started = false;
function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  fetchMe().then((u) => { allowed = u?.role !== "admin"; flush(); });
  const bye = () => flush();
  window.addEventListener("pagehide", bye);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
}

export function track(kind: EventKind, data: Ev["data"], onceKey?: string) {
  if (typeof window === "undefined") return;
  const key = onceKey ?? kind + JSON.stringify(data);
  if (kind !== "page_view" && sent.has(key)) return; // once per page load
  sent.add(key);
  start();
  const v = visitId();
  if (v.isNew) {
    const p = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    for (const k of ["source", "medium", "campaign"]) { const x = p.get(`utm_${k}`); if (x) utm[k] = x; }
    queue.push({ kind: "visit_start", data: { path: location.pathname }, visit: v.id, ref: document.referrer || undefined, utm, t: Date.now() });
  }
  queue.push({ kind, data, visit: v.id, t: Date.now() });
  if (queue.length >= 10) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}
