"use client";
// Which names to show, and in what order, following the user's settings.
import type { Route, Stop } from "@/lib/data";
import type { Settings } from "@/lib/settings";

type N = { text: string; cls: string };

export function stopNames(s: Stop, st: Settings): { primary: N; others: N[] } {
  const all: Record<"en" | "si" | "ta", N | null> = {
    en: { text: s.en, cls: "" },
    si: s.si ? { text: s.si, cls: "si" } : null,
    ta: s.ta ? { text: s.ta, cls: "ta" } : null,
  };
  const primaryKey = all[st.nameFirst] ? st.nameFirst : "en";
  const primary = all[primaryKey]!;
  const others = (["en", "si", "ta"] as const)
    .filter((k) => k !== primaryKey && all[k] && (k === "en" || (k === "si" ? st.showSi : st.showTa)))
    .map((k) => all[k]!);
  return { primary, others };
}

export function routeNames(r: Route, st: Settings): { primary: N; other: N | null } {
  const en = { text: `${r.o} – ${r.d}`, cls: "" };
  const si = r.o_si ? { text: `${r.o_si} – ${r.d_si}`, cls: "si" } : null;
  if (st.nameFirst === "si" && si) return { primary: si, other: en };
  return { primary: en, other: st.showSi ? si : null };
}
