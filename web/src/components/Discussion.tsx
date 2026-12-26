"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { Flag, MessageSquarePlus, Trash2 } from "@/components/icons";
import { ago } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";

type C = { id: number; parent_id: number | null; body: string; created_at: string; user_id: number; user_name: string; public_profile: boolean; helpful: number; voted: boolean; reported: boolean; photo?: string | null };

/** Public discussion on a stop or route: tips and questions (corrections go through the report form). */
export default function Discussion({ type, id, label }: { type: "stop" | "route"; id: string; label: string }) {
  const { user } = useMe();
  const [rows, setRows] = useState<C[] | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    fetch(`/api/comments?target_type=${type}&target_id=${encodeURIComponent(id)}`).then((r) => r.json()).then((j) => setRows(j.comments || [])).catch(() => setRows([]));
  }, [type, id]);
  useEffect(() => { load(); }, [load]);

  async function send(body: string, parent: number | null) {
    setErr(""); setBusy(true);
    try {
      await postJSON("/api/comments", { target_type: type, target_id: id, body, parent_id: parent });
      if (parent) { setReply(""); setReplyTo(null); } else setText("");
      load();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function helpful(c: C) {
    try { const r = await postJSON<{ voted: boolean; helpful: number }>(`/api/comments/${c.id}/helpful`, {}); setRows((rs) => rs && rs.map((x) => x.id === c.id ? { ...x, voted: r.voted, helpful: r.helpful } : x)); }
    catch (e) { setErr((e as Error).message); }
  }
  async function report(c: C) {
    const reason = prompt("Why should moderators look at this comment? (spam, rude, wrong information…)");
    if (reason === null) return;
    try { await postJSON(`/api/comments/${c.id}/report`, { reason }); setRows((rs) => rs && rs.map((x) => x.id === c.id ? { ...x, reported: true } : x)); }
    catch (e) { setErr((e as Error).message); }
  }
  async function remove(c: C) {
    if (!confirm("Delete this comment?")) return;
    const r = await fetch(`/api/comments/${c.id}`, { method: "DELETE" });
    if (r.ok) load();
  }

  const top = (rows || []).filter((c) => !c.parent_id).sort((a, b) => b.helpful - a.helpful || +new Date(a.created_at) - +new Date(b.created_at));
  const replies = (pid: number) => (rows || []).filter((c) => c.parent_id === pid);
  const correctionHref = (c: C) => `/contribute?type=${type}&id=${encodeURIComponent(id)}&note=${encodeURIComponent(c.body.slice(0, 500))}`;

  const item = (c: C, isReply = false) => (
    <li key={c.id} id={`comment-${c.id}`} className={`flex gap-3 ${isReply ? "mt-3" : "py-4"}`}>
      <Avatar name={c.user_name} size={isReply ? 28 : 34} photo={c.photo} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-[0.8125rem]">
          {c.public_profile ? <Link href={`/u/${c.user_id}`} className="font-bold hover:text-blue">{c.user_name}</Link> : <b>{c.user_name}</b>}
          <span className="text-soft">{ago(c.created_at)}</span>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-[0.9375rem]">{c.body}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[0.8125rem] font-semibold text-muted">
          <button disabled={!user || user.id === c.user_id} onClick={() => helpful(c)}
            className={`rounded-full border px-2.5 py-0.5 ${c.voted ? "border-blue bg-blue-tint text-blue" : "border-line hover:border-blue/40"} disabled:opacity-60`}>
            👍 Helpful{c.helpful ? ` · ${c.helpful}` : ""}
          </button>
          {user && !isReply && <button onClick={() => { setReplyTo(replyTo === c.id ? null : c.id); setReply(""); }} className="hover:text-ink">Reply</button>}
          {user && user.id === c.user_id && <Link href={correctionHref(c)} className="hover:text-ink">Turn into a correction</Link>}
          {user && user.id !== c.user_id && (c.reported ? <span className="text-soft">Reported</span> : <button onClick={() => report(c)} className="flex items-center gap-1 hover:text-red-700"><Flag size={13} />Report</button>)}
          {user && (user.id === c.user_id || user.role === "admin") && <button onClick={() => remove(c)} className="flex items-center gap-1 hover:text-red-700"><Trash2 size={13} />Delete</button>}
        </div>
        {!isReply && (replies(c.id).length > 0 || replyTo === c.id) && (
          <ul className="mt-1 border-l-2 border-line pl-4">
            {replies(c.id).map((r) => item(r, true))}
            {replyTo === c.id && (
              <li className="mt-3">
                <textarea className="input min-h-20" maxLength={1000} placeholder={`Reply to ${c.user_name}…`} value={reply} onChange={(e) => setReply(e.target.value)} autoFocus />
                <div className="mt-2 flex gap-2"><button className="btn-primary px-3 py-1.5" disabled={busy || reply.trim().length < 2} onClick={() => send(reply, c.id)}>Reply</button><button className="btn-ghost px-3 py-1.5" onClick={() => setReplyTo(null)}>Cancel</button></div>
              </li>
            )}
          </ul>
        )}
      </div>
    </li>
  );

  return (
    <section id="discussion" className="card scroll-mt-24 p-5">
      <h2 className="flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]"><MessageSquarePlus size={18} className="text-blue" />Discussion{rows && rows.length ? <span className="font-normal text-muted">({rows.length})</span> : null}</h2>
      <p className="text-[0.8125rem] text-muted">Tips and questions about {label}: where exactly the bus stops, timings, landmarks. To fix wrong data, use <b>{type === "route" ? "Report an issue" : "Confirm or correct stop"}</b> instead.</p>
      {user ? (
        <div className="mt-3">
          <textarea className="input min-h-24" maxLength={1000} placeholder="Share a tip or ask a question…" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[0.75rem] text-soft">Shown publicly with your name. No links, please. {text.length}/1000</span>
            <button className="btn-primary" disabled={busy || text.trim().length < 2} onClick={() => send(text, null)}>{busy ? "Posting…" : "Post"}</button>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-paper px-4 py-3 text-[0.875rem]"><Link className="font-semibold text-blue" href={`/login?next=${encodeURIComponent(typeof window !== "undefined" ? location.pathname : "/")}`}>Log in</Link> or <Link className="font-semibold text-blue" href="/register">create an account</Link> to join the discussion.</p>
      )}
      {err && <p className="mt-2 rounded-xl bg-red-50 p-2.5 text-[0.875rem] text-red-700">{err}</p>}
      {rows === null ? <p className="mt-4 text-muted">Loading…</p> : top.length === 0 ? <p className="mt-4 text-[0.875rem] text-muted">No comments yet.</p> : <ul className="mt-2 divide-y divide-line">{top.map((c) => item(c))}</ul>}
    </section>
  );
}
