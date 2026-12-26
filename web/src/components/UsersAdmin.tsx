"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import { Container } from "@/components/ui";
import { Download, Search } from "@/components/icons";
import { ago } from "@/lib/community";
import { useMe } from "@/lib/me";

export type UserRow = {
  id: number; name: string; email: string; role: "admin" | "contributor"; joined: string; last_seen: string | null; public_profile: boolean;
  photo: string | null; muted: boolean; trusted: boolean; suspended_at: string | null; suspend_reason: string | null; has_note: boolean;
  sent: number; accepted: number; rejected: number; open: number; comments: number; last_report: string | null; points: number;
};
type Action = { id: number; action: string; detail: string | null; created_at: string; user_id: number; user_name: string | null; admin_name: string | null };
type Api = { summary: Record<string, number>; users: UserRow[]; actions: Action[] };

const DAY = 86400e3;
const FILTERS: [string, string, (u: UserRow) => boolean][] = [
  ["all", "Everyone", () => true],
  ["active", "Active (30 days)", (u) => !!u.last_seen && Date.now() - +new Date(u.last_seen) < 30 * DAY],
  ["inactive", "Inactive (30+ days)", (u) => !u.last_seen || Date.now() - +new Date(u.last_seen) >= 30 * DAY],
  ["contributors", "Has accepted work", (u) => u.accepted > 0],
  ["open", "Has open reports", (u) => u.open > 0],
  ["new", "Joined this week", (u) => Date.now() - +new Date(u.joined) < 7 * DAY],
  ["trusted", "Trusted", (u) => u.trusted],
  ["hidden", "Hidden profile", (u) => !u.public_profile],
  ["photo", "Has a photo", (u) => !!u.photo],
  ["muted", "Comments muted", (u) => u.muted],
  ["suspended", "Suspended", (u) => !!u.suspended_at],
  ["admins", "Admins", (u) => u.role === "admin"],
];
const COLS: [keyof UserRow, string][] = [
  ["name", "Name"], ["joined", "Joined"], ["last_seen", "Last active"], ["sent", "Reports"], ["accepted", "Accepted"],
  ["rejected", "Rejected"], ["open", "Open"], ["comments", "Comments"], ["points", "Points"],
];
const PAGE = 50;

export function rate(u: { accepted: number; rejected: number }) {
  const d = u.accepted + u.rejected;
  return d ? Math.round((100 * u.accepted) / d) : null;
}

