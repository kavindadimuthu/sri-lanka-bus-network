"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/lib/me";
import { safeId } from "@/lib/data";
import { STATUS_CLS } from "@/components/Profile";
import { ChevronRight, MessageSquarePlus } from "@/components/icons";
import { REASONS, STATUSES, TARGETS, VERDICTS, type Status, type Submission } from "@/lib/review";

function targetHref(s: Submission) {
  if (s.target_type === "stop") return `/stops/${s.target_id}`;
  if (s.target_type === "route") return `/routes/${safeId(s.target_id || "")}`;
  if (s.target_type === "route_stop") return `/routes/${safeId((s.target_id || "").split("|")[0])}`;
  return null;
}

export default function MyContributions() {
  const { user, loading } = useMe();
  const [rows, setRows] = useState<Submission[] | null>(null);
  const [filter, setFilter] = useState<Status | "">("");
  useEffect(() => { if (user) fetch("/api/submissions").then((r) => r.json()).then((j) => setRows(j.submissions || [])); }, [user]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { "": rows?.length || 0 };
    rows?.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }, [rows]);
  if (loading) return <p className="text-muted">Loading…</p>;
  if (!user) return <p>Please <Link className="btn-link" href="/login?next=/contributions">log in</Link> to see your contributions.</p>;
  const shown = (rows || []).filter((r) => !filter || r.status === filter);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([["", "All"], ...Object.entries(STATUSES)] as [Status | "", string][]).map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)}
            className={`rounded-full border px-3.5 py-1.5 text-[0.8438rem] font-semibold ${filter === k ? "border-blue bg-blue text-white" : "border-line bg-white text-ink hover:border-blue/40"}`}>
            {v} <span className={filter === k ? "text-white/80" : "text-soft"}>{counts[k] || 0}</span>
          </button>
        ))}
        <Link href="/contribute?type=general" className="btn-ghost ml-auto"><MessageSquarePlus size={16} />Send a general note</Link>
      </div>
      {!rows ? <p className="text-muted">Loading…</p> : shown.length === 0 ? (
        <div className="card p-8 text-center text-[0.9375rem] text-muted">
          {rows.length === 0 ? <>No contributions yet. Open any <Link className="font-semibold text-blue" href="/stops">stop</Link> or <Link className="font-semibold text-blue" href="/routes">route</Link> and use <b>Report an issue</b> or <b>Confirm or correct</b>.</> : "Nothing with this status."}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((s) => {
            const href = targetHref(s);
            return (
              <li key={s.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2 text-[0.7812rem] text-soft">
                  <span className="font-mono">#{s.id}</span><span>{TARGETS[s.target_type]}</span><span>· {new Date(s.created_at).toLocaleString()}</span>
                  <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold ${STATUS_CLS[s.status]}`}>{STATUSES[s.status]}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="flex-1 truncate text-[1rem] font-bold">{s.target_label || TARGETS[s.target_type]}</span>
                  {href && <Link href={href} className="btn-link text-[0.8125rem]">Open<ChevronRight size={14} /></Link>}
                </div>
                <div className="text-[0.875rem] text-muted">{VERDICTS[s.verdict]}{s.reasons?.length ? ` · ${s.reasons.map((r) => REASONS[r] || r).join(", ")}` : ""}</div>
                {s.note && <p className="mt-1.5 text-[0.875rem]">{s.note}</p>}
                {s.admin_note && <div className="mt-2 rounded-xl bg-paper px-3 py-2 text-[0.8438rem]"><b>Maintainer:</b> {s.admin_note}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
