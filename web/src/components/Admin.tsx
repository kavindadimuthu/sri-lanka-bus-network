"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Map, { type MapPoint } from "@/components/Map";
import { safeId } from "@/lib/data";
import { postJSON, useMe } from "@/lib/me";
import { REASONS, STATUSES, TARGETS, VERDICTS, type Status, type Submission } from "@/lib/review";

const STATUS_CLS: Record<string, string> = { open: "bg-slate-100 text-slate-700", accepted: "bg-emerald-100 text-emerald-800", rejected: "bg-red-100 text-red-700", needs_info: "bg-amber-100 text-amber-800" };
type Stats = { byStatus: { status: string; n: number }[]; byVerdict: { verdict: string; n: number }[]; users: number; top: { name: string; n: number }[] };

function targetHref(s: Submission) {
  if (s.target_type === "stop") return `/stops/${s.target_id}`;
  if (s.target_type === "route") return `/routes/${safeId(s.target_id || "")}`;
  if (s.target_type === "route_stop") return `/routes/${safeId((s.target_id || "").split("|")[0])}`;
  return null;
}

export default function Admin() {
  const { user, loading } = useMe();
  const [f, setF] = useState({ status: "open", verdict: "", target_type: "", q: "" });
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ submissions: Submission[]; total: number } | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [sel, setSel] = useState<Submission | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    const q = new URLSearchParams({ ...f, page: String(page) });
    fetch(`/api/admin/submissions?${q}`).then((r) => r.json()).then((j) => { if (j.error) setErr(j.error); else setData(j); });
    fetch("/api/admin/stats").then((r) => r.json()).then((j) => { if (!j.error) setStats(j); });
  }, [f, page]);
  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);

  if (loading) return <div className="p-8 text-slate-500">Loading…</div>;
  if (!user) return <div className="p-8">Please <Link className="underline" href="/login?next=/admin">log in</Link>.</div>;
  if (user.role !== "admin") return <div className="p-8">This page is for admins. Admin accounts are the emails listed in the site&apos;s ADMIN_EMAILS setting.</div>;

  async function decide(status: Status) {
    if (!sel) return;
    setErr("");
    try {
      await postJSON(`/api/admin/submissions/${sel.id}`, { status, admin_note: note }, "PATCH");
      const upd = { ...sel, status, admin_note: note };
      setSel(upd);
      setData((d) => d && { ...d, submissions: d.submissions.map((x) => (x.id === sel.id ? upd : x)) });
      fetch("/api/admin/stats").then((r) => r.json()).then((j) => { if (!j.error) setStats(j); });
    } catch (e) { setErr((e as Error).message); }
  }
  const count = (st: string) => stats?.byStatus.find((x) => x.status === st)?.n || 0;
  const snap = (sel?.snapshot || {}) as Record<string, number | string | undefined>;
  const points: MapPoint[] = [];
  if (sel && typeof snap.lat === "number") points.push({ id: "cur", lat: snap.lat, lon: snap.lon as number, color: "#64748b", radius: 8, label: "current position in dataset" });
  if (sel?.sug_lat != null) points.push({ id: "sug", lat: sel.sug_lat, lon: sel.sug_lon!, color: "#dc2626", radius: 9, ring: true, label: "suggested position" });

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="text-xl font-semibold">Contributions</h1>
          <p className="text-sm text-slate-600">Review community findings. Decisions here don&apos;t change the dataset: export them and apply accepted fixes in the next release.</p>
        </div>
        <div className="flex gap-2">
          <Link className="btn-primary text-xs" href="/admin/insights">Insights</Link>
          <a className="btn-ghost text-xs" href="/api/admin/export?status=accepted">Export accepted (CSV)</a>
          <a className="btn-ghost text-xs" href="/api/admin/export">Export all (CSV)</a>
          <a className="btn-ghost text-xs" href="/api/admin/export?format=json">All (JSON)</a>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        {(Object.keys(STATUSES) as Status[]).map((s) => (
          <button key={s} onClick={() => { setF({ ...f, status: s }); setPage(0); }} className={`card p-3 text-left ${f.status === s ? "border-brand-600" : ""}`}>
            <div className="text-xs text-slate-500">{STATUSES[s]}</div><div className="text-lg font-semibold">{count(s)}</div>
          </button>
        ))}
        <div className="card p-3"><div className="text-xs text-slate-500">Contributors</div><div className="text-lg font-semibold">{stats?.users ?? "–"}</div></div>
      </div>
      <div className="card p-3 grid gap-2 sm:grid-cols-[150px_200px_170px_1fr]">
        <select className="input" value={f.status} onChange={(e) => { setF({ ...f, status: e.target.value }); setPage(0); }}>
          <option value="">Any status</option>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" value={f.verdict} onChange={(e) => { setF({ ...f, verdict: e.target.value }); setPage(0); }}>
          <option value="">Any kind</option>{Object.entries(VERDICTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" value={f.target_type} onChange={(e) => { setF({ ...f, target_type: e.target.value }); setPage(0); }}>
          <option value="">Any target</option>{Object.entries(TARGETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input className="input" placeholder="Search stop/route ID, name, note, contributor…" value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setPage(0); }} />
      </div>
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">{data ? `${data.total} matching` : "Loading…"}</div>
          <ul className="space-y-2">
            {data?.submissions.map((s) => (
              <li key={s.id}>
                <button onClick={() => { setSel(s); setNote(s.admin_note || ""); }} className={`card w-full p-3 text-left text-sm ${sel?.id === s.id ? "border-brand-600 bg-brand-50" : "hover:bg-slate-50"}`}>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">#{s.id}</span>
                    <span className={`chip border-transparent ${STATUS_CLS[s.status]}`}>{STATUSES[s.status]}</span>
                    <span className="text-xs text-slate-500 truncate">{s.user_name} · {new Date(s.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="mt-1 font-medium truncate">{s.target_label || TARGETS[s.target_type]}</div>
                  <div className="text-xs text-slate-600 truncate">{VERDICTS[s.verdict]}{s.reasons?.length ? ` · ${s.reasons.map((r) => REASONS[r] || r).join(", ")}` : ""}</div>
                </button>
              </li>
            ))}
          </ul>
          {data && data.total > 50 && (
            <div className="flex gap-2 text-sm">
              <button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Prev</button>
              <button className="btn-ghost" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage(page + 1)}>Next ›</button>
            </div>
          )}
        </div>
        <div className="lg:sticky lg:top-20 h-fit">
          {!sel ? <div className="card p-6 text-sm text-slate-500">Select a contribution to review it.</div> : (
            <div className="card p-4 space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-500">#{sel.id}</span>
                <span className={`chip border-transparent ${STATUS_CLS[sel.status]}`}>{STATUSES[sel.status]}</span>
                <span className="text-xs text-slate-500">{TARGETS[sel.target_type]} · data version {sel.dataset_version || "?"}</span>
              </div>
              <div>
                <div className="text-base font-semibold">{sel.target_label}</div>
                {targetHref(sel) && <Link className="text-xs text-brand-700 underline" href={targetHref(sel)!} target="_blank">Open on the site ↗</Link>}
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="font-medium">{VERDICTS[sel.verdict]}</div>
                {sel.reasons?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{sel.reasons.map((r) => <span key={r} className="chip border-slate-300 bg-white">{REASONS[r] || r}</span>)}</div>}
                {sel.note && <p className="mt-2 whitespace-pre-wrap">{sel.note}</p>}
                <div className="mt-2 text-xs text-slate-500">by {sel.user_name} ({sel.user_email}) · {new Date(sel.created_at).toLocaleString()}</div>
              </div>
              {(sel.sug_name_en || sel.sug_name_si || sel.sug_name_ta || sel.sug_stop_type || sel.sug_same_as || sel.sug_lat != null) && (
                <table className="w-full text-xs">
                  <thead><tr className="text-left text-slate-500"><th className="py-1">Field</th><th>Now</th><th>Suggested</th></tr></thead>
                  <tbody>
                    {sel.sug_lat != null && <tr className="border-t"><td className="py-1">Position</td><td>{typeof snap.lat === "number" ? `${snap.lat.toFixed(5)}, ${(snap.lon as number).toFixed(5)}` : "–"}</td><td className="text-red-700">{sel.sug_lat.toFixed(5)}, {sel.sug_lon!.toFixed(5)}</td></tr>}
                    {sel.sug_name_en && <tr className="border-t"><td className="py-1">English name</td><td>{String(snap.name_en ?? "")}</td><td className="text-red-700">{sel.sug_name_en}</td></tr>}
                    {sel.sug_name_si && <tr className="border-t"><td className="py-1">Sinhala name</td><td className="si">{String(snap.name_si ?? "")}</td><td className="si text-red-700">{sel.sug_name_si}</td></tr>}
                    {sel.sug_name_ta && <tr className="border-t"><td className="py-1">Tamil name</td><td></td><td className="ta text-red-700">{sel.sug_name_ta}</td></tr>}
                    {sel.sug_stop_type && <tr className="border-t"><td className="py-1">Type</td><td>{String(snap.stop_type ?? "")}</td><td className="text-red-700">{sel.sug_stop_type}</td></tr>}
                    {sel.sug_same_as && <tr className="border-t"><td className="py-1">Same place as</td><td></td><td><Link className="text-red-700 underline" href={`/stops/${sel.sug_same_as}`} target="_blank">{sel.sug_same_as}</Link></td></tr>}
                  </tbody>
                </table>
              )}
              {points.length > 0 && <Map points={points} fitKey={`a${sel.id}`} className="h-64" />}
              <div>
                <label className="label">Note to the contributor / for the release</label>
                <textarea className="input min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Confirmed on Street View; will apply in r2" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => decide("accepted")}>✓ Accept</button>
                <button className="btn bg-amber-500 text-white hover:bg-amber-600" onClick={() => decide("needs_info")}>? Needs info</button>
                <button className="btn bg-red-600 text-white hover:bg-red-700" onClick={() => decide("rejected")}>✕ Reject</button>
                {sel.status !== "open" && <button className="btn-ghost" onClick={() => decide("open")}>Reopen</button>}
              </div>
              {sel.reviewed_at && <div className="text-xs text-slate-500">Decided by {sel.reviewer_name || "admin"} · {new Date(sel.reviewed_at).toLocaleString()}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
