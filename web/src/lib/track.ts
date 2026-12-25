"use client";
// Anonymous usage events for the admin Insights page: what was searched, what was viewed, what failed.
// No cookies, no identifiers; see /privacy.
export type EventKind = "trip_search" | "stop_query_nomatch" | "route_view" | "stop_view" | "contribute_open";

const sent = new Set<string>();

export function track(kind: EventKind, data: Record<string, string | number | boolean | null | undefined>, onceKey?: string) {
  if (typeof window === "undefined") return;
  const key = onceKey ?? kind + JSON.stringify(data);
  if (sent.has(key)) return; // once per page load
  sent.add(key);
  const body = JSON.stringify({ kind, data });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
    else fetch("/api/events", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch { /* analytics must never break the page */ }
}
