"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import Medal from "@/components/Medal";
import { Breadcrumb, Container } from "@/components/ui";
import { ChevronRight } from "@/components/icons";
import { UserFlags, rate } from "@/components/UsersAdmin";
import { BADGES, ago, targetHref } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";
import { STATUSES, TARGETS, VERDICTS, type Target, type Verdict } from "@/lib/review";

type U = { id: number; name: string; email: string; role: "admin" | "contributor"; joined: string; last_seen: string | null; public_profile: boolean;
  photo: string | null; photo_reports: number; muted: boolean; trusted: boolean; suspended_at: string | null; suspend_reason: string | null; admin_note: string | null };
type Sub = { id: number; target_type: Target; target_id: string; target_label: string | null; verdict: Verdict; status: keyof typeof STATUSES;
  note: string | null; created_at: string; reviewed_at: string | null; review_note: string | null };
type Com = { id: number; target_type: string; target_id: string; body: string; status: string; created_at: string; helpful: number; reports: number };
type Act = { id: number; action: string; detail: string | null; created_at: string; admin_name: string | null };
type Api = { user: U; stats: { points: number; fixes: number; flags: number; confirms: number; helpful: number; sent: number };
  badges: { id: string; label: string; hint: string }[]; rank: number | null; submissions: Sub[]; comments: Com[]; actions: Act[] };

const STATUS_CLS: Record<string, string> = { open: "bg-blue-tint text-blue", accepted: "bg-emerald-50 text-emerald-700", rejected: "bg-red-50 text-red-700", needs_info: "bg-amber-50 text-amber-800" };

