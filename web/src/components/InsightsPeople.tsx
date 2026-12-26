"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import { Users } from "@/components/icons";
import { seqP, stopsP, type Seq, type Stop } from "@/lib/data";
import { ago, targetStop } from "@/lib/community";

type People = {
  days: number; bucket: "day" | "week"; signups: { at: string; n: number }[];
  tiles: { total: number; new_users: number; active: number; reporters: number; commenters: number; accepted_people: number };
  funnel: { joined: number; reported: number; accepted: number; repeat: number };
  returning: { eligible: number; came_back: number; reported_again: number };
  speed: { decided: number; median_h: number | null; p90_h: number | null; buckets: { k: string; n: number }[] };
  queue: { open: number; oldest: string | null };
  targets: { user_id: number; target_type: string; target_id: string }[];
  top: { id: number; name: string; photo: string | null; sent: number; accepted: number }[];
};

const hrs = (h: number | null) => (h == null ? "–" : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <section className="card p-4"><h2 className="text-[0.9375rem] font-bold">{title}</h2>{hint ? <p className="mb-3 text-xs text-soft">{hint}</p> : <div className="mb-3" />}{children}</section>;
}

function Steps({ rows }: { rows: { k: string; n: number }[] }) {
  const max = Math.max(1, rows[0]?.n || 0, ...rows.map((r) => r.n));
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={r.k} className="text-sm">
          <div className="flex justify-between gap-3"><span>{r.k}</span><span className="tabular-nums text-muted">{r.n.toLocaleString()}{i > 0 && rows[0].n ? <span className="ml-1.5 text-soft">({pct(r.n, rows[0].n)})</span> : null}</span></div>
          <div className="mt-0.5 h-2 rounded bg-blue-tint"><div className="h-2 rounded bg-brand-600" style={{ width: `${(100 * r.n) / max}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Insights → People: who signs up, who goes on to contribute, who comes back, and how fast reports are reviewed. */
export default function InsightsPeople({ days }: { days: number }) {
  const [d, setD] = useState<People | null>(null);
  const [err, setErr] = useState("");
  const [stops, setStops] = useState<Stop[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  useEffect(() => { Promise.all([stopsP(), seqP()]).then(([s, q]) => { setStops(s); setSeq(q); }); }, []);
  useEffect(() => {
    fetch(`/api/admin/people?days=${days}`).then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setD(j))).catch(() => setErr("Couldn't load people analytics."));
  }, [days]);

  const districts = useMemo(() => {
    if (!d || !stops.length) return [];
    const m = new Map<string, { people: Set<number>; reports: number }>();
    for (const t of d.targets) {
      const s = targetStop(t.target_type, t.target_id, stops, seq);
      const k = s?.district || (t.target_type === "route" ? "Whole routes" : null);
      if (!k) continue;
      const e = m.get(k) || { people: new Set<number>(), reports: 0 };
      e.people.add(t.user_id); e.reports++; m.set(k, e);
    }
    return [...m.entries()].map(([k, v]) => ({ k, people: v.people.size, reports: v.reports })).sort((a, b) => b.people - a.people || b.reports - a.reports).slice(0, 15);
  }, [d, stops, seq]);

  if (err) return <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>;
  if (!d) return <p className="text-muted">Loading…</p>;
  const t = d.tiles, f = d.funnel, r = d.returning, s = d.speed;
  const maxSign = Math.max(1, ...d.signups.map((x) => x.n));
  const maxDist = Math.max(1, ...districts.map((x) => x.people));
  const tiles: [string, string, string?][] = [
    ["Users", t.total.toLocaleString(), `${t.new_users} new in the period`],
    ["Active in the period", t.active.toLocaleString(), "seen at least once"],
    ["Sent reports", t.reporters.toLocaleString(), "people"],
    ["Had a report accepted", t.accepted_people.toLocaleString(), "people"],
    ["Commented", t.commenters.toLocaleString(), "people"],
    ["Review queue", d.queue.open.toLocaleString(), d.queue.oldest ? `oldest ${ago(d.queue.oldest)}` : "all clear"],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([k, v, sub]) => <div key={k} className="card p-3"><div className="text-[0.7812rem] text-muted">{k}</div><div className="text-[1.375rem] font-extrabold tracking-[-0.03em] tabular-nums">{v}</div>{sub && <div className="text-[0.6875rem] text-soft">{sub}</div>}</div>)}
      </div>

      <Card title={`Sign-ups per ${d.bucket}`} hint={`New accounts in the last ${d.days} days.`}>
        {d.signups.some((x) => x.n > 0) ? (
          <>
            <div className={`flex h-32 items-end ${d.signups.length > 40 ? "gap-px" : "gap-1"}`}>
              {d.signups.map((x) => (
                <div key={x.at} title={`${x.at}: ${x.n}`} className={`group relative flex-1 rounded-t ${x.n ? "bg-blue" : "bg-blue-tint"}`} style={{ height: x.n ? `${(100 * x.n) / maxSign}%` : 3 }}>
                  <span className="absolute -top-5 left-1/2 hidden -translate-x-1/2 text-[0.6875rem] font-bold text-ink group-hover:block">{x.n}</span>
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-soft"><span>{d.signups[0].at}</span><span>{d.signups[d.signups.length - 1].at}</span></div>
          </>
        ) : <p className="text-sm text-muted">No sign-ups in this period.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Contributor funnel" hint="People who joined in the period: how far did they get?">
          <Steps rows={[{ k: "Joined", n: f.joined }, { k: "Sent a first report", n: f.reported }, { k: "Had a report accepted", n: f.accepted }, { k: "Sent two or more reports", n: f.repeat }]} />
        </Card>
        <Card title="Returning people" hint="Everyone who joined more than 30 days ago.">
          {r.eligible === 0 ? <p className="text-sm text-muted">Nobody joined more than 30 days ago yet.</p> : (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-paper p-3"><div className="text-[1.75rem] font-extrabold">{pct(r.came_back, r.eligible)}</div><div className="text-[0.8125rem] text-muted">came back after their first month ({r.came_back} of {r.eligible})</div></div>
              <div className="rounded-xl bg-paper p-3"><div className="text-[1.75rem] font-extrabold">{pct(r.reported_again, r.eligible)}</div><div className="text-[0.8125rem] text-muted">sent a report after their first month ({r.reported_again} of {r.eligible})</div></div>
            </div>
          )}
          <p className="mt-2 text-[0.6875rem] text-soft">&ldquo;Came back&rdquo; uses last-active, which is recorded from 26 December 2026.</p>
        </Card>
        <Card title="Review speed" hint={`Decisions made in the period: ${s.decided}. Median ${hrs(s.median_h)} · slowest 10% over ${hrs(s.p90_h)}.`}>
          {s.decided ? <Steps rows={s.buckets} /> : <p className="text-sm text-muted">No decisions in this period.</p>}
        </Card>
        <Card title="Contributors by district" hint="Where people's reports in the period were about (by stop district).">
          {!stops.length ? <p className="text-sm text-muted">Loading map data…</p> : districts.length === 0 ? <p className="text-sm text-muted">No stop or route reports in this period.</p> : (
            <ul className="space-y-1.5">
              {districts.map((x) => (
                <li key={x.k} className="text-sm">
                  <div className="flex justify-between gap-3"><span>{x.k}</span><span className="tabular-nums text-muted">{x.people} {x.people === 1 ? "person" : "people"} · {x.reports} report{x.reports === 1 ? "" : "s"}</span></div>
                  <div className="mt-0.5 h-1.5 rounded bg-blue-tint"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${(100 * x.people) / maxDist}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Most active contributors in the period" hint="By accepted reports, then reports sent. Click a name for their admin page.">
        {d.top.length === 0 ? <p className="text-sm text-muted">No reports in this period.</p> : (
          <ul className="divide-y divide-line">
            {d.top.map((u, i) => (
              <li key={u.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-5 text-center font-bold text-soft">{i + 1}</span>
                <Avatar name={u.name} size={30} photo={u.photo} />
                <Link href={`/admin/users/${u.id}`} className="flex-1 truncate font-semibold text-blue hover:underline">{u.name}</Link>
                <span className="tabular-nums text-muted">{u.accepted} accepted · {u.sent} sent</span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/admin/users" className="btn-ghost mt-3"><Users size={16} />All users</Link>
      </Card>
    </div>
  );
}
