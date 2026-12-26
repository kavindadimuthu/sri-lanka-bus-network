"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { Container } from "@/components/ui";
import { Copy, Download } from "@/components/icons";
import { metaP } from "@/lib/data";
import { postJSON, useMe } from "@/lib/me";

type Credit = { user_id: number; name: string; public: boolean; accepted: number; photo?: string | null };
type Rel = { id: number; version: string; notes: string | null; released_at: string; credits: Credit[] };
type Api = { releases: Rel[]; pending: Credit[]; since: string | null };

function People({ credits, empty = "No community fixes in this release." }: { credits: Credit[]; empty?: string }) {
  const named = credits.filter((c) => c.public), hidden = credits.filter((c) => !c.public).length;
  if (!credits.length) return <p className="text-[0.875rem] text-muted">{empty}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {named.map((c) => (
        <Link key={c.user_id} href={`/u/${c.user_id}`} className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 text-[0.875rem] hover:border-blue/40">
          <Avatar name={c.name} size={24} photo={c.photo} /><b>{c.name}</b><span className="text-soft">{c.accepted}</span>
        </Link>
      ))}
      {hidden > 0 && <span className="rounded-full bg-paper px-3 py-1.5 text-[0.8125rem] text-muted">and {hidden} contributor{hidden === 1 ? "" : "s"} who prefer not to be named</span>}
    </div>
  );
}

export default function Releases() {
  const { user } = useMe();
  const admin = user?.role === "admin";
  const [api, setApi] = useState<Api | null>(null);
  const [f, setF] = useState({ version: "", notes: "", announce: true });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const load = useCallback(() => { fetch("/api/releases").then((r) => r.json()).then(setApi); }, []);
  useEffect(() => { load(); metaP().then((m) => setF((x) => ({ ...x, version: x.version || m.version }))); }, [load]);

  async function copyMd(r: Rel) {
    const t = await (await fetch(`/api/releases/${r.id}/markdown`)).text();
    try { await navigator.clipboard.writeText(t); setCopied(r.id); setTimeout(() => setCopied(null), 1500); } catch { /* ignore */ }
  }

  return (
    <Container className="py-6 space-y-4">
      <div>
        <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Release credits</h1>
        <p className="mt-1.5 text-[0.9375rem] text-muted">Every dataset release thanks the people whose reports went into it. Credits are the contributors whose reports were accepted since the previous release.</p>
      </div>

      {api && (
        <section className="card p-5">
          <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Coming in the next release</h2>
          <p className="mb-3 text-[0.8125rem] text-muted">Accepted {api.since ? `since ${new Date(api.since).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : "so far"}: {api.pending.reduce((n, c) => n + c.accepted, 0)} reports from {api.pending.length} contributor{api.pending.length === 1 ? "" : "s"}.</p>
          <People credits={api.pending} empty="No accepted reports yet since the last release. Pick a mission to get started." />
        </section>
      )}

      {admin && (
        <form className="card space-y-3 p-5" onSubmit={async (e) => {
          e.preventDefault(); setMsg(null);
          try {
            const r = await postJSON<{ credited: number; fixes: number }>("/api/releases", f);
            setMsg({ ok: true, t: `Release recorded: ${r.fixes} fix${r.fixes === 1 ? "" : "es"} from ${r.credited} contributor${r.credited === 1 ? "" : "s"} credited and notified.` });
            setF({ ...f, notes: "" }); load();
          } catch (x) { setMsg({ ok: false, t: (x as Error).message }); }
        }}>
          <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">Record a dataset release</h2>
          <p className="text-[0.8125rem] text-muted">Do this when a new release is published on GitHub. Everyone in &ldquo;Coming in the next release&rdquo; is credited and gets a notification. Copy the Markdown into the CHANGELOG and the GitHub release notes.</p>
          <div className="grid gap-3 sm:grid-cols-[240px_1fr]">
            <div><label className="label">Version</label><input className="input font-mono" required value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} placeholder="2026.07.06-r2" /></div>
            <div><label className="label">What changed (optional)</label><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Expressway fix, bus-stop pins, 48 community corrections" /></div>
          </div>
          <label className="flex items-center gap-2 text-[0.875rem]"><input type="checkbox" checked={f.announce} onChange={(e) => setF({ ...f, announce: e.target.checked })} />Post an announcement (pinned for 30 days)</label>
          {msg && <p className={`rounded-xl p-2.5 text-[0.875rem] ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}
          <button className="btn-primary">Record release</button>
        </form>
      )}

      {!api ? <p className="text-muted">Loading…</p> : api.releases.length === 0 ? <div className="card p-8 text-center text-muted">No releases recorded yet.</div> : api.releases.map((r) => {
        const fixes = r.credits.reduce((n, c) => n + c.accepted, 0);
        return (
          <section key={r.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-mono text-[1.25rem] font-bold">{r.version}</h2>
                <p className="text-[0.8125rem] text-muted">{new Date(r.released_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · {fixes} community fix{fixes === 1 ? "" : "es"} from {r.credits.length} contributor{r.credits.length === 1 ? "" : "s"}</p>
                {r.notes && <p className="mt-1 text-[0.9375rem]">{r.notes}</p>}
              </div>
              <div className="flex gap-2">
                <button className="btn-ghost px-3 py-1.5 text-[0.8125rem]" onClick={() => copyMd(r)}><Copy size={14} />{copied === r.id ? "Copied" : "Copy credits (Markdown)"}</button>
                <a className="btn-ghost px-3 py-1.5 text-[0.8125rem]" href="https://github.com/kavindadimuthu/sri-lanka-bus-network/releases" target="_blank" rel="noreferrer"><Download size={14} />Download</a>
                {admin && <button className="btn px-3 py-1.5 text-[0.8125rem] bg-red-600 text-white hover:bg-red-700" onClick={async () => { if (confirm(`Delete the record of ${r.version}? (The GitHub release is not affected.)`)) { await fetch(`/api/releases/${r.id}`, { method: "DELETE" }); load(); } }}>Delete</button>}
              </div>
            </div>
            <div className="mt-3"><People credits={r.credits} /></div>
          </section>
        );
      })}
    </Container>
  );
}
