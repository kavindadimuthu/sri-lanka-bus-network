"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Container } from "@/components/ui";
import { ago } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";

export type Ann = { id: number; title: string; body: string | null; link: string | null; kind: "info" | "release" | "important"; pinned: boolean; expires_at: string | null; created_at: string };
export const KIND: Record<Ann["kind"], { label: string; cls: string }> = {
  info: { label: "News", cls: "bg-blue-tint text-blue" },
  release: { label: "Release", cls: "bg-emerald-50 text-emerald-800" },
  important: { label: "Important", cls: "bg-amber-50 text-amber-800" },
};

function Form({ initial, onDone }: { initial?: Ann; onDone: () => void }) {
  const [f, setF] = useState({ title: initial?.title || "", body: initial?.body || "", link: initial?.link || "", kind: initial?.kind || "info", pinned: initial?.pinned ?? true, days: initial?.expires_at ? "" : "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="card space-y-3 p-5" onSubmit={async (e) => {
      e.preventDefault(); setErr(""); setBusy(true);
      try { await postJSON(initial ? `/api/announcements/${initial.id}` : "/api/announcements", { ...f, days: f.days ? Number(f.days) : null }, initial ? "PATCH" : "POST"); onDone(); }
      catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    }}>
      <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">{initial ? "Edit announcement" : "New announcement"}</h2>
      <div><label className="label">Title</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={140} required /></div>
      <div><label className="label">Text (optional)</label><textarea className="input min-h-24" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={2000} /></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">Link (optional)</label><input className="input" placeholder="/community/missions or https://…" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></div>
        <div><label className="label">Kind</label><select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Ann["kind"] })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div><label className="label">Show for (days, empty = until removed)</label><input className="input" type="number" min={1} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></div>
      </div>
      <label className="flex items-center gap-2 text-[0.875rem]"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />Pin: show as a banner on the home and community pages</label>
      {err && <p className="rounded-xl bg-red-50 p-2.5 text-[0.875rem] text-red-700">{err}</p>}
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save" : "Publish"}</button><button type="button" className="btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export default function Announcements() {
  const { user } = useMe();
  const admin = user?.role === "admin";
  const [rows, setRows] = useState<Ann[] | null>(null);
  const [editing, setEditing] = useState<Ann | "new" | null>(null);
  const load = useCallback(() => { fetch(`/api/announcements${admin ? "?all=1" : ""}`).then((r) => r.json()).then((j) => setRows(j.announcements || [])); }, [admin]);
  useEffect(() => { load(); }, [load]);
  const expired = (a: Ann) => !!a.expires_at && new Date(a.expires_at) < new Date();
  return (
    <Container className="py-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1"><h1 className="display text-[2.375rem] sm:text-[2.875rem]">Announcements</h1><p className="mt-1.5 text-[0.9375rem] text-muted">News from the Pathfinder LK team: dataset releases, new features and community calls.</p></div>
        {admin && !editing && <button className="btn-primary" onClick={() => setEditing("new")}>New announcement</button>}
      </div>
      {admin && editing && <Form key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? undefined : editing} onDone={() => { setEditing(null); load(); }} />}
      {!rows ? <p className="text-muted">Loading…</p> : rows.length === 0 ? <div className="card p-8 text-center text-muted">No announcements yet.</div> : (
        <ul className="space-y-3">
          {rows.map((a) => (
            <li key={a.id} className={`card p-5 ${expired(a) ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-soft">
                <span className={`rounded-md px-2 py-0.5 font-bold ${KIND[a.kind].cls}`}>{KIND[a.kind].label}</span>
                {a.pinned && <span className="font-semibold text-blue">Pinned</span>}
                <span>{ago(a.created_at)}</span>
                {expired(a) && <span>· expired</span>}
              </div>
              <h2 className="mt-1.5 text-[1.25rem] font-bold tracking-[-0.03em]">{a.title}</h2>
              {a.body && <p className="mt-1 whitespace-pre-wrap text-[0.9375rem] text-muted">{a.body}</p>}
              {a.link && (a.link.startsWith("/") ? <Link href={a.link} className="btn-link mt-2">Open</Link> : <a href={a.link} target="_blank" rel="noreferrer" className="btn-link mt-2">Open</a>)}
              {admin && (
                <div className="mt-3 flex gap-2 border-t border-line pt-3">
                  <button className="btn-ghost px-3 py-1.5" onClick={() => setEditing(a)}>Edit</button>
                  <button className="btn px-3 py-1.5 bg-red-600 text-white hover:bg-red-700" onClick={async () => { if (confirm("Delete this announcement?")) { await fetch(`/api/announcements/${a.id}`, { method: "DELETE" }); load(); } }}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
