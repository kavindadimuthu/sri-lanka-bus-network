"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "@/components/icons";
import { ago } from "@/lib/community";
import { postJSON } from "@/lib/me";

type N = { id: number; kind: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string };

/** In-app notifications: decisions on your reports, replies to your comments. */
export default function NotificationBell() {
  const path = usePathname();
  const router = useRouter();
  const [items, setItems] = useState<N[]>([]);
  const [unread, setUnread] = useState(0);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const box = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    fetch("/api/notifications").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) { setItems(j.items); setUnread(j.unread); } }).catch(() => {});
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load, path]);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpenAt(null); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenAt(null); };
    document.addEventListener("mousedown", f); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", f); document.removeEventListener("keydown", k); };
  }, [open]);
  async function openItem(n: N) {
    if (!n.read) { await postJSON("/api/notifications", { id: n.id }).catch(() => {}); load(); }
    setOpenAt(null);
    if (n.link) router.push(n.link);
  }
  return (
    <div ref={box} className="relative">
      <button onClick={() => {
        if (open) { setOpenAt(null); return; }
        setOpenAt(path);
        // Opening the bell marks everything read; the blue dots stay until the next refresh so you can see what was new.
        if (unread > 0) { setUnread(0); postJSON("/api/notifications", {}).catch(() => {}); }
      }} aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`} aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-navtext hover:bg-white/10 hover:text-white">
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-[1.1rem] place-items-center rounded-full bg-mint px-1 text-[0.625rem] font-extrabold text-navy">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2.5 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-[0_12px_32px_#10264733]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <b>Notifications</b>
            {unread > 0 && <button className="text-[0.8125rem] font-semibold text-blue" onClick={async () => { await postJSON("/api/notifications", {}); load(); }}>Mark all read</button>}
          </div>
          {items.length === 0 ? <p className="px-4 py-6 text-center text-[0.875rem] text-muted">No notifications yet. You&apos;ll hear here when your reports are reviewed or someone replies to you.</p> : (
            <ul className="max-h-96 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className={`flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-paper ${n.read ? "" : "bg-blue-tint/40"}`}>
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-blue"}`} />
                    <span className="min-w-0">
                      <span className="block text-[0.875rem] font-semibold">{n.title}</span>
                      {n.body && <span className="block truncate text-[0.8125rem] text-muted">{n.body}</span>}
                      <span className="text-[0.75rem] text-soft">{ago(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[0.8125rem]"><Link href="/contributions" onClick={() => setOpenAt(null)} className="font-semibold text-blue">My contributions</Link></div>
        </div>
      )}
    </div>
  );
}
