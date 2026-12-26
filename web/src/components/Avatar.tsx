"use client";
// Initials avatar with a colour picked from the name (stable for the same name).
const COLORS = ["#1b55b2", "#0f766e", "#7c3aed", "#b45309", "#be185d", "#15803d", "#0369a1", "#9333ea", "#c2410c", "#4338ca"];

export function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export default function Avatar({ name, size = 36, ring = false }: { name: string; size?: number; ring?: boolean }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span aria-hidden className={`inline-grid shrink-0 place-items-center rounded-full font-bold text-white ${ring ? "ring-2 ring-white/70" : ""}`}
      style={{ width: size, height: size, background: COLORS[h % COLORS.length], fontSize: Math.round(size * 0.38) }}>
      {initials(name)}
    </span>
  );
}
