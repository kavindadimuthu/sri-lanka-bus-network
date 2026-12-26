"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { ago, targetHref } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";

type C = { id: number; body: string; status: string; created_at: string; target_type: string; target_id: string; parent_id: number | null;
  user_name: string; user_email: string; open_reports: number; reasons: string | null; helpful: number };

type P = { id: number; name: string; email: string; photo: string; reports: number; reported_at: string | null };

/** Admin: reported profile photos (or all photos); remove one or dismiss its reports. */
function Photos() {
  const [all, setAll] = useState(false);
  const [rows, setRows] = useState<P[] | null>(null);
  const load = useCallback(() => { fetch(`/api/admin/avatars${all ? "?all=1" : ""}`).then((r) => r.json()).then((j) => setRows(j.photos || [])); }, [all]);
  useEffect(() => { load(); }, [load]);
  async function act(p: P, action: "remove" | "dismiss") {
    if (action === "remove" && !confirm(`Remove ${p.name}'s profile photo? They'll be told by a notification.`)) return;
    await postJSON(`/api/admin/avatars/${p.id}`, { action }, "PATCH").catch(() => {});
    load(); window.dispatchEvent(new Event("pf-moderation"));
  }
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-[0.875rem]"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Show all profile photos, not only reported ones</label>
      {!rows ? <p className="text-muted">Loading…</p> : rows.length === 0 ? <div className="card p-8 text-center text-muted">{all ? "No one has a profile photo yet." : "No reported photos. All clear."}</div> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => (
            <li key={p.id} className="card flex items-center gap-3 p-4">
              <a href={p.photo} target="_blank" rel="noreferrer"><Avatar name={p.name} size={64} photo={p.photo} /></a>
              <div className="min-w-0 flex-1">
                <Link href={`/u/${p.id}`} className="block truncate font-semibold text-blue hover:underline">{p.name}</Link>
                <span className="block truncate text-[0.75rem] text-soft">{p.email}</span>
                {p.reports > 0 && <span className="mt-0.5 inline-block rounded-md bg-red-50 px-1.5 text-[0.75rem] font-semibold text-red-700">{p.reports} report{p.reports === 1 ? "" : "s"}{p.reported_at ? ` · ${ago(p.reported_at)}` : ""}</span>}
                <div className="mt-2 flex gap-2">
                  <button className="btn px-3 py-1 text-[0.8125rem] bg-red-600 text-white hover:bg-red-700" onClick={() => act(p, "remove")}>Remove photo</button>
                  {p.reports > 0 && <button className="btn-ghost px-3 py-1 text-[0.8125rem]" onClick={() => act(p, "dismiss")}>Dismiss</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Admin: reported comments first; hide, show, delete or dismiss reports. */
export default function Moderation() {
  const { user, loading } = useMe();
  const [filter, setFilter] = useState<"reported" | "hidden" | "all" | "photos">("reported");
  const [rows, setRows] = useState<C[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    if (filter === "photos") return;
    fetch(`/api/admin/comments?filter=${filter}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setRows(j.comments)));
  }, [filter]);
  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);
  if (loading) return <p className="text-muted">Loading…</p>;
  if (user?.role !== "admin") return <p className="text-muted">Moderation is for admins.</p>;
  async function act(c: C, action: "hide" | "show" | "delete" | "dismiss") {
    if (action === "delete" && !confirm("Delete this comment permanently from the site?")) return;
    try { await postJSON(`/api/admin/comments/${c.id}`, { action }, "PATCH"); load(); window.dispatchEvent(new Event("pf-moderation")); } catch (e) { setErr((e as Error).message); }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([["reported", "Reported"], ["hidden", "Hidden"], ["all", "All comments"], ["photos", "Profile photos"]] as const).map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-3.5 py-1.5 text-[0.8438rem] font-semibold ${filter === k ? "border-blue bg-blue text-white" : "border-line bg-white"}`}>{v}</button>
        ))}
      </div>
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {filter === "photos" ? <Photos /> : !rows ? <p className="text-muted">Loading…</p> : rows.length === 0 ? <div className="card p-8 text-center text-muted">{filter === "reported" ? "No open reports. All clear." : "Nothing here."}</div> : (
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
