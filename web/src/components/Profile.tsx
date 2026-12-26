"use client";
import Link from "next/link";
import Medal from "@/components/Medal";
import PhotoEditor from "@/components/PhotoEditor";
import { useEffect, useState } from "react";
import { Container } from "@/components/ui";
import { BarChart3, CalendarDays, ChevronRight, ClipboardCheck, FileText, KeyRound, Settings } from "@/components/icons";
import { fetchMe, postJSON, useMe } from "@/lib/me";
import { BADGES } from "@/lib/community";
import { STATUSES, TARGETS, VERDICTS, type Status, type Target, type Verdict } from "@/lib/review";

type Stats = {
  joined: string | null; mine: Record<Status, number>; total: number;
  recent: { id: number; target_type: Target; target_label: string | null; verdict: Verdict; status: Status; admin_note: string | null; created_at: string }[];
  admin: { open: number; decidedThisWeek: number; contributors: number } | null;
  public_profile: boolean; points: number; badges: { id: string; label: string; hint: string }[];
};

function VisibilitySwitch({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center justify-between gap-4">
      <div><div className="text-[0.9375rem] font-semibold">Show me in the community</div><div className="text-[0.8125rem] text-muted">On the community wall, leaderboard and your public page. Comments always show your name.</div></div>
      <button role="switch" aria-checked={on} aria-label="Show me in the community" disabled={busy}
        onClick={async () => { setBusy(true); try { await postJSON("/api/me", { public_profile: !on }, "PATCH"); setOn(!on); } finally { setBusy(false); } }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-blue" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
      </button>
    </div>
  );
}
export const STATUS_CLS: Record<Status, string> = {
  open: "bg-slate-100 text-slate-700", accepted: "bg-emerald-50 text-emerald-800", rejected: "bg-red-50 text-red-700", needs_info: "bg-amber-50 text-amber-800",
};

function NameForm({ name }: { name: string }) {
  const [v, setV] = useState(name);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setMsg(null);
      try { await postJSON("/api/me", { name: v }, "PATCH"); await fetchMe(true); setMsg({ ok: true, t: "Name saved." }); }
      catch (err) { setMsg({ ok: false, t: (err as Error).message }); } finally { setBusy(false); }
    }}>
      <div><label className="label">Display name</label><input className="input" value={v} onChange={(e) => setV(e.target.value)} maxLength={60} required /></div>
      <p className="text-[0.7812rem] text-soft">Shown with your contributions on stop and route pages.</p>
      {msg && <p className={`text-[0.8125rem] ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.t}</p>}
      <button className="btn-primary" disabled={busy || v.trim() === name}>{busy ? "Saving…" : "Save name"}</button>
    </form>
  );
}

function PasswordForm() {
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setMsg(null);
      if (f.next !== f.again) { setMsg({ ok: false, t: "The new passwords don't match." }); return; }
      setBusy(true);
      try { await postJSON("/api/me/password", { current: f.current, next: f.next }); setF({ current: "", next: "", again: "" }); setMsg({ ok: true, t: "Password changed." }); }
      catch (err) { setMsg({ ok: false, t: (err as Error).message }); } finally { setBusy(false); }
    }}>
      <div><label className="label">Current password</label><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">New password (8+ characters)</label><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required /></div>
        <div><label className="label">Repeat new password</label><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} required /></div>
      </div>
      {msg && <p className={`text-[0.8125rem] ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.t}</p>}
      <button className="btn-primary" disabled={busy}>{busy ? "Changing…" : "Change password"}</button>
    </form>
  );
}

