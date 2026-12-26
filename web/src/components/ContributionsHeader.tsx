"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/me";
import { ClipboardCheck, FileText } from "@/components/icons";

/** Title and section tabs shared by /contributions and /contributions/review. */
export default function ContributionsHeader() {
  const path = usePathname();
  const { user } = useMe();
  const review = path.startsWith("/contributions/review");
  const tab = (on: boolean) => `inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-[0.9375rem] font-semibold transition ${on ? "border-blue text-blue" : "border-transparent text-muted hover:text-ink"}`;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Contributions</h1>
        <p className="mt-1.5 text-[0.9375rem] text-muted">{review
          ? "Review community findings. Decisions here don't change the dataset: export them and apply accepted fixes in the next release."
          : "What you've reported about stops and routes, and what the maintainers decided."}</p>
      </div>
      <nav className="flex gap-6 border-b border-line">
        <Link href="/contributions" className={tab(!review)}><FileText size={17} />My contributions</Link>
        {user?.role === "admin" && <Link href="/contributions/review" className={tab(review)}><ClipboardCheck size={17} />Review contributions</Link>}
      </nav>
    </div>
  );
}
