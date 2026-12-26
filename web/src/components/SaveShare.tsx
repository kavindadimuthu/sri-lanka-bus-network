"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Share2, Star } from "@/components/icons";
import { isSaved, toggleSaved, useSaved, type SavedItem } from "@/lib/settings";

/** Star button: keeps a trip, route or stop in the browser's saved list. */
export function SaveButton({ item, compact = false }: { item: Omit<SavedItem, "at">; compact?: boolean }) {
  const saved = useSaved();
  const on = isSaved(saved, item.kind, item.id);
  return (
    <button onClick={(e) => { e.stopPropagation(); toggleSaved(item); }} aria-pressed={on} aria-label={on ? "Remove from saved" : "Save"}
      className={compact ? `grid h-9 w-9 place-items-center rounded-xl border ${on ? "border-amber-300 bg-amber-50 text-amber-600" : "border-line bg-white text-muted hover:text-ink"}`
        : `btn-ghost ${on ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-50" : ""}`}>
      <Star size={16} fill={on ? "currentColor" : "none"} />{!compact && (on ? "Saved" : "Save")}
    </button>
  );
}

/** Share: the phone's share sheet when there is one, otherwise copy the link or send it on WhatsApp. */
export function ShareButton({ title, path, compact = false }: { title: string; path: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", f); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", f); document.removeEventListener("keydown", k); };
  }, [open]);
  const url = () => `${location.origin}${path}`;
  async function click(e: React.MouseEvent) {
    e.stopPropagation();
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean };
    const data = { title: `${title} · Pathfinder LK`, text: title, url: url() };
    if (nav.share && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
      try { await nav.share(data); return; } catch { /* cancelled: fall back to the menu */ }
    }
    setOpen(!open);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url()); } catch {
      const t = document.createElement("textarea"); t.value = url(); document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    setCopied(true); setTimeout(() => { setCopied(false); setOpen(false); }, 1400);
  }
  return (
    <div ref={box} className="relative">
      <button onClick={click} aria-label="Share" aria-expanded={open}
        className={compact ? "grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-muted hover:text-ink" : "btn-ghost"}>
        <Share2 size={16} />{!compact && "Share"}
      </button>
      {open && (
        <div className="absolute right-0 z-[1200] mt-2 w-60 rounded-2xl border border-line bg-white p-1.5 text-[0.875rem] shadow-[0_12px_32px_#10264733]">
          <button onClick={copy} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-paper"><Copy size={16} className="text-muted" />{copied ? "Link copied" : "Copy link"}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url()}`)}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-paper">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.4 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.8-1.1-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4Z" /></svg>
            Send on WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