export default function Profile() {
  const { user, loading } = useMe();
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { if (user) fetch("/api/me/stats").then((r) => r.json()).then((j) => { if (!j.error) setS(j); }); }, [user]);
  if (loading) return <Container className="py-10 text-muted">Loading…</Container>;
  if (!user) return <Container className="py-10">Please <Link className="btn-link" href="/login?next=/profile">log in</Link>.</Container>;
  const admin = user.role === "admin";
  const decided = s ? s.mine.accepted + s.mine.rejected : 0;
  const rate = s && decided ? Math.round((100 * s.mine.accepted) / decided) : null;
  return (
    <Container className="py-6 space-y-4">
      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-r from-[#15326a] via-[#183d80] to-[#2059b8] px-6 py-7 sm:px-8 text-white">
        <div className="flex flex-wrap items-center gap-5">
          <PhotoEditor name={user.name} photo={user.photo} />
          <div className="flex-1 min-w-0">
            <h1 className="text-[2rem] sm:text-[2.5rem] font-extrabold tracking-[-0.05em] leading-tight">{user.name}</h1>
            <p className="text-[0.9375rem] text-[#dbe8ff]">{user.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem]">
              <span className={`rounded-md px-2 py-0.5 font-bold ${admin ? "bg-white text-navy" : "bg-white/15 text-white"}`}>{admin ? "Admin" : "Contributor"}</span>
              {s?.joined && <span className="flex items-center gap-1.5 text-[#dbe8ff]"><CalendarDays size={14} />Member since {new Date(s.joined).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>}
            </div>
          </div>
        </div>
      </section>

      <div className="card grid grid-cols-2 sm:grid-cols-6 divide-line sm:divide-x">
        {[["Points", s?.points], ["Contributions", s?.total], ["Accepted", s?.mine.accepted], ["Waiting", s ? s.mine.open + s.mine.needs_info : undefined], ["Rejected", s?.mine.rejected], ["Acceptance rate", rate != null ? `${rate}%` : "–"]]
          .map(([k, v]) => <div key={k as string} className="px-4 py-3"><div className="text-[0.7812rem] text-muted">{k}</div><div className="text-[1.5rem] font-extrabold tracking-[-0.03em]">{v ?? "…"}</div></div>)}
      </div>

      {admin && s?.admin && (
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Admin</h2><p className="text-[0.8125rem] text-muted">Review community findings and follow how the site is used.</p></div>
            <div className="flex flex-wrap gap-2">
              <Link href="/contributions/review" className="btn-primary"><ClipboardCheck size={16} />Review contributions</Link>
              <Link href="/insights" className="btn-ghost"><BarChart3 size={16} />Insights &amp; analytics</Link>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[["Waiting for review", s.admin.open], ["Decided this week", s.admin.decidedThisWeek], ["Contributors", s.admin.contributors]]
              .map(([k, v]) => <div key={k as string} className="rounded-xl bg-paper px-3 py-2.5"><div className="text-[0.75rem] text-muted">{k}</div><div className="text-[1.25rem] font-extrabold">{v}</div></div>)}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            <h2 className="flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]"><FileText size={18} className="text-blue" />Recent contributions</h2>
            <Link href="/contributions" className="btn-link">View all<ChevronRight size={15} /></Link>
          </div>
          {!s ? <p className="px-5 pb-5 text-muted">Loading…</p> : s.recent.length === 0 ? (
            <p className="px-5 pb-5 text-[0.9062rem] text-muted">Nothing yet. Open any <Link className="font-semibold text-blue" href="/stops">stop</Link> or <Link className="font-semibold text-blue" href="/routes">route</Link> and use <b>Report an issue</b> or <b>Confirm or correct</b>.</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {s.recent.map((r) => (
                <li key={r.id} className="px-5 py-3">
                  <div className="flex items-center gap-2 text-[0.75rem] text-soft"><span className="font-mono">#{r.id}</span>{TARGETS[r.target_type]} · {new Date(r.created_at).toLocaleDateString()}
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-[0.7188rem] font-semibold ${STATUS_CLS[r.status]}`}>{STATUSES[r.status]}</span></div>
                  <div className="mt-0.5 truncate font-semibold">{r.target_label || TARGETS[r.target_type]}</div>
                  <div className="text-[0.8125rem] text-muted">{VERDICTS[r.verdict]}</div>
                  {r.admin_note && <div className="mt-1 rounded-lg bg-paper px-2.5 py-1.5 text-[0.7812rem]"><b>Maintainer:</b> {r.admin_note}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-4">
          <div className="card p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]">Community</h2>
            {s && <VisibilitySwitch initial={s.public_profile} />}
            {s && s.badges.length > 0 && <div className="flex flex-wrap gap-3">{s.badges.map((b) => (
              <span key={b.id} title={b.hint} className="flex w-[4.75rem] flex-col items-center text-center"><Medal id={b.id} size={56} /><span className="mt-1 text-[0.6875rem] font-semibold leading-tight">{BADGES[b.id]?.label || b.label}</span></span>
            ))}</div>}
            <Link href={`/u/${user.id}`} className="btn-link text-[0.875rem]">View your public page and share your card<ChevronRight size={14} /></Link>
          </div>
          <div className="card p-5"><h2 className="mb-3 flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]"><Settings size={18} className="text-blue" />Account</h2><NameForm key={user.name} name={user.name} />
            <p className="mt-4 border-t border-line pt-3 text-[0.7812rem] text-soft">Email: {user.email}. To change your email, open an issue on the project&apos;s GitHub page.</p></div>
          <div className="card p-5"><h2 className="mb-3 flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]"><KeyRound size={18} className="text-blue" />Password</h2><PasswordForm /></div>
        </section>
      </div>
    </Container>
  );
}
