"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "@/components/icons";
import type { Ann } from "@/components/Announcements";

/** The newest pinned announcement as a slim, dismissible banner (dismissals remembered in this browser). */
export default function AnnouncementBanner() {
  const [a, setA] = useState<Ann | null>(null);
  useEffect(() => {
    let gone: number[] = [];
    try { gone = JSON.parse(localStorage.getItem("pf_dismissed_ann") || "[]"); } catch { /* ignore */ }
    fetch("/api/announcements").then((r) => r.json()).then((j) => setA((j.announcements || []).find((x: Ann) => x.pinned && !gone.includes(x.id)) || null)).catch(() => {});
  }, []);
  if (!a) return null;
  const dismiss = () => {
    try { const g = JSON.parse(localStorage.getItem("pf_dismissed_ann") || "[]"); localStorage.setItem("pf_dismissed_ann", JSON.stringify([...g, a.id].slice(-50))); } catch { /* ignore */ }
    setA(null);
  };
  const tone = a.kind === "important" ? "border-amber-200 bg-amber-50" : a.kind === "release" ? "border-emerald-200 bg-emerald-50" : "border-blue-light bg-blue-tint";
  return (
    <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${tone}`}>
      <div className="min-w-0 flex-1 text-[0.9062rem]">
        <b>{a.title}</b>{a.body && <span className="text-muted"> · {a.body.length > 160 ? a.body.slice(0, 160) + "…" : a.body}</span>}
        {a.link ? (a.link.startsWith("/") ? <Link href={a.link} className="ml-2 font-semibold text-blue hover:underline">Open</Link> : <a href={a.link} target="_blank" rel="noreferrer" className="ml-2 font-semibold text-blue hover:underline">Open</a>)
          : <Link href="/community/announcements" className="ml-2 font-semibold text-blue hover:underline">More</Link>}
      </div>
      <button aria-label="Dismiss announcement" onClick={dismiss} className="rounded-lg p-1 text-muted hover:bg-white/60 hover:text-ink"><X size={16} /></button>
    </div>
  );
}
