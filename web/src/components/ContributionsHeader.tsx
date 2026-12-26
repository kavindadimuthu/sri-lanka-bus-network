"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/me";
import { ClipboardCheck, FileText, MessageSquarePlus } from "@/components/icons";
import { useEffect, useState } from "react";

/** Title and section tabs shared by /contributions and /contributions/review. */
export default function ContributionsHeader() {
  const path = usePathname();
  const { user } = useMe();
  const review = path.startsWith("/contributions/review");
  const moderation = path.startsWith("/contributions/moderation");
  const [reported, setReported] = useState(0);
  useEffect(() => {
    const load = () => {
      if (user?.role !== "admin") return;
      Promise.all([
        fetch("/api/admin/comments?filter=reported").then((r) => r.json()).then((j) => j.reported || 0).catch(() => 0),
        fetch("/api/admin/avatars").then((r) => r.json()).then((j) => (j.photos || []).length).catch(() => 0),
      ]).then(([c, ph]) => setReported(c + ph));
    };
    load();
    window.addEventListener("pf-moderation", load);
    return () => window.removeEventListener("pf-moderation", load);
  }, [user, path]);
  const tab = (on: boolean) => `inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-[0.9375rem] font-semibold transition ${on ? "border-blue text-blue" : "border-transparent text-muted hover:text-ink"}`;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Contributions</h1>
        <p className="mt-1.5 text-[0.9375rem] text-muted">{moderation ? "Reported and hidden comments from the stop and route discussions, and reported profile photos." : review
          ? "Review community findings. Decisions here don't change the dataset: export them and apply accepted fixes in the next release."
          : "What you've reported about stops and routes, and what the maintainers decided."}</p>
      </div>
      <nav className="flex gap-6 border-b border-line">
        <Link href="/contributions" className={tab(!review && !moderation)}><FileText size={17} />My contributions</Link>
        {user?.role === "admin" && <Link href="/contributions/review" className={tab(review)}><ClipboardCheck size={17} />Review contributions</Link>}
        {user?.role === "admin" && <Link href="/contributions/moderation" className={tab(moderation)}><MessageSquarePlus size={17} />Comment moderation{reported > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[0.6875rem] font-bold text-white">{reported}</span>}</Link>}
      </nav>
    </div>
  );
}
