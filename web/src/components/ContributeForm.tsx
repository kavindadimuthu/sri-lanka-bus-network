"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Map from "@/components/Map";
import StopPicker from "@/components/StopPicker";
import { metaP, routesP, safeId, seqP, stopsP, type Meta, type Route, type Seq, type Stop } from "@/lib/data";
import { postJSON, useMe } from "@/lib/me";
import { track } from "@/lib/track";
import { REASONS, STOP_TYPES, TARGETS, VERDICTS, type Target, type Verdict } from "@/lib/review";

const STOP_REASONS = ["wrong_position", "wrong_side", "wrong_town", "duplicate", "merged_different_places", "wrong_name_si", "wrong_name_en", "wrong_name_ta", "wrong_type", "not_exist", "other"];
const ROUTE_STOP_REASONS = ["wrong_position", "wrong_order", "wrong_town", "wrong_name_si", "wrong_name_en", "not_exist", "missing_stop", "other"];
const ROUTE_REASONS = ["wrong_road", "wrong_order", "missing_stop", "other"];

export default function ContributeForm() {
  const sp = useSearchParams();
  const type = (sp.get("type") || "general") as Target;
  const id = sp.get("id") || "";
  const { user, loading } = useMe();
  const [stops, setStops] = useState<Stop[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [seq, setSeq] = useState<Seq | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [verdict, setVerdict] = useState<Verdict>(type === "general" ? "comment" : "suspect");
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState(() => sp.get("note") || ""); // prefilled when a comment is turned into a correction
  const [pinSet, setPin] = useState<{ lat: number; lon: number } | null>(null);
  const [names, setNames] = useState({ en: "", si: "", ta: "" });
  const [stopType, setStopType] = useState("");
  const [sameAs, setSameAs] = useState<Stop | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<number | null>(null);
  useEffect(() => { Promise.all([stopsP(), routesP(), seqP(), metaP()]).then(([s, r, q, m]) => { setStops(s); setRoutes(r); setSeq(q); setMeta(m); }); }, []);

  // what the contribution is about, and a snapshot of the current data
  const target = useMemo(() => {
    if (!stops.length || !seq) return null;
    if (type === "stop") {
      const s = stops.find((x) => x.id === id);
      return s ? { label: `${s.en} (${s.id})`, stop: s, route: null as Route | null, stage: null as number | null } : null;
    }
    if (type === "route_stop") {
      const [rid, stg] = id.split("|");
      const r = routes.find((x) => x.id === rid);
      if (!r || !seq[rid]) return null;
      const k = seq[rid][1].indexOf(Number(stg));
      const s = k >= 0 ? stops[seq[rid][0][k]] : undefined;
      return s ? { label: `Route ${rid}, stage ${stg}: ${s.en}`, stop: s, route: r, stage: Number(stg) } : null;
    }
    if (type === "route") {
      const r = routes.find((x) => x.id === id);
      return r ? { label: `Route ${r.id}: ${r.o} – ${r.d}`, stop: null, route: r, stage: null } : null;
    }
    return { label: "General", stop: null, route: null, stage: null };
  }, [type, id, stops, routes, seq]);
  useEffect(() => { if (target && user) track("contribute_open", { type, id: id || null }); }, [target, user, type, id]);
  const pin = pinSet ?? (target?.stop ? { lat: target.stop.lat, lon: target.stop.lon } : null);

  const reasonList = type === "stop" ? STOP_REASONS : type === "route_stop" ? ROUTE_STOP_REASONS : type === "route" ? ROUTE_REASONS : Object.keys(REASONS);
  const stopish = type === "stop" || type === "route_stop";
  const moved = target?.stop && pin ? Math.abs(pin.lat - target.stop.lat) + Math.abs(pin.lon - target.stop.lon) > 1e-6 : !!pin && type === "general";

  if (loading) return <div className="p-8 text-soft">Loading…</div>;
  if (!user) {
    const back = encodeURIComponent(`/contribute?${sp.toString()}`);
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="card p-6 space-y-3 text-center">
          <h1 className="text-lg font-semibold">Log in to contribute</h1>
          <p className="text-sm text-muted">Contributions are checked by the dataset maintainers before the next release. An account lets them follow up with you.</p>
          <div className="flex justify-center gap-2"><Link className="btn-primary" href={`/register?next=${back}`}>Create account</Link><Link className="btn-ghost" href={`/login?next=${back}`}>Log in</Link></div>
        </div>
      </div>
    );
  }
  if (done) {
    const backHref = target?.route ? `/routes/${safeId(target.route.id)}` : target?.stop ? `/stops/${target.stop.id}` : "/";
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="card p-6 space-y-3 text-center">
          <div className="text-4xl">🙏</div>
          <h1 className="text-lg font-semibold">Thank you! Contribution #{done} received.</h1>
          <p className="text-sm text-muted">It does not change the data straight away: maintainers review it and apply accepted fixes in the next dataset release. You can follow its status in <Link className="underline" href="/contributions">My contributions</Link>.</p>
          <Link className="btn-primary" href={backHref}>Back</Link>
        </div>
      </div>
    );
  }
  if (!target) return <div className="p-8">{stops.length ? "Stop or route not found." : "Loading…"}</div>;

  async function submit() {
    setErr(""); setBusy(true);
    try {
      const s = target!.stop;
      const r = await postJSON<{ id: number }>("/api/submissions", {
        target_type: type, target_id: type === "general" ? null : id, target_label: target!.label, verdict, reasons, note,
        sug_lat: verdict === "suggest" && moved ? pin!.lat : null, sug_lon: verdict === "suggest" && moved ? pin!.lon : null,
        sug_name_en: verdict === "suggest" ? names.en : null, sug_name_si: verdict === "suggest" ? names.si : null, sug_name_ta: verdict === "suggest" ? names.ta : null,
        sug_stop_type: verdict === "suggest" ? stopType : null, sug_same_as: verdict === "suggest" ? sameAs?.id : null,
        dataset_version: meta?.version,
        snapshot: s ? { stop_id: s.id, lat: s.lat, lon: s.lon, name_en: s.en, name_si: s.si, stop_type: s.type, method: s.method, conf: s.conf, route: target!.route?.id, stage: target!.stage } : target!.route ? { route: target!.route.id } : null,
      });
      track("contribute_sent", { type, verdict });
      setDone(r.id);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">
      <div>
        <div className="text-xs text-soft">{TARGETS[type]}</div>
        <h1 className="display text-[2.125rem] sm:text-[2.5rem]">{target.label}</h1>
        {target.stop && <div className="si text-muted">{target.stop.si}</div>}
      </div>
      <div className="card p-4 space-y-4">
        <div>
          <div className="label">What do you want to tell us?</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(VERDICTS) as Verdict[]).filter((v) => type !== "general" || v === "comment").map((v) => (
              <label key={v} className={`flex items-start gap-2 rounded-lg border p-3 text-sm cursor-pointer ${verdict === v ? "border-brand-600 bg-brand-50" : "border-line"}`}>
                <input type="radio" name="verdict" checked={verdict === v} onChange={() => setVerdict(v)} className="mt-0.5" />
                <span>{VERDICTS[v]}</span>
              </label>
            ))}
          </div>
        </div>
        {verdict !== "verified" && (
          <div>
            <div className="label">Reasons</div>
            <div className="flex flex-wrap gap-2">
              {reasonList.map((r) => {
                const on = reasons.includes(r);
                return <button key={r} type="button" onClick={() => setReasons(on ? reasons.filter((x) => x !== r) : [...reasons, r])}
                  className={`chip ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`}>{REASONS[r]}</button>;
              })}
            </div>
          </div>
        )}
        {verdict === "suggest" && stopish && (
          <div className="space-y-3">
            <div>
              <div className="label">Correct position: drag the pin or tap the map {moved && <span className="text-brand-700">(moved)</span>}</div>
              <Map pick={pin} onPick={(lat, lon) => setPin({ lat, lon })} points={target.stop ? [{ id: "cur", lat: target.stop.lat, lon: target.stop.lon, color: "#94a3b8", radius: 6, label: "current position" }] : []} fitKey={id} fitTo={target.stop ? [[target.stop.lat, target.stop.lon]] : undefined} className="h-72" />
              <p className="text-xs text-soft mt-1">Grey dot = where the dataset has it now. Leave the pin there if the position is fine.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div><label className="label">Correct English name</label><input className="input" value={names.en} onChange={(e) => setNames({ ...names, en: e.target.value })} placeholder={target.stop?.en} /></div>
              <div><label className="label">සිංහල නම</label><input className="input si" value={names.si} onChange={(e) => setNames({ ...names, si: e.target.value })} placeholder={target.stop?.si} /></div>
              <div><label className="label">தமிழ் பெயர்</label><input className="input ta" value={names.ta} onChange={(e) => setNames({ ...names, ta: e.target.value })} placeholder={target.stop?.ta} /></div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div><label className="label">Correct stop type</label>
                <select className="input" value={stopType} onChange={(e) => setStopType(e.target.value)}><option value="">(no change)</option>{STOP_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
              <StopPicker label="Same place as another stop (duplicate)" stops={stops} value={sameAs} onChange={setSameAs} placeholder="search a stop…" />
            </div>
          </div>
        )}
        {type === "general" && (
          <div>
            <div className="label">Location (optional): tap the map</div>
            <Map pick={pin} onPick={(lat, lon) => setPin({ lat, lon })} className="h-64" />
          </div>
        )}
        <div>
          <label className="label">{verdict === "verified" ? "Note (optional)" : "Details"}</label>
          <textarea className="input min-h-28" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={verdict === "verified" ? "e.g. I travel this route every week" : "What is wrong, and how do you know? (e.g. the bus stops at the junction 300 m north, near the temple)"} />
        </div>
        {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={busy} onClick={submit}>{busy ? "Sending…" : "Send contribution"}</button>
          <span className="text-xs text-soft">Signed in as {user.name}. Nothing changes until a maintainer reviews it.</span>
        </div>
      </div>
    </div>
  );
}
