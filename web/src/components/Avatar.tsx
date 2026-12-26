"use client";
import { useState } from "react";
// Profile photo when there is one, otherwise an initials circle with a colour picked from the name.
const COLORS = ["#1b55b2", "#0f766e", "#7c3aed", "#b45309", "#be185d", "#15803d", "#0369a1", "#9333ea", "#c2410c", "#4338ca"];

export function initials(name: string): string {
  // Only words that contain a letter or digit, each started at its first letter (skips brackets, dots, emoji).
  const p = name.trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export default function Avatar({ name, size = 36, ring = false, photo }: { name: string; size?: number; ring?: boolean; photo?: string | null }) {
  const [broken, setBroken] = useState<string | null>(null);
  const cls = `inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-white ${ring ? "ring-2 ring-white/70" : ""}`;
  if (photo && broken !== photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt="" aria-hidden width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(photo)}
        className={`${cls} bg-paper object-cover`} style={{ width: size, height: size }} />
    );
  }
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span aria-hidden className={cls} style={{ width: size, height: size, background: COLORS[h % COLORS.length], fontSize: Math.round(size * 0.38) }}>
      {initials(name)}
    </span>
  );
}