function csv(rows: UserRow[]) {
  const head = ["id", "name", "email", "role", "joined", "last_active", "reports", "accepted", "rejected", "open", "acceptance_rate", "comments", "points", "public_profile", "trusted", "muted", "suspended"];
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = rows.map((u) => [u.id, u.name, u.email, u.role, u.joined, u.last_seen, u.sent, u.accepted, u.rejected, u.open, rate(u), u.comments, u.points, u.public_profile, u.trusted, u.muted, !!u.suspended_at].map(esc).join(","));
  const url = URL.createObjectURL(new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" }));
  const a = document.createElement("a"); a.href = url; a.download = `pathfinder-users-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function UserFlags({ u }: { u: Pick<UserRow, "role" | "trusted" | "muted" | "suspended_at" | "public_profile" | "has_note"> }) {
  const chip = "rounded px-1.5 py-px text-[0.6875rem] font-bold";
  return (
    <>
      {u.role === "admin" && <span className={`${chip} bg-navy text-white`}>Admin</span>}
      {u.suspended_at && <span className={`${chip} bg-red-600 text-white`}>Suspended</span>}
      {u.muted && <span className={`${chip} bg-amber-100 text-amber-800`}>Muted</span>}
      {u.trusted && <span className={`${chip} bg-emerald-50 text-emerald-700`}>✓ Trusted</span>}
      {!u.public_profile && <span className={`${chip} bg-paper text-muted`}>Hidden</span>}
      {u.has_note && <span className={`${chip} bg-blue-tint text-blue`} title="Has an admin note">Note</span>}
    </>
  );
}

export default function UsersAdmin() {
  const { user, loading } = useMe();
  const [d, setD] = useState<Api | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<{ k: keyof UserRow; desc: boolean }>({ k: "joined", desc: true });
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (user?.role !== "admin") return;
    fetch("/api/admin/users").then((r) => r.json()).then((j) => (j.error ? setErr(j.error) : setD(j))).catch(() => setErr("Couldn't load users."));
  }, [user]);

  const rows = useMemo(() => {
    if (!d) return [];
    const f = FILTERS.find((x) => x[0] === filter)![2];
    const s = q.trim().toLowerCase();
    const out = d.users.filter((u) => f(u) && (!s || u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s) || String(u.id) === s));
    const v = (u: UserRow) => { const x = u[sort.k]; return typeof x === "string" && sort.k !== "name" ? +new Date(x) : x ?? -1; };
    out.sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === "string" ? x.localeCompare(String(y)) : Number(x) - Number(y); return sort.desc ? -c : c; });
    return out;
  }, [d, q, filter, sort]);

  if (loading) return <Container className="py-10 text-muted">Loading…</Container>;
  if (user?.role !== "admin") return <Container className="py-10 text-muted">This page is for admins.</Container>;
  const S = d?.summary;
  const tiles: [string, number | undefined, string?][] = [
    ["Users", S?.total], ["New this week", S?.new7, `${S?.new30 ?? "…"} this month`], ["Active (30 days)", S?.active30],
    ["With accepted work", S?.contributors], ["Hidden profiles", S?.hidden], ["With a photo", S?.photos], ["Suspended", S?.suspended],
  ];
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const th = (k: keyof UserRow, label: string) => (
    <th key={k} className="px-3 py-2 text-left font-semibold">
      <button className={`hover:text-ink ${sort.k === k ? "text-ink" : ""}`} onClick={() => { setSort((s) => ({ k, desc: s.k === k ? !s.desc : k !== "name" })); setPage(0); }}>
        {label}{sort.k === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
  return (
    <Container className="py-6 space-y-4">
      <div>
        <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Users</h1>
        <p className="mt-1.5 text-[0.9375rem] text-muted">Everyone with an account: what they&apos;ve done, when they were last here, and tools to help or restrict them. Only admins see this page.</p>
      </div>
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="card px-4 py-3"><div className="text-[0.75rem] text-muted">{k}</div><div className="text-[1.5rem] font-extrabold">{v ?? "…"}</div>{sub && <div className="text-[0.6875rem] text-soft">{sub}</div>}</div>
        ))}
      </div>
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <label className="relative min-w-[14rem] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input className="input pl-9" placeholder="Search name, email or ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </label>
        <select className="input w-auto" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
          {FILTERS.map(([k, label]) => <option key={k} value={k}>{label}{d ? ` (${d.users.filter(FILTERS.find((x) => x[0] === k)![2]).length})` : ""}</option>)}
        </select>
        <button className="btn-ghost" onClick={() => csv(rows)} disabled={!rows.length}><Download size={16} />Export CSV</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[60rem] text-[0.8438rem]">
          <thead className="border-b border-line bg-paper/60 text-[0.75rem] text-muted">
            <tr>{COLS.map(([k, l]) => th(k, l))}<th className="px-3 py-2 text-left font-semibold">Rate</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!d ? <tr><td colSpan={10} className="px-3 py-6 text-center text-muted">Loading…</td></tr>
              : shown.length === 0 ? <tr><td colSpan={10} className="px-3 py-6 text-center text-muted">No users match.</td></tr>
              : shown.map((u) => (
                <tr key={u.id} className={`hover:bg-paper/60 ${u.suspended_at ? "bg-red-50/40" : ""}`}>
                  <td className="px-3 py-2">
                    <Link href={`/admin/users/${u.id}`} className="flex items-center gap-2.5">
                      <Avatar name={u.name} size={32} photo={u.photo} />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1"><b className="text-blue hover:underline">{u.name}</b><UserFlags u={u} /></span>
                        <span className="block truncate text-[0.75rem] text-soft">{u.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted">{new Date(u.joined).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted">{u.last_seen ? ago(u.last_seen) : "never"}</td>
                  <td className="px-3 py-2 tabular-nums">{u.sent}</td>
                  <td className="px-3 py-2 tabular-nums text-emerald-700">{u.accepted}</td>
                  <td className="px-3 py-2 tabular-nums text-red-700">{u.rejected}</td>
                  <td className="px-3 py-2 tabular-nums">{u.open > 0 ? <span className="rounded bg-amber-50 px-1.5 font-semibold text-amber-800">{u.open}</span> : 0}</td>
                  <td className="px-3 py-2 tabular-nums">{u.comments}</td>
                  <td className="px-3 py-2 font-bold tabular-nums">{u.points}</td>
                  <td className="px-3 py-2 tabular-nums text-muted">{rate(u) != null ? `${rate(u)}%` : "–"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {rows.length > PAGE && (
        <div className="flex items-center justify-between text-[0.8125rem] text-muted">
          <span>{page * PAGE + 1}–{Math.min(rows.length, page * PAGE + PAGE)} of {rows.length}</span>
          <span className="flex gap-2"><button className="btn-ghost px-3 py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost px-3 py-1" disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage(page + 1)}>Next</button></span>
        </div>
      )}
      <section className="card p-5">
        <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Recent admin actions</h2>
        <p className="text-[0.8125rem] text-muted">Audit log: who did what, and when.</p>
        {!d ? <p className="mt-3 text-muted">Loading…</p> : d.actions.length === 0 ? <p className="mt-3 text-[0.875rem] text-muted">No admin actions yet.</p> : (
          <ul className="mt-2 divide-y divide-line text-[0.875rem]">
            {d.actions.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 py-2">
                <b>{a.admin_name || "An admin"}</b><span>{a.action.toLowerCase()}</span>
                {a.user_id ? <Link href={`/admin/users/${a.user_id}`} className="font-semibold text-blue hover:underline">{a.user_name}</Link> : null}
                {a.detail && <span className="text-muted">· {a.detail}</span>}
                <span className="ml-auto text-[0.75rem] text-soft">{ago(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Container>
  );
}
