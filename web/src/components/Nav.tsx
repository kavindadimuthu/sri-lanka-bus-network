"use client";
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
    <header className="sticky top-0 z-[1000] border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 h-14 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-brand-800">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-white text-lg">🚌</span>
          <span className="hidden sm:inline">Lanka Bus Routes</span>
        </Link>
        <nav className="hidden md:flex items-center gap-1 text-sm">
          {LINKS.map(([h, t]) => (
            <Link key={h} href={h} className={`rounded-lg px-3 py-2 ${active(h) ? "bg-brand-50 text-brand-800 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>{t}</Link>
          ))}
          {user?.role === "admin" && (
            <Link href="/admin" className={`rounded-lg px-3 py-2 ${active("/admin") ? "bg-amber-50 text-amber-800 font-medium" : "text-amber-700 hover:bg-amber-50"}`}>Admin</Link>
          )}
        </nav>
        <div className="ml-auto hidden md:flex items-center gap-2 text-sm">
          {user ? (
            <>
              <Link href="/account" className="text-slate-700 hover:underline">{user.name}</Link>
              <button className="btn-ghost" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">Log in</Link>
              <Link href="/register" className="btn-primary">Contribute</Link>
            </>
          )}
        </div>
        <button className="ml-auto md:hidden btn-ghost" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
      </div>
      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-2 flex flex-col text-sm">
          {LINKS.map(([h, t]) => <Link key={h} href={h} className="py-2">{t}</Link>)}
          {user?.role === "admin" && <Link href="/admin" className="py-2 text-amber-700">Admin</Link>}
          {user ? (
            <>
              <Link href="/account" className="py-2">My contributions ({user.name})</Link>
              <button className="py-2 text-left" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="py-2">Log in</Link>
              <Link href="/register" className="py-2 font-medium text-brand-700">Create an account to contribute</Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}