/** Admin: one user's overview, activity and the actions you can take. */
export default function UserAdmin() {
  const { id } = useParams<{ id: string }>();
  const { user: me, loading } = useMe();
  const [d, setD] = useState<Api | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState<"suspend" | "mute" | "message" | null>(null);
  const [text, setText] = useState({ reason: "", title: "", body: "" });
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState<"reports" | "comments" | "log">("reports");
  const load = useCallback(() => {
    fetch(`/api/admin/users/${id}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setD(j))).catch(() => setErr("Couldn't load this user."));
  }, [id]);
  useEffect(() => { if (me?.role === "admin") load(); }, [me, load]);

  async function act(action: string, extra: Record<string, unknown> = {}, done?: string) {
    setErr(""); setMsg("");
    try { await postJSON(`/api/admin/users/${id}`, { action, ...extra }, "PATCH"); setForm(null); setText({ reason: "", title: "", body: "" }); if (done) setMsg(done); load(); }
    catch (x) { setErr((x as Error).message); }
  }

  if (loading) return <Container className="py-10 text-muted">Loading…</Container>;
  if (me?.role !== "admin") return <Container className="py-10 text-muted">This page is for admins.</Container>;
  if (!d) return <><Breadcrumb items={[["Users", "/admin/users"], [err ? "Not found" : "…", null]]} /><Container className="py-10 text-muted">{err || "Loading…"}</Container></>;
  const u = d.user, s = d.stats;
  const accepted = d.submissions.filter((x) => x.status === "accepted").length, rejected = d.submissions.filter((x) => x.status === "rejected").length;
  const open = d.submissions.filter((x) => x.status === "open" || x.status === "needs_info").length;
  const isAdmin = u.role === "admin", self = u.id === me.id;
  const btn = "btn-ghost px-3 py-1.5 text-[0.8125rem]";
  const r = rate({ accepted, rejected });

  return (
    <>
    <Breadcrumb items={[["Users", "/admin/users"], [u.name, null]]} />
    <Container className="py-6 space-y-4">
      {u.suspended_at && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[0.875rem] text-red-800">
          <b>Suspended {ago(u.suspended_at)}.</b> {u.suspend_reason ? `Reason: ${u.suspend_reason}. ` : ""}They can&apos;t log in, report or comment.
        </div>
      )}
      <section className="card flex flex-wrap items-center gap-5 p-5">
        <Avatar name={u.name} size={76} photo={u.photo} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-[1.75rem] font-extrabold tracking-[-0.04em]">{u.name}</h1><UserFlags u={{ ...u, has_note: !!u.admin_note }} /></div>
          <p className="text-[0.875rem] text-muted">{u.email} · ID {u.id}</p>
          <p className="mt-1 text-[0.8125rem] text-soft">
            Joined {new Date(u.joined).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · Last active {u.last_seen ? ago(u.last_seen) : "never"}
            {d.rank ? ` · #${d.rank} on the leaderboard` : ""}{u.photo_reports ? ` · photo reported ${u.photo_reports}×` : ""}
          </p>
          {d.badges.length > 0 && <div className="mt-2 flex gap-1.5">{d.badges.map((b) => <Medal key={b.id} id={b.id} size={30} title={`${BADGES[b.id]?.label || b.label}: ${b.hint}`} />)}</div>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="rounded-2xl bg-paper px-5 py-2 text-center"><div className="text-[1.75rem] font-extrabold leading-none">{s.points}</div><div className="text-[0.75rem] text-muted">points</div></div>
          {u.public_profile && <Link href={`/u/${u.id}`} className="btn-link text-[0.8125rem]">Public page<ChevronRight size={14} /></Link>}
        </div>
      </section>

      <div className="card grid grid-cols-3 divide-line sm:grid-cols-6 sm:divide-x">
        {[["Reports", d.submissions.length], ["Accepted", accepted], ["Rejected", rejected], ["Open", open], ["Acceptance", r != null ? `${r}%` : "–"], ["Comments", d.comments.length]]
          .map(([k, v]) => <div key={k as string} className="px-4 py-3"><div className="text-[0.75rem] text-muted">{k}</div><div className="text-[1.375rem] font-extrabold">{v}</div></div>)}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
        <section className="card overflow-hidden">
          <div className="flex gap-5 border-b border-line px-5 pt-4">
            {([["reports", `Reports (${d.submissions.length})`], ["comments", `Comments (${d.comments.length})`], ["log", `Admin log (${d.actions.length})`]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 pb-2.5 text-[0.875rem] font-semibold ${tab === k ? "border-blue text-blue" : "border-transparent text-muted hover:text-ink"}`}>{l}</button>
            ))}
          </div>
          {tab === "reports" && (d.submissions.length === 0 ? <p className="p-5 text-muted">No reports yet.</p> : (
            <ul className="divide-y divide-line">
              {d.submissions.map((x) => {
                const href = targetHref(x.target_type, x.target_id);
                return (
                  <li key={x.id} className="px-5 py-3 text-[0.875rem]">
                    <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-soft">
                      <span>#{x.id}</span><span>{TARGETS[x.target_type] || x.target_type}</span><span>{new Date(x.created_at).toLocaleDateString("en-GB")}</span>
                      <span className={`ml-auto rounded-md px-1.5 py-px font-bold ${STATUS_CLS[x.status] || ""}`}>{STATUSES[x.status] || x.status}</span>
                    </div>
                    {href ? <Link href={href} className="font-semibold text-blue hover:underline">{x.target_label || x.target_id}</Link> : <b>{x.target_label || x.target_id || "General note"}</b>}
                    <div className="text-[0.8125rem] text-muted">{VERDICTS[x.verdict] || x.verdict}{x.note ? ` · ${x.note}` : ""}</div>
                    {x.review_note && <div className="mt-1 rounded-lg bg-paper px-2.5 py-1.5 text-[0.8125rem]"><b>Maintainer:</b> {x.review_note}</div>}
                  </li>
                );
              })}
            </ul>
          ))}
          {tab === "comments" && (d.comments.length === 0 ? <p className="p-5 text-muted">No comments.</p> : (
            <ul className="divide-y divide-line">
              {d.comments.map((c) => {
                const href = targetHref(c.target_type, c.target_id);
                return (
                  <li key={c.id} className="px-5 py-3 text-[0.875rem]">
                    <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-soft">
                      {href ? <Link href={href} className="font-semibold text-blue hover:underline">{c.target_type} {c.target_id}</Link> : <span>{c.target_type} {c.target_id}</span>}
                      <span>{ago(c.created_at)}</span>{c.helpful > 0 && <span>👍 {c.helpful}</span>}
                      {c.reports > 0 && <span className="rounded bg-red-50 px-1.5 font-semibold text-red-700">{c.reports} report{c.reports === 1 ? "" : "s"}</span>}
                      {c.status !== "visible" && <span className="rounded bg-paper px-1.5 font-semibold">{c.status}</span>}
                    </div>
                    <p className="whitespace-pre-wrap">{c.body}</p>
                  </li>
                );
              })}
            </ul>
          ))}
          {tab === "log" && (d.actions.length === 0 ? <p className="p-5 text-muted">No admin actions on this user.</p> : (
            <ul className="divide-y divide-line text-[0.875rem]">
              {d.actions.map((a) => (
                <li key={a.id} className="flex flex-wrap gap-x-2 px-5 py-2.5"><b>{a.admin_name || "An admin"}</b><span>{a.action.toLowerCase()}</span>{a.detail && <span className="text-muted">· {a.detail}</span>}<span className="ml-auto text-[0.75rem] text-soft">{ago(a.created_at)}</span></li>
              ))}
            </ul>
          ))}
        </section>

        <aside className="space-y-4">
          <section className="card space-y-3 p-5">
            <h2 className="text-[1.125rem] font-bold tracking-[-0.03em]">Actions</h2>
            {msg && <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[0.8125rem] text-emerald-800">{msg}</p>}
            {err && <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[0.8125rem] text-red-700">{err}</p>}
            <div className="flex flex-wrap gap-2">
              <button className={btn} onClick={() => setForm(form === "message" ? null : "message")}>Send message</button>
              <button className={btn} onClick={() => act(u.trusted ? "untrust" : "trust", {}, u.trusted ? "No longer marked trusted." : "Marked trusted: their reports show a ✓ in Review.")}>{u.trusted ? "Remove trusted" : "Mark trusted"}</button>
              {!isAdmin && !self && <>
                {u.muted ? <button className={btn} onClick={() => act("unmute", {}, "They can comment again.")}>Unmute comments</button>
                  : <button className={btn} onClick={() => setForm(form === "mute" ? null : "mute")}>Mute comments</button>}
                <button className={btn} onClick={() => { if (confirm(`Reset the display name "${u.name}" to "Contributor ${u.id}"?`)) act("reset_name", {}, "Name reset; they were notified."); }}>Reset name</button>
              </>}
              {u.photo && <button className={btn} onClick={() => { if (confirm("Remove this user's profile photo? They'll be notified.")) act("remove_photo", {}, "Photo removed; they were notified."); }}>Remove photo</button>}
              {!isAdmin && !self && (u.suspended_at
                ? <button className="btn px-3 py-1.5 text-[0.8125rem] bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => act("unsuspend", {}, "Suspension lifted.")}>Lift suspension</button>
                : <button className="btn px-3 py-1.5 text-[0.8125rem] bg-red-600 text-white hover:bg-red-700" onClick={() => setForm(form === "suspend" ? null : "suspend")}>Suspend</button>)}
            </div>
            {isAdmin && <p className="text-[0.75rem] text-soft">Admins can&apos;t be suspended, muted or renamed here. Admin roles are managed with the command-line tool (npm run admin).</p>}
            {form === "message" && (
              <form className="space-y-2 rounded-xl bg-paper p-3" onSubmit={(e) => { e.preventDefault(); act("message", { title: text.title, body: text.body }, "Message sent to their notifications."); }}>
                <input className="input" placeholder="Title, e.g. Thanks for the Kandy fixes!" value={text.title} maxLength={140} onChange={(e) => setText({ ...text, title: e.target.value })} required />
                <textarea className="input min-h-20" placeholder="Message (optional)" value={text.body} maxLength={1000} onChange={(e) => setText({ ...text, body: e.target.value })} />
                <button className="btn-primary px-3 py-1.5 text-[0.8125rem]">Send to their bell</button>
              </form>
            )}
            {(form === "suspend" || form === "mute") && (
              <form className="space-y-2 rounded-xl bg-paper p-3" onSubmit={(e) => { e.preventDefault(); act(form, { reason: text.reason }, form === "suspend" ? "Suspended: they're logged out everywhere." : "Comments muted; they were notified."); }}>
                <p className="text-[0.8125rem] text-muted">{form === "suspend" ? "They will be logged out and can't log in, report or comment. The reason is shown when they try to log in." : "They can still send reports but can't comment. The reason is sent to them."}</p>
                <input className="input" placeholder="Reason (recommended)" value={text.reason} maxLength={300} onChange={(e) => setText({ ...text, reason: e.target.value })} />
                <button className={`btn px-3 py-1.5 text-[0.8125rem] text-white ${form === "suspend" ? "bg-red-600 hover:bg-red-700" : "bg-amber-600 hover:bg-amber-700"}`}>{form === "suspend" ? "Suspend account" : "Mute comments"}</button>
              </form>
            )}
          </section>
          <section className="card space-y-2 p-5">
            <h2 className="text-[1.125rem] font-bold tracking-[-0.03em]">Admin note</h2>
            <p className="text-[0.75rem] text-soft">Private: only admins see this.</p>
            <textarea className="input min-h-24" placeholder="e.g. Very reliable for Kandy routes" value={note ?? u.admin_note ?? ""} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
            <button className="btn-primary px-3 py-1.5 text-[0.8125rem]" disabled={note === null || note === (u.admin_note ?? "")} onClick={async () => { await act("note", { note: note ?? "" }, "Note saved."); setNote(null); }}>Save note</button>
          </section>
          <section className="card p-5 text-[0.8125rem] text-muted">
            <h2 className="mb-1 text-[1.125rem] font-bold tracking-[-0.03em] text-ink">Points</h2>
            {s.fixes} accepted correction{s.fixes === 1 ? "" : "s"} · {s.flags} accepted report{s.flags === 1 ? "" : "s"} · {s.confirms} confirmation{s.confirms === 1 ? "" : "s"} · {s.helpful} helpful vote{s.helpful === 1 ? "" : "s"}
            <div className="mt-1">Profile is {u.public_profile ? "public" : "hidden from the community"}.</div>
          </section>
        </aside>
      </div>
    </Container>
    </>
  );
}
