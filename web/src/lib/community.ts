"use client";
// Shared helpers for the community page and contributor pages.
import type { Seq, Stop } from "@/lib/data";
import { safeId } from "@/lib/data";

export const BADGES: Record<string, { label: string; hint: string; emoji: string }> = {
  month: { label: "Contributor of the month", hint: "Picked as contributor of the month", emoji: "🌟" },
  first: { label: "First contribution", hint: "Sent a first report", emoji: "🌱" },
  fixes10: { label: "10 accepted", hint: "10 reports accepted", emoji: "🏅" },
  fixes50: { label: "50 accepted", hint: "50 reports accepted", emoji: "🏆" },
  spotter: { label: "Stop spotter", hint: "Confirmed 25 stops or routes", emoji: "📍" },
  route: { label: "Route checker", hint: "Confirmed a whole route", emoji: "🚌" },
  helpful: { label: "Helpful voice", hint: "Comments marked helpful 10 times", emoji: "💬" },
  district: { label: "District expert", hint: "Most checked stops in a district", emoji: "⭐" },
};

export function targetHref(type: string | null, id: string | null): string | null {
  if (!type || !id) return null;
  if (type === "stop") return `/stops/${id}`;
  if (type === "route") return `/routes/${safeId(id)}`;
  if (type === "route_stop") return `/routes/${safeId(id.split("|")[0])}`;
  return null;
}

/** Stop behind a stop or route-stop target. */
export function targetStop(type: string, id: string, stops: Stop[], seq: Seq | null): Stop | undefined {
  if (type === "stop") return stops.find((s) => s.id === id);
  if (type === "route_stop" && seq) {
    const [rid, stage] = id.split("|");
    const r = seq[rid];
    if (!r) return undefined;
    const k = r[1].indexOf(Number(stage));
    return k >= 0 ? stops[r[0][k]] : undefined;
  }
  return undefined;
}

export type Work = { user_id: number; name: string; target_type: string; target_id: string };

/** Top contributor per district (at least 3 checked stops there). */
export function districtExperts(work: Work[], stops: Stop[], seq: Seq | null) {
  const byStop = Object.fromEntries(stops.map((s) => [s.id, s]));
  const counts = new Map<string, Map<number, { name: string; n: Set<string> }>>();
  for (const w of work) {
    const st = w.target_type === "stop" ? byStop[w.target_id] : targetStop(w.target_type, w.target_id, stops, seq);
    if (!st?.district) continue;
    const d = counts.get(st.district) ?? new Map();
    const u = d.get(w.user_id) ?? { name: w.name, n: new Set<string>() };
    u.n.add(st.id); d.set(w.user_id, u); counts.set(st.district, d);
  }
  const out: { district: string; user_id: number; name: string; n: number }[] = [];
  for (const [district, users] of counts) {
    let best: { user_id: number; name: string; n: number } | null = null;
    for (const [user_id, u] of users) if (u.n.size >= 3 && (!best || u.n.size > best.n)) best = { user_id, name: u.name, n: u.n.size };
    if (best) out.push({ district, ...best });
  }
  return out.sort((a, b) => b.n - a.n);
}

export function ago(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
