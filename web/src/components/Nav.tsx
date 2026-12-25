"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useMe, logout } from "@/lib/me";

const LINKS = [
  ["/", "Find a bus"],
  ["/routes", "Routes"],
  ["/stops", "Stops"],
  ["/about", "About"],
];

export default function Nav() {
  const path = usePathname();
  const { user } = useMe();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const setOpen = (v: boolean) => setOpenAt(v ? path : null);
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <header className="sticky top-0 z-[1000] bg-brand-900 text-cream shadow-sm">
      <div className="mx-auto max-w-6xl px-4 h-14 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <Image src="/logo.png" alt="" width={34} height={34} className="rounded-lg" priority />
          <span className="text-[17px]">Pathfinder <span className="text-mint">LK</span></span>
        </Link>
        <nav className="hidden md:flex items-center gap-1 text-sm">
          {LINKS.map(([h, t]) => (
            <Link key={h} href={h} className={`rounded-lg px-3 py-2 ${active(h) ? "bg-white/10 text-white font-medium" : "text-cream/75 hover:bg-white/5 hover:text-white"}`}>{t}</Link>
          ))}
          {user?.role === "admin" && (
            <Link href="/admin" className={`rounded-lg px-3 py-2 ${active("/admin") ? "bg-mint/15 text-mint font-medium" : "text-mint/80 hover:bg-white/5"}`}>Admin</Link>
          )}
        </nav>
        <div className="ml-auto hidden md:flex items-center gap-2 text-sm">
          {user ? (
            <>
              <Link href="/account" className="text-cream/90 hover:text-white hover:underline">{user.name}</Link>
              <button className="btn border border-white/25 text-cream hover:bg-white/10" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn border border-white/25 text-cream hover:bg-white/10">Log in</Link>
              <Link href="/register" className="btn bg-mint text-brand-900 hover:bg-mint-dark">Contribute</Link>
            </>
          )}
        </div>
        <button className="ml-auto md:hidden btn border border-white/25 text-cream" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
      </div>
      {open && (
        <div className="md:hidden border-t border-white/10 bg-brand-900 px-4 py-2 flex flex-col text-sm">
          {LINKS.map(([h, t]) => <Link key={h} href={h} className={`py-2 ${active(h) ? "text-mint" : ""}`}>{t}</Link>)}
          {user?.role === "admin" && <Link href="/admin" className="py-2 text-mint">Admin</Link>}
          {user ? (
            <>
              <Link href="/account" className="py-2">My contributions ({user.name})</Link>
              <button className="py-2 text-left" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="py-2">Log in</Link>
              <Link href="/register" className="py-2 font-medium text-mint">Create an account to contribute</Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
