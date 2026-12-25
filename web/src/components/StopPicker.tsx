"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchStops, type Stop } from "@/lib/data";
import { track } from "@/lib/track";

export default function StopPicker({ stops, value, onChange, placeholder, label }: {
  stops: Stop[]; value: Stop | null; onChange: (s: Stop | null) => void; placeholder?: string; label: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const q = text ?? value?.en ?? "";
  const setQ = (v: string | null) => setText(v);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const results = useMemo(() => (open ? searchStops(stops, q, 10) : []), [stops, q, open]);
  // a name people type that matches no stop: a missing stop or spelling (sent after they stop typing)
  useEffect(() => {
    const t = q.trim();
    if (!open || !stops.length || t.length < 3 || results.length) return;
    const h = setTimeout(() => track("stop_query_nomatch", { q: t.toLowerCase(), field: label }), 1500);
    return () => clearTimeout(h);
  }, [q, open, results.length, stops.length, label]);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, []);
  const choose = (s: Stop) => { onChange(s); setQ(null); setOpen(false); };
  return (
    <div ref={box} className="relative">
      <label className="label">{label}</label>
      <input
        className="input" value={q} placeholder={placeholder}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); if (value) onChange(null); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { setHi((h) => Math.min(h + 1, results.length - 1)); e.preventDefault(); }
          else if (e.key === "ArrowUp") { setHi((h) => Math.max(h - 1, 0)); e.preventDefault(); }
          else if (e.key === "Enter" && results[hi]) { choose(results[hi]); e.preventDefault(); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && results.length > 0 && (
        <ul className="absolute z-[1100] mt-1 w-full max-h-80 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg text-sm">
          {results.map((s, i) => (
            <li key={s.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s)}
                className={`w-full text-left px-3 py-2 ${i === hi ? "bg-brand-50" : "hover:bg-slate-50"}`}>
                <div className="font-medium">{s.en} <span className="si text-slate-500 font-normal">{s.si}</span></div>
                <div className="text-xs text-slate-500">{s.district || "?"} · {s.nRoutes} route{s.nRoutes === 1 ? "" : "s"} · {s.id}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
