"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { searchStops, type Stop } from "@/lib/data";
import { track } from "@/lib/track";

/** Stop search box. `boxed` is the trip-planner style (icon + small label inside the field). */
export default function StopPicker({ stops, value, onChange, placeholder, label, icon, boxed = false }: {
  stops: Stop[]; value: Stop | null; onChange: (s: Stop | null) => void; placeholder?: string; label: string; icon?: ReactNode; boxed?: boolean;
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
  const input = (
    <input
      className={boxed ? "w-full bg-transparent text-[1rem] text-ink placeholder:text-soft outline-none" : "input"}
      value={q} placeholder={placeholder} aria-label={label}
      onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); if (value) onChange(null); }}
      onFocus={() => setOpen(true)}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { setHi((h) => Math.min(h + 1, results.length - 1)); e.preventDefault(); }
        else if (e.key === "ArrowUp") { setHi((h) => Math.max(h - 1, 0)); e.preventDefault(); }
        else if (e.key === "Enter" && results[hi]) { choose(results[hi]); e.preventDefault(); }
        else if (e.key === "Escape") setOpen(false);
      }}
    />
  );
  return (
    <div ref={box} className="relative">
      {boxed ? (
        <label className={`flex items-center gap-3.5 rounded-xl border bg-white px-4 py-2.5 transition ${open ? "border-blue ring-4 ring-blue-light/60" : "border-line"}`}>
          <span className="text-blue">{icon}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[0.7188rem] font-semibold text-ink">{label}</span>
            {input}
          </span>
        </label>
      ) : (<><span className="label">{label}</span>{input}</>)}
      {open && results.length > 0 && (
        <ul className="absolute z-[1100] mt-1.5 w-full max-h-80 overflow-auto rounded-xl border border-line bg-white p-1 shadow-xl text-sm">
          {results.map((s, i) => (
            <li key={s.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s)}
                className={`w-full rounded-lg text-left px-3 py-2 ${i === hi ? "bg-blue-tint" : "hover:bg-paper"}`}>
                <div className="font-semibold">{s.en} <span className="si font-normal text-muted">{s.si}</span></div>
                <div className="text-xs text-soft">{s.district || "?"} · {s.nRoutes} route{s.nRoutes === 1 ? "" : "s"} · <span className="font-mono">{s.id}</span></div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
