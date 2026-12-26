"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMe, logout } from "@/lib/me";
import Avatar from "@/components/Avatar";
import NotificationBell from "@/components/NotificationBell";
import { promptInstall, usePwa } from "@/lib/pwa";
import { BarChart3, Bus, ChevronDown, ClipboardCheck, Download, FileText, LogOut, MapPin, Route, Settings, User, Users } from "@/components/icons";

const LINKS = [
  { href: "/", label: "Find a path", Icon: Bus },
  { href: "/routes", label: "Routes", Icon: Route },
  { href: "/stops", label: "Stops", Icon: MapPin },
  { href: "/community", label: "Community", Icon: Users },
];

function ProfileMenu() {
  const { user } = useMe();
  const pwa = usePwa();
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path; // closes on navigation
  const [openCount, setOpenCount] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpenAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenAt(null); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);
  useEffect(() => {
    if (user?.role !== "admin") return;
    fetch("/api/me/stats").then((r) => r.json()).then((j) => setOpenCount(j.admin?.open ?? null)).catch(() => {});
  }, [user, path]);
  if (!user) return (
    <div className="flex items-center gap-2">
      <Link href="/settings" aria-label="Settings" title="Settings" className="grid h-10 w-10 place-items-center rounded-xl text-navtext hover:bg-white/10 hover:text-white"><Settings size={19} /></Link>
      <Link href="/login" className="rounded-xl bg-white px-5 py-2.5 text-[0.9375rem] font-semibold text-blue hover:bg-blue-tint">Log in</Link>
    </div>
  );
  const admin = user.role === "admin";
  const item = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.9062rem] text-ink hover:bg-paper";
  return (
    <div className="flex items-center gap-1.5">
    <NotificationBell />
    <div ref={box} className="relative">
      <button onClick={() => setOpenAt(open ? null : path)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu"
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
        <span className="relative">
          <Avatar name={user.name} size={38} ring photo={user.photo} />
          {admin && !!openCount && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-navy bg-mint" />}
        </span>
        <ChevronDown size={16} className={`text-navtext transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2.5 w-72 overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-[0_12px_32px_#10264733]">
          <div className="flex items-center gap-3 border-b border-line bg-paper px-4 py-3.5">
            <Avatar name={user.name} size={44} photo={user.photo} />
            <div className="min-w-0">
              <div className="truncate font-bold">{user.name}</div>
              <div className="truncate text-[0.8125rem] text-muted">{user.email}</div>
              <span className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[0.6875rem] font-bold ${admin ? "bg-navy text-white" : "bg-blue-tint text-blue"}`}>{admin ? "Admin" : "Contributor"}</span>
            </div>
          </div>
          <div className="p-1.5">
            <Link role="menuitem" href="/profile" className={item}><User size={17} className="text-muted" />Profile</Link>
            <Link role="menuitem" href="/contributions" className={item}><FileText size={17} className="text-muted" />My contributions</Link>
            <Link role="menuitem" href="/settings" className={item}><Settings size={17} className="text-muted" />Settings</Link>
            {pwa.canInstall && <button role="menuitem" onClick={() => promptInstall()} className={`${item} w-full text-left`}><Download size={17} className="text-muted" />Install the app</button>}
            {admin && <>
              <div className="mx-3 my-1 border-t border-line" />
              <div className="px-3 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-soft">Admin</div>
              <Link role="menuitem" href="/contributions/review" className={item}>
                <ClipboardCheck size={17} className="text-muted" /><span className="flex-1">Review contributions</span>
                {!!openCount && <span className="rounded-full bg-blue px-2 py-0.5 text-[0.7188rem] font-bold text-white">{openCount}</span>}
              </Link>
              <Link role="menuitem" href="/admin/users" className={item}><Users size={17} className="text-muted" />Users</Link>
              <Link role="menuitem" href="/insights" className={item}><BarChart3 size={17} className="text-muted" />Insights &amp; analytics</Link>
            </>}
            <div className="mx-3 my-1 border-t border-line" />
            <button role="menuitem" onClick={logout} className={`${item} w-full text-left`}><LogOut size={17} className="text-muted" />Log out</button>
          </div>
        </div>
      )}
    </div>
    </div>
  );
}

export default function Nav() {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const pill = (on: boolean) =>
    `inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[0.9375rem] font-semibold transition whitespace-nowrap ${on ? "bg-white/10 text-white ring-1 ring-white/15" : "text-navtext/85 hover:text-white hover:bg-white/5"}`;
  return (
    <header className="sticky top-0 z-[1000] bg-navy text-navtext print:hidden">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 h-[72px] flex items-center gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <Image src="/logo.png" alt="" width={38} height={38} className="rounded-[10px] ring-1 ring-white/15" priority />
          <span className="text-[1.3125rem] font-bold tracking-[-0.03em] text-white">Pathfinder <span className="text-[#9cc3ff]">LK</span></span>
        </Link>
        <nav className="hidden md:flex flex-1 justify-center gap-1">
          {LINKS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={pill(active(href))}><Icon size={17} strokeWidth={2} />{label}</Link>
          ))}
        </nav>
        <div className="ml-auto md:ml-0"><ProfileMenu /></div>
      </div>
      {/* phones: the three sections as a second row */}
      <nav className="md:hidden mx-auto max-w-[1280px] px-4 pb-3 flex gap-1 overflow-x-auto">
        {LINKS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={pill(active(href)) + " text-sm px-3 py-1.5"}><Icon size={15} />{label}</Link>
        ))}
      </nav>
    </header>
  );
}
