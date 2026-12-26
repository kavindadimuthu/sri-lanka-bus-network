"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/me";
import { STATUSES, TARGETS, VERDICTS, type Submission } from "@/lib/review";

const STATUS_CLS: Record<string, string> = { open: "bg-blue-tint text-ink", accepted: "bg-emerald-100 text-emerald-800", rejected: "bg-red-100 text-red-700", needs_info: "bg-amber-100 text-amber-800" };

export default function Account() {
  const { user, loading } = useMe();
  const [rows, setRows] = useState<Submission[] | null>(null);
  useEffect(() => { if (user) fetch("/api/submissions").then((r) => r.json()).then((j) => setRows(j.submissions || [])); }, [user]);
  if (loading) return <div className="p-8 text-soft">Loading…</div>;
  if (!user) return <div className="p-8">Please <Link className="underline" href="/login?next=/account">log in</Link>.</div>;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-4">
      <div>
        <h1 className="display text-[34px] sm:text-[40px]">My contributions</h1>
        <p className="text-sm text-muted">{user.name} · {user.email}{user.role === "admin" ? " · admin" : ""}</p>
      </div>
      {!rows ? <div className="text-soft">Loading…</div> : rows.length === 0 ? (
        <div className="card p-6 text-sm text-muted">No contributions yet. Open any <Link className="underline" href="/stops">stop</Link> or <Link className="underline" href="/routes">route</Link> and use its <b>Report an issue</b> or <b>Confirm or correct</b> button, or <Link className="underline" href="/contribute?type=general">send a general note</Link>.</div>
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id} className="card p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-soft">#{s.id}</span>
                <span className={`chip border-transparent ${STATUS_CLS[s.status]}`}>{STATUSES[s.status]}</span>
                <span className="text-xs text-soft">{TARGETS[s.target_type]} · {new Date(s.created_at).toLocaleString()}</span>
              </div>
              <div className="mt-1 font-medium">{s.target_label}</div>
              <div className="text-ink">{VERDICTS[s.verdict]}</div>
              {s.note && <div className="text-muted">{s.note}</div>}
              {s.admin_note && <div className="mt-1 rounded bg-paper p-2 text-xs"><b>Maintainer:</b> {s.admin_note}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
