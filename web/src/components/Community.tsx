"use client";
import { useEffect, useState } from "react";
import { STATUSES, VERDICTS, type Status, type Verdict } from "@/lib/review";

type Row = { id: number; verdict: Verdict; note: string | null; status: Status; created_at: string; user_name: string; target_label: string | null };

/** Community contributions already made about one stop or route. */
export default function Community({ type, id }: { type: string; id: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    fetch(`/api/submissions?target_type=${type}&target_id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : { submissions: [] })).then((j) => setRows(j.submissions)).catch(() => setRows([]));
  }, [type, id]);
  if (!rows || !rows.length) return null;
  return (
    <div className="card p-4">
      <h3 className="text-sm font-semibold mb-2">Community notes ({rows.length})</h3>
      <ul className="space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.id} className="border-t border-slate-100 pt-2 first:border-0 first:pt-0">
            <div className="text-xs text-slate-500">{r.user_name} · {new Date(r.created_at).toLocaleDateString()} · {STATUSES[r.status]}</div>
            <div>{VERDICTS[r.verdict]}{r.target_label ? ` — ${r.target_label}` : ""}</div>
            {r.note && <div className="text-slate-600">{r.note}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
