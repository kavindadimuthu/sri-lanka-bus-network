"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { postJSON, useMe } from "@/lib/me";

type Pick = { month: string; label?: string; points: number; note: string | null; chosen: boolean; user_id: number; name: string; photo?: string | null };
type Api = { month: string; label: string; current: Pick | null; history: (Pick & { label: string })[]; candidates?: { user_id: number; name: string; points: number }[] };

/** Contributor of the month on the community page, with the hall of fame and an admin picker. */
export default function Spotlight() {
  const { user } = useMe();
  const [d, setD] = useState<Api | null>(null);
  const [pick, setPick] = useState<{ user_id: string; note: string } | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => { fetch("/api/community/spotlight").then((r) => r.json()).then(setD).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load, user?.role]);
  if (!d) return null;
  const c = d.current;
  const past = d.history.filter((h) => h.month !== d.month);
  const admin = user?.role === "admin";
  if (!c && !past.length && !admin) return null;
  return (
    <section className="card overflow-hidden">
      {c ? (
        <div className="flex flex-wrap items-center gap-5 bg-gradient-to-r from-amber-50 via-white to-white p-5">
          <div className="relative"><Avatar name={c.name} size={72} photo={c.photo} /><span className="absolute -bottom-1 -right-1 text-[1.6rem]">🌟</span></div>
          <div className="min-w-0 flex-1">
            <div className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-amber-700">Contributor of the month · {d.label}</div>
            <Link href={`/u/${c.user_id}`} className="text-[1.625rem] font-extrabold tracking-[-0.04em] hover:text-blue">{c.name}</Link>
            <p className="text-[0.875rem] text-muted">{c.note || `${c.points} points earned in ${d.label}. Thank you for making the map better for everyone!`}</p>
          </div>
          <Link href={`/u/${c.user_id}`} className="btn-ghost">See their work</Link>
        </div>
      ) : (
        <div className="p-5">
          <div className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-amber-700">Contributor of the month · {d.label}</div>
          <p className="mt-1 text-[0.9375rem] text-muted">Nobody earned points in {d.label}. The person with the most points this month will be featured here next month.</p>
        </div>
      )}
      {past.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-[0.8125rem]">
          <span className="font-semibold text-muted">Hall of fame</span>
          {past.slice(0, 8).map((h) => (
            <Link key={h.month} href={`/u/${h.user_id}`} className="flex items-center gap-1.5 rounded-full bg-paper py-0.5 pl-0.5 pr-2.5 hover:bg-blue-tint">
              <Avatar name={h.name} size={20} photo={h.photo} /><b>{h.name}</b><span className="text-soft">{h.label}</span>
            </Link>
          ))}
        </div>
      )}
      {admin && (
        <div className="border-t border-line bg-paper/60 px-5 py-3">
          {!pick ? (
            <button className="btn-link text-[0.8125rem]" onClick={() => setPick({ user_id: String(c?.user_id ?? d.candidates?.[0]?.user_id ?? ""), note: c?.note ?? "" })}>
              {c ? `Change ${d.label}'s pick` : `Choose ${d.label}'s contributor`} (admin)
            </button>
          ) : (
            <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
              e.preventDefault(); setErr("");
              try { await postJSON("/api/community/spotlight", { month: d.month, user_id: Number(pick.user_id), note: pick.note }); setPick(null); load(); }
              catch (x) { setErr((x as Error).message); }
            }}>
              <div><label className="label">Top in {d.label}</label>
                <select className="input" value={pick.user_id} onChange={(e) => setPick({ ...pick, user_id: e.target.value })} required>
                  <option value="">Choose…</option>
                  {(d.candidates || []).map((x) => <option key={x.user_id} value={x.user_id}>{x.name} · {x.points} pts</option>)}
                </select></div>
              <div className="min-w-[16rem] flex-1"><label className="label">Why (shown publicly, optional)</label>
                <input className="input" value={pick.note} maxLength={400} onChange={(e) => setPick({ ...pick, note: e.target.value })} placeholder="Checked every stop on the Galle Road routes" /></div>
              <button className="btn-primary">Save</button>
              <button type="button" className="btn-ghost" onClick={() => setPick(null)}>Cancel</button>
              {err && <p className="w-full text-[0.8125rem] text-red-700">{err}</p>}
              {d.candidates?.length === 0 && <p className="w-full text-[0.8125rem] text-muted">No public contributor earned points in {d.label}.</p>}
            </form>
          )}
        </div>
      )}
    </section>
  );
}
