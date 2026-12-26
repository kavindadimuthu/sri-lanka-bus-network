"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMe, logout } from "@/lib/me";
import { BarChart3, Bus, LogOut, MapPin, Route, Shield, User } from "@/components/icons";

const LINKS = [
  { href: "/", label: "Find a path", Icon: Bus },
  { href: "/routes", label: "Routes", Icon: Route },
  { href: "/stops", label: "Stops", Icon: MapPin },
];

export default function Nav() {
  const path = usePathname();
  const { user } = useMe();
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menu = menuAt === path;
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const pill = (on: boolean) =>
    `inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[15px] font-semibold transition ${on ? "bg-white/10 text-white ring-1 ring-white/15" : "text-navtext/85 hover:text-white hover:bg-white/5"}`;
  return (
    <header className="sticky top-0 z-[1000] bg-navy text-navtext">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 h-[72px] flex items-center gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <Image src="/logo.png" alt="" width={38} height={38} className="rounded-[10px] ring-1 ring-white/15" priority />
          <span className="text-[21px] font-bold tracking-[-0.03em] text-white">Pathfinder <span className="text-[#9cc3ff]">LK</span></span>
        </Link>
        <nav className="hidden md:flex flex-1 justify-center gap-1">
          {LINKS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={pill(active(href))}><Icon size={17} strokeWidth={2} />{label}</Link>
          ))}
          {user?.role === "admin" && (
            <Link href="/admin" className={pill(active("/admin"))}><Shield size={17} />Admin</Link>
          )}
        </nav>
        <div className="ml-auto md:ml-0 flex items-center gap-2">
          {user ? (
            <div className="relative">
              <button onClick={() => setMenuAt(menu ? null : path)} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-navy hover:bg-blue-tint">
                <User size={16} /><span className="max-w-[9rem] truncate">{user.name}</span>
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-white p-1.5 text-sm text-ink shadow-xl">
                  <Link href="/account" className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-paper"><User size={16} />My contributions</Link>
                  {user.role === "admin" && <>
                    <Link href="/admin" className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-paper"><Shield size={16} />Review contributions</Link>
                    <Link href="/admin/insights" className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-paper"><BarChart3 size={16} />Insights</Link>
                  </>}
                  <button onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-paper"><LogOut size={16} />Log out</button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="rounded-xl bg-white px-5 py-2.5 text-[15px] font-semibold text-blue hover:bg-blue-tint">Log in</Link>
          )}
        </div>
      </div>
      {/* phones: the three sections as a second row */}
      <nav className="md:hidden mx-auto max-w-[1280px] px-4 pb-3 flex gap-1 overflow-x-auto">
        {LINKS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className={pill(active(href)) + " text-sm px-3 py-1.5"}><Icon size={15} />{label}</Link>
        ))}
        {user?.role === "admin" && <Link href="/admin" className={pill(active("/admin")) + " text-sm px-3 py-1.5"}><Shield size={15} />Admin</Link>}
      </nav>
    </header>
  );
}
