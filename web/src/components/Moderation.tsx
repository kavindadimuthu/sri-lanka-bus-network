"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ago, targetHref } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";

type C = { id: number; body: string; status: string; created_at: string; target_type: string; target_id: string; parent_id: number | null;
  user_name: string; user_email: string; open_reports: number; reasons: string | null; helpful: number };

/** Admin: reported comments first; hide, show, delete or dismiss reports. */
export default function Moderation() {
  const { user, loading } = useMe();
  const [filter, setFilter] = useState<"reported" | "hidden" | "all">("reported");
  const [rows, setRows] = useState<C[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    fetch(`/api/admin/comments?filter=${filter}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setRows(j.comments)));
  }, [filter]);
  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);
  if (loading) return <p className="text-muted">Loading…</p>;
  if (user?.role !== "admin") return <p className="text-muted">Moderation is for admins.</p>;
  async function act(c: C, action: "hide" | "show" | "delete" | "dismiss") {
    if (action === "delete" && !confirm("Delete this comment permanently from the site?")) return;
    try { await postJSON(`/api/admin/comments/${c.id}`, { action }, "PATCH"); load(); } catch (e) { setErr((e as Error).message); }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([["reported", "Reported"], ["hidden", "Hidden"], ["all", "All comments"]] as const).map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-3.5 py-1.5 text-[0.8438rem] font-semibold ${filter === k ? "border-blue bg-blue text-white" : "border-line bg-white"}`}>{v}</button>
        ))}
      </div>
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {!rows ? <p className="text-muted">Loading…</p> : rows.length === 0 ? <div className="card p-8 text-center text-muted">{filter === "reported" ? "No open reports. All clear." : "Nothing here."}</div> : (
        <ul className="space-y-2.5">
          {rows.map((c) => {
            const href = targetHref(c.target_type, c.target_id);
            return (
              <li key={c.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-soft">
                  <span className="font-mono">#{c.id}</span><span>{c.user_name} ({c.user_email})</span><span>· {ago(c.created_at)}</span>
                  {href && <Link href={`${href}#comment-${c.id}`} className="font-semibold text-blue">{c.target_type} {c.target_id}</Link>}
                  <span className={`ml-auto rounded-full px-2 py-0.5 font-semibold ${c.status === "visible" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{c.status}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-[0.9375rem]">{c.body}</p>
                {c.open_reports > 0 && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[0.8125rem] text-amber-900"><b>{c.open_reports} report{c.open_reports > 1 ? "s" : ""}:</b> {c.reasons}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status === "visible" ? <button className="btn-ghost px-3 py-1.5" onClick={() => act(c, "hide")}>Hide</button> : <button className="btn-ghost px-3 py-1.5" onClick={() => act(c, "show")}>Show again</button>}
                  {c.open_reports > 0 && <button className="btn-ghost px-3 py-1.5" onClick={() => act(c, "dismiss")}>Dismiss reports</button>}
                  <button className="btn px-3 py-1.5 bg-red-600 text-white hover:bg-red-700" onClick={() => act(c, "delete")}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
