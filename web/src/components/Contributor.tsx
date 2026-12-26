"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import ShareCard from "@/components/ShareCard";
import Medal from "@/components/Medal";
import { Container } from "@/components/ui";
import { CalendarDays, ChevronRight } from "@/components/icons";
import { seqP, stopsP, type Seq, type Stop } from "@/lib/data";
import { BADGES, ago, districtExperts, targetHref, type Work } from "@/lib/community";
import { postJSON, useMe } from "@/lib/me";
import { TARGETS, VERDICTS, type Target, type Verdict } from "@/lib/review";

type Profile = {
  user: { id: number; name: string; joined: string; public: boolean; photo: string | null };
  stats: { points: number; fixes: number; flags: number; confirms: number; helpful: number; sent: number };
  badges: { id: string; label: string; hint: string }[];
  recent: { id: number; target_type: Target; target_id: string; target_label: string | null; verdict: Verdict; reviewed_at: string | null }[];
  comments: number; rank: number | null;
};

function ReportPhoto({ id }: { id: number }) {
  const [done, setDone] = useState(false);
  return (
    <button className="text-[0.6875rem] text-white/70 underline-offset-2 hover:text-white hover:underline disabled:no-underline" disabled={done}
      onClick={async () => { if (!confirm("Report this profile photo as inappropriate?")) return; await postJSON(`/api/avatar/${id}/report`, {}).catch(() => {}); setDone(true); }}>
      {done ? "Reported" : "Report photo"}
    </button>
  );
}

/** Public contributor page (/u/<id>). */
export default function Contributor() {
  const { id } = useParams<{ id: string }>();
  const { user } = useMe();
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState("");
  const [work, setWork] = useState<Work[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  useEffect(() => {
    fetch(`/api/community/user/${id}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setP(j)));
    fetch("/api/community?period=all").then((r) => r.json()).then((j) => setWork(j.work || [])).catch(() => {});
    Promise.all([stopsP(), seqP()]).then(([s, q]) => { setStops(s); setSeq(q); });
  }, [id]);
  const districts = useMemo(() => (stops.length ? districtExperts(work, stops, seq).filter((e) => String(e.user_id) === id) : []), [work, stops, seq, id]);
  if (err) return <Container className="py-10"><div className="card mx-auto max-w-lg p-6 text-center text-muted">{err} <Link href="/community" className="btn-link">Community</Link></div></Container>;
  if (!p) return <Container className="py-10 text-muted">Loading…</Container>;
  const badges = [...p.badges.map((b) => b.id), ...(districts.length ? ["district"] : [])];
  return (
    <Container className="py-6 space-y-4">
      <section className="rounded-[22px] bg-gradient-to-r from-[#15326a] via-[#183d80] to-[#2059b8] px-6 py-7 sm:px-8 text-white">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex flex-col items-center gap-1">
            <Avatar name={p.user.name} size={80} ring photo={p.user.photo} />
            {p.user.photo && user && user.id !== p.user.id && <ReportPhoto id={p.user.id} />}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-[2rem] sm:text-[2.5rem] font-extrabold tracking-[-0.05em] leading-tight">{p.user.name}</h1>
            {badges.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{badges.map((b) => <Medal key={b} id={b} size={52} title={BADGES[b]?.label} />)}</div>}
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[0.875rem] text-[#dbe8ff]">
              <span className="flex items-center gap-1.5"><CalendarDays size={14} />Contributor since {new Date(p.user.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
              {p.rank && <span className="rounded-md bg-white/15 px-2 py-0.5 font-semibold text-white">#{p.rank} on the leaderboard</span>}
              {!p.user.public && <span className="rounded-md bg-amber-400/90 px-2 py-0.5 font-semibold text-navy">Hidden from the community (only you see this)</span>}
            </div>
          </div>
          <div className="rounded-2xl bg-white px-5 py-3 text-center text-ink"><div className="text-[1.875rem] font-extrabold leading-none">{p.stats.points}</div><div className="text-[0.75rem] text-muted">points</div></div>
        </div>
      </section>
      <div className="card grid grid-cols-2 sm:grid-cols-4 divide-line sm:divide-x">
        {[["Accepted corrections", p.stats.fixes], ["Accepted reports", p.stats.flags], ["Stops & routes confirmed", p.stats.confirms], ["Helpful votes", p.stats.helpful]]
          .map(([k, v]) => <div key={k as string} className="px-4 py-3"><div className="text-[0.8125rem] text-muted">{k}</div><div className="text-[1.5rem] font-extrabold">{v}</div></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr] items-start">
        <div className="space-y-4">
        <section className="card p-5">
          <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Achievements</h2>
          {badges.length === 0 ? <p className="mt-2 text-[0.875rem] text-muted">No badges yet.</p> : (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {badges.map((b) => {
                const hint = b === "district" ? `Top in ${districts.map((d) => d.district).join(", ")}` : p.badges.find((x) => x.id === b)?.hint || BADGES[b]?.hint;
                return (
                  <li key={b} title={hint} className="flex flex-col items-center rounded-2xl border border-line px-2 pb-3 pt-4 text-center transition hover:-translate-y-0.5 hover:shadow-md">
                    <Medal id={b} size={84} />
                    <b className="mt-2 text-[0.875rem] leading-tight">{BADGES[b]?.label}</b>
                    <span className="mt-0.5 text-[0.75rem] leading-snug text-soft">{hint}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {user?.id === p.user.id && <Link href="/profile" className="btn-link mt-4 text-[0.875rem]">Your profile and settings<ChevronRight size={14} /></Link>}
        </section>
        <ShareCard userId={p.user.id} name={p.user.name} mine={user?.id === p.user.id} hidden={!p.user.public} />
        </div>
        <section className="card overflow-hidden">
          <h2 className="px-5 pt-5 pb-2 text-[1.1875rem] font-bold tracking-[-0.03em]">Accepted contributions</h2>
          {p.recent.length === 0 ? <p className="px-5 pb-5 text-[0.875rem] text-muted">None accepted yet.</p> : (
            <ul className="divide-y divide-line border-t border-line">
              {p.recent.map((r) => {
                const href = targetHref(r.target_type, r.target_id);
                return (
                  <li key={r.id} className="px-5 py-3">
                    <div className="text-[0.75rem] text-soft">{TARGETS[r.target_type]}{r.reviewed_at ? ` · ${ago(r.reviewed_at)}` : ""}</div>
                    {href ? <Link href={href} className="font-semibold text-blue hover:underline">{r.target_label || r.target_id}</Link> : <b>{r.target_label}</b>}
                    <div className="text-[0.8125rem] text-muted">{VERDICTS[r.verdict]}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Container>
  );
}
