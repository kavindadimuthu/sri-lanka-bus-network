"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import Spotlight from "@/components/Spotlight";
import Medal from "@/components/Medal";
import { Container, PageBanner } from "@/components/ui";
import { Check, Flag, MessageSquarePlus, Users } from "@/components/icons";
import { metaP, seqP, stopsP, type Meta, type Seq, type Stop } from "@/lib/data";
import { BADGES, ago, districtExperts, targetHref, targetStop, type Work } from "@/lib/community";
import { useMe } from "@/lib/me";

type Leader = { user_id: number; name: string; points: number; fixes: number; flags: number; confirms: number; helpful: number; badges: string[]; photo?: string | null };
type WallItem = { kind: "accepted" | "confirmed" | "joined" | "comment"; at: string; user_id: number; name: string; verdict: string | null; target_type: string | null; target_id: string | null; target_label: string | null; n: number };
type Data = {
  period: "month" | "all"; leaderboard: Leader[]; wall: WallItem[]; checked: { target_type: string; target_id: string }[];
  totals: { contributors: number; accepted: number; comments: number }; work: Work[];
};

function WallRow({ w }: { w: WallItem }) {
  const href = targetHref(w.target_type, w.target_id);
  const who = <Link href={`/u/${w.user_id}`} className="font-bold text-ink hover:text-blue">{w.name}</Link>;
  const what = w.target_label || (w.target_type === "route" ? `route ${w.target_id}` : w.target_id);
  const tgt = href ? <Link href={href} className="font-semibold text-blue hover:underline">{what}</Link> : <b>{what}</b>;
  let icon = <Check size={15} />, cls = "bg-emerald-50 text-emerald-700", text: React.ReactNode;
  if (w.kind === "accepted") {
    if (w.verdict === "suggest") text = <>{who} corrected {tgt}</>;
    else { text = <>{who} flagged a problem on {tgt}, now fixed for the next release</>; icon = <Flag size={15} />; cls = "bg-amber-50 text-amber-700"; }
  } else if (w.kind === "confirmed") {
    text = w.n > 1 ? <>{who} confirmed <b>{w.n}</b> stops and routes</> : <>{who} confirmed {tgt}</>;
    cls = "bg-blue-tint text-blue";
  } else if (w.kind === "joined") {
    text = <>Welcome to our new contributor, {who}</>; icon = <Users size={15} />; cls = "bg-violet-50 text-violet-700";
  } else {
    text = <>{who} commented on {href ? <Link href={`${href}#discussion`} className="font-semibold text-blue hover:underline">{w.target_type === "route" ? `route ${w.target_id}` : "a stop"}</Link> : "a page"}</>;
    icon = <MessageSquarePlus size={15} />; cls = "bg-slate-100 text-slate-700";
  }
  return (
    <li className="flex gap-3 py-3">
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${cls}`}>{icon}</span>
      <div className="min-w-0 flex-1 text-[0.9062rem]"><div>{text}</div><div className="text-[0.75rem] text-soft">{ago(w.at)}</div></div>
    </li>
  );
}

export default function CommunityPage() {
  const { user } = useMe();
  const [period, setPeriod] = useState<"month" | "all">("month");
  const [data, setData] = useState<Data | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => { Promise.all([stopsP(), seqP(), metaP()]).then(([s, q, m]) => { setStops(s); setSeq(q); setMeta(m); }); }, []);
  useEffect(() => { fetch(`/api/community?period=${period}`).then((r) => r.json()).then((j) => { if (!j.error) setData(j); }); }, [period]);
  const verified = useMemo(() => {
    if (!data || !stops.length) return null;
    const ids = new Set<string>();
    for (const c of data.checked) { const s = targetStop(c.target_type, c.target_id, stops, seq); if (s) ids.add(s.id); }
    return ids.size;
  }, [data, stops, seq]);
  const experts = useMemo(() => (data && stops.length ? districtExperts(data.work, stops, seq) : []), [data, stops, seq]);
  const total = meta?.n_stops || stops.length || 1;
  const pct = verified != null ? (100 * verified) / total : 0;

  return (
    <Container className="py-6 space-y-4">
      <AnnouncementBanner />
      <PageBanner title="Community" subtitle="People across Sri Lanka checking and correcting every bus stop and route. Thank you!"
        stat={{ value: data ? data.totals.contributors.toLocaleString() : "…", label: "Contributors", icon: <Users size={18} /> }}>
        <div className="mt-4 flex flex-wrap gap-2">
          {user ? <Link href="/stops" className="rounded-xl bg-white px-4 py-2 text-[0.875rem] font-semibold text-blue hover:bg-blue-tint">Check a stop near you</Link>
            : <Link href="/register?next=/community" className="rounded-xl bg-white px-4 py-2 text-[0.875rem] font-semibold text-blue hover:bg-blue-tint">Join and contribute</Link>}
          <Link href="/about" className="rounded-xl border border-white/30 px-4 py-2 text-[0.875rem] font-semibold text-white hover:bg-white/10">How it works</Link>
        </div>
      </PageBanner>

      <Spotlight />

      <section className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Community goal: every stop checked by a person</h2>
            <p className="text-[0.8125rem] text-muted">Stops confirmed or corrected by contributors, out of all {total.toLocaleString()} stops.</p>
          </div>
          <div className="text-right"><span className="text-[1.75rem] font-extrabold tracking-tight">{verified != null ? verified.toLocaleString() : "…"}</span> <span className="text-muted">/ {total.toLocaleString()}</span></div>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-paper"><div className="h-3 rounded-full bg-gradient-to-r from-blue to-[#4f8df0] transition-all" style={{ width: `${Math.max(pct, verified ? 0.6 : 0)}%` }} /></div>
        <p className="mt-1.5 text-[0.75rem] text-soft">{pct.toFixed(1)}% done · {data ? `${data.totals.accepted.toLocaleString()} reports accepted · ${data.totals.comments.toLocaleString()} comments` : ""}</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr] items-start">
        <section className="card p-5">
          <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Community wall</h2>
          <p className="text-[0.8125rem] text-muted">Recent work from contributors. Only accepted fixes, confirmations and public comments appear.</p>
          {!data ? <p className="mt-4 text-muted">Loading…</p> : data.wall.length === 0 ? <p className="mt-4 text-muted">Nothing yet. Be the first!</p> : (
            <ul className="mt-2 divide-y divide-line">{data.wall.map((w, i) => <WallRow key={i} w={w} />)}</ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Leaderboard</h2>
              <div className="inline-flex rounded-xl border border-line bg-paper p-1 text-[0.8125rem] font-semibold">
                {(["month", "all"] as const).map((p) => (
                  <button key={p} onClick={() => setPeriod(p)} className={`rounded-lg px-3 py-1 ${period === p ? "bg-white text-blue shadow-sm ring-1 ring-line" : "text-muted"}`}>{p === "month" ? "This month" : "All time"}</button>
                ))}
              </div>
            </div>
            {!data ? <p className="mt-4 text-muted">Loading…</p> : data.leaderboard.length === 0 ? <p className="mt-4 text-[0.875rem] text-muted">No points yet {period === "month" ? "this month" : ""}. Accepted fixes and confirmations earn points.</p> : (
              <ol className="mt-3 space-y-1">
                {data.leaderboard.slice(0, 20).map((u, i) => (
                  <li key={u.user_id}>
                    <Link href={`/u/${u.user_id}`} className={`flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-paper ${u.user_id === user?.id ? "bg-blue-tint/60" : ""}`}>
                      <span className={`w-6 text-center font-extrabold ${i < 3 ? "text-[1.1rem]" : "text-soft"}`}>{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
                      <Avatar name={u.name} size={32} photo={u.photo} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{u.name}</span>
                        <span className="flex items-center gap-1.5 truncate text-[0.75rem] text-soft">{u.fixes + u.flags} accepted · {u.confirms} confirmed
                          {u.badges.length > 0 && <span className="flex gap-0.5">{u.badges.map((b) => <Medal key={b} id={b} size={18} title={BADGES[b]?.label} />)}</span>}</span>
                      </span>
                      <span className="text-right"><span className="block font-extrabold tabular-nums">{u.points}</span><span className="text-[0.6875rem] text-soft">points</span></span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
            <details className="mt-3 text-[0.8125rem] text-muted">
              <summary className="cursor-pointer font-semibold text-ink">How points work</summary>
              <ul className="mt-2 space-y-1">
                <li>Accepted correction: <b>10</b></li><li>Accepted &ldquo;looks wrong&rdquo; report: <b>5</b></li>
                <li>Confirmed stop or route (once each): <b>2</b></li><li>&ldquo;Helpful&rdquo; vote on your comment: <b>1</b></li>
              </ul>
              <p className="mt-2">Rejected reports earn nothing. You can hide yourself from the wall and leaderboard on your <Link className="font-semibold text-blue" href="/profile">profile</Link>.</p>
            </details>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 text-[1.1875rem] font-bold tracking-[-0.03em]"><Medal id="district" size={26} />District experts</h2>
            <p className="text-[0.8125rem] text-muted">Most stops checked in each district (at least 3).</p>
            {experts.length === 0 ? <p className="mt-3 text-[0.875rem] text-muted">No district experts yet.</p> : (
              <ul className="mt-2 divide-y divide-line">
                {experts.slice(0, 12).map((e) => (
                  <li key={e.district} className="flex items-center justify-between gap-2 py-2 text-[0.875rem]">
                    <span className="text-muted">{e.district}</span>
                    <Link href={`/u/${e.user_id}`} className="font-semibold hover:text-blue">{e.name} <span className="font-normal text-soft">· {e.n} stops</span></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Badges</h2>
            <ul className="mt-2 grid grid-cols-2 gap-2">
              {Object.entries(BADGES).map(([k, b]) => (
                <li key={k} className="flex items-center gap-2.5 rounded-xl bg-paper px-2.5 py-2 text-[0.8125rem]"><Medal id={k} size={40} /><span className="min-w-0"><b>{b.label}</b><span className="block text-[0.75rem] text-soft">{b.hint}</span></span></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Container>
  );
}
