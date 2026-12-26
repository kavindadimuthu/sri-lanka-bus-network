"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import StopPicker from "@/components/StopPicker";
import { Container } from "@/components/ui";
import { Bus, MapIcon, MapPin, Route as RouteIcon, Star, Trash2 } from "@/components/icons";
import { SERVICES, stopsP, type Service, type Stop } from "@/lib/data";
import { clearOffline, downloadForOffline, offlineStatus, promptInstall, usePwa } from "@/lib/pwa";
import {
  clearRecent, removeSaved, savedHref, resetSettings, updateSettings, useRecent, useSaved, useSettings, type SavedItem, type Settings,
} from "@/lib/settings";

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">{title}</h2>
      {sub && <p className="text-[0.8125rem] text-muted">{sub}</p>}
      <div className="mt-4 divide-y divide-line">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-[12rem] flex-1"><div className="text-[0.9375rem] font-semibold">{label}</div>{hint && <div className="text-[0.8125rem] text-muted">{hint}</div>}</div>
      {children}
    </div>
  );
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" className="inline-flex flex-wrap rounded-xl border border-line bg-paper p-1">
      {options.map(([v, label]) => (
        <button key={String(v)} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1.5 text-[0.875rem] font-semibold transition ${value === v ? "bg-white text-blue shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}>{label}</button>
      ))}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? "bg-blue" : "bg-slate-300"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
    </button>
  );
}

function Checks<K extends string>({ value, labels, onChange }: { value: Record<K, boolean>; labels: Record<K, string>; onChange: (v: Record<K, boolean>) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(labels) as K[]).map((k) => (
        <button key={k} onClick={() => onChange({ ...value, [k]: !value[k] })} aria-pressed={value[k]}
          className={`rounded-full border px-3 py-1.5 text-[0.8125rem] font-semibold ${value[k] ? "border-blue bg-blue-tint text-blue" : "border-line bg-white text-muted"}`}>
          {value[k] ? "✓ " : ""}{labels[k]}
        </button>
      ))}
    </div>
  );
}

const ICON: Record<SavedItem["kind"], ReactNode> = { trip: <Bus size={16} />, route: <RouteIcon size={16} />, stop: <MapPin size={16} /> };

function AppSection() {
  const pwa = usePwa();
  const [st, setSt] = useState<{ saved: number; total: number } | null>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported("caches" in window); // eslint-disable-line react-hooks/set-state-in-effect -- browser feature check after mount
    offlineStatus().then(setSt).catch(() => {});
  }, []);
  const ready = st && st.total > 0 && st.saved >= st.total;
  return (
    <Section title="App and offline" sub="Install Pathfinder LK on your phone or computer and keep using it with poor signal.">
      <Row label="Install the app" hint={pwa.installed ? "Installed on this device." : pwa.ios ? "On iPhone/iPad: tap Share, then “Add to Home Screen”." : pwa.canInstall ? "Adds Pathfinder LK to your home screen or app list." : "Use your browser menu: “Install app” or “Add to Home screen”."}>
        {pwa.installed ? <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[0.8125rem] font-semibold text-emerald-800">Installed</span>
          : pwa.canInstall ? <button className="btn-primary" onClick={() => promptInstall()}>Install</button> : null}
      </Row>
      <div className="py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-[12rem] flex-1">
            <div className="text-[0.9375rem] font-semibold">Save all routes for offline use</div>
            <div className="text-[0.8125rem] text-muted">
              {prog ? `Saving… ${prog[0]} of ${prog[1]} routes` : st ? `${st.saved} of ${st.total} route maps saved on this device${ready ? ": every route page works offline." : "."}` : "About 4 MB. Stops, the trip finder and route lists work offline anyway."}
            </div>
            {prog && <div className="mt-2 h-1.5 rounded bg-paper"><div className="h-1.5 rounded bg-blue transition-all" style={{ width: `${(100 * prog[0]) / prog[1]}%` }} /></div>}
          </div>
          <div className="flex gap-2">
            {!ready && <button className="btn-primary" disabled={!!prog || !supported} onClick={async () => {
              setProg([0, st?.total || 630]);
              await downloadForOffline((d, t) => setProg([d, t]));
              setProg(null); setSt(await offlineStatus());
            }}>{st?.saved ? "Save the rest" : "Save for offline"}</button>}
            {!!st?.saved && <button className="btn-ghost" disabled={!!prog} onClick={async () => { await clearOffline(); setSt(await offlineStatus()); }}>Remove</button>}
          </div>
        </div>
      </div>
      <p className="pt-3 text-[0.8125rem] text-muted">Maps show offline only the areas you have already viewed.</p>
    </Section>
  );
}

export default function SettingsPage() {
  const s = useSettings();
  const saved = useSaved();
  const recent = useRecent();
  const [stops, setStops] = useState<Stop[]>([]);
  useEffect(() => { stopsP().then(setStops); }, []);
  const home = useMemo(() => stops.find((x) => x.id === s.homeStop) || null, [stops, s.homeStop]);
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => updateSettings({ [k]: v } as Partial<Settings>);

  return (
    <Container className="py-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[16rem]">
          <h1 className="display text-[2.375rem] sm:text-[2.875rem]">Settings</h1>
          <p className="mt-1.5 text-[0.9375rem] text-muted">Make Pathfinder LK fit the way you read and travel. Saved in this browser only; changes apply straight away.</p>
        </div>
        <button className="btn-ghost" onClick={() => { if (confirm("Reset all settings to their defaults? Saved items and your home stop are kept.")) resetSettings(); }}>Reset to defaults</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <div className="space-y-4">
          <Section title="Display">
            <Row label="Text size" hint="Makes all text and spacing larger or smaller.">
              <Segmented value={s.textSize} onChange={set("textSize")} options={[["sm", "Small"], ["md", "Default"], ["lg", "Large"], ["xl", "Extra large"]]} />
            </Row>
            <Row label="Spacing" hint="Compact fits more rows on the screen.">
              <Segmented value={s.density} onChange={set("density")} options={[["comfortable", "Comfortable"], ["compact", "Compact"]]} />
            </Row>
            <Row label="Motion" hint="Map fly-to animations and smooth scrolling.">
              <Segmented value={s.motion} onChange={set("motion")} options={[["system", "Device setting"], ["reduce", "Reduce"], ["full", "Full"]]} />
            </Row>
          </Section>

          <Section title="Names and language" sub="Stop and route names come in English, Sinhala and (for some stops) Tamil.">
            <Row label="Show Sinhala names"><Switch label="Show Sinhala names" checked={s.showSi} onChange={set("showSi")} /></Row>
            <Row label="Show Tamil names"><Switch label="Show Tamil names" checked={s.showTa} onChange={set("showTa")} /></Row>
            <Row label="Name shown first" hint="Falls back to English where a name is missing.">
              <Segmented value={s.nameFirst} onChange={set("nameFirst")} options={[["en", "English"], ["si", "සිංහල"], ["ta", "தமிழ்"]]} />
            </Row>
          </Section>

          <Section title="Route and stop pages">
            <Row label="Fares"><Switch label="Fares" checked={s.showFares} onChange={set("showFares")} /></Row>
            <Row label="Fares for" hint="NTC fare tables for each bus type. Not every route has semi-luxury or luxury buses.">
              <Segmented value={s.fareService} onChange={set("fareService")} options={SERVICES.map((x) => [x.id, x.label] as [Service, string])} />
            </Row>
            <Row label="Location accuracy badges" hint="Precise / Approximate / Estimated."><Switch label="Accuracy badges" checked={s.showAccuracy} onChange={set("showAccuracy")} /></Row>
            <Row label="Community notes"><Switch label="Community notes" checked={s.showCommunity} onChange={set("showCommunity")} /></Row>
            <Row label="Nearby stops" hint="On stop pages."><Switch label="Nearby stops" checked={s.showNearby} onChange={set("showNearby")} /></Row>
          </Section>

          <Section title="Maps">
            <Row label="Map style"><Segmented value={s.mapStyle} onChange={set("mapStyle")} options={[["color", "Color"], ["bw", "B&W"]]} /></Row>
            <Row label="Estimated stops" hint="Stops placed on the road by fare stage, not found on any map."><Switch label="Estimated stops" checked={s.showEstimated} onChange={set("showEstimated")} /></Row>
            <Row label="Whole network on the home map" hint="Off keeps the map clean until you search."><Switch label="Network on home map" checked={s.homeNetwork} onChange={set("homeNetwork")} /></Row>
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Trip finder">
            <div className="py-3 first:pt-0">
              <div className="text-[0.9375rem] font-semibold">Home stop</div>
              <div className="mb-2 text-[0.8125rem] text-muted">Fills &ldquo;From&rdquo; automatically when you open the trip finder.</div>
              <div className="flex gap-2">
                <div className="flex-1"><StopPicker label="Home stop" stops={stops} value={home} onChange={(v) => updateSettings({ homeStop: v?.id ?? null })} placeholder="Search a stop…" /></div>
                {home && <button className="btn-ghost self-end" onClick={() => updateSettings({ homeStop: null })}>Clear</button>}
              </div>
            </div>
            <Row label="Trips with a change of bus" hint="Show one-change options when there is no direct bus."><Switch label="Trips with a change" checked={s.showTransfers} onChange={set("showTransfers")} /></Row>
          </Section>

          <Section title="Routes list">
            <Row label="Columns"><Checks value={s.routeCols} onChange={set("routeCols")} labels={{ via: "Via", distance: "Distance", stops: "Stops", fare: "Full fare" }} /></Row>
            <Row label="Filters"><Checks value={s.routeFilters} onChange={set("routeFilters")} labels={{ type: "Route type", province: "Province" }} /></Row>
            <Row label="Sort by"><Segmented value={s.routeSort} onChange={set("routeSort")} options={[["number", "Number"], ["fare", "Fare"], ["distance", "Distance"], ["stops", "Stops"]]} /></Row>
          </Section>

          <Section title="Stops list">
            <Row label="Columns"><Checks value={s.stopCols} onChange={set("stopCols")} labels={{ district: "District", id: "Stop ID", routes: "Routes", accuracy: "Accuracy" }} /></Row>
            <Row label="Filters"><Checks value={s.stopFilters} onChange={set("stopFilters")} labels={{ district: "District", type: "Stop type", sort: "Sort" }} /></Row>
            <Row label="Sort by"><Segmented value={s.stopSort} onChange={set("stopSort")} options={[["routes", "Busiest first"], ["name", "A – Z"]]} /></Row>
          </Section>

          <Section title="Lists">
            <Row label="Rows per page"><Segmented value={s.perPage} onChange={set("perPage")} options={[[25, "25"], [50, "50"], [100, "100"]]} /></Row>
          </Section>

          <AppSection />
          <Section title="Saved" sub="Star a trip, route or stop to keep it here and on the home page.">
            {saved.length === 0 ? <p className="py-1 text-[0.875rem] text-muted">Nothing saved yet. Use the <Star size={14} className="inline -mt-0.5" /> Save button on a route, stop or trip.</p> : saved.map((x) => (
              <div key={x.kind + x.id} className="flex items-center gap-3 py-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-tint text-blue">{ICON[x.kind]}</span>
                <Link href={savedHref(x)} className="flex-1 min-w-0"><span className="block truncate font-semibold text-blue">{x.label}</span>{x.sub && <span className="block truncate text-[0.8125rem] text-muted">{x.sub}</span>}</Link>
                <button aria-label={`Remove ${x.label}`} className="rounded-lg p-2 text-muted hover:bg-paper hover:text-red-700" onClick={() => removeSaved(x.kind, x.id)}><Trash2 size={16} /></button>
              </div>
            ))}
          </Section>

          <Section title="Recent searches">
            {recent.length === 0 ? <p className="py-1 text-[0.875rem] text-muted">No recent searches.</p> : <>
              {recent.map((x) => (
                <Link key={x.id} href={savedHref(x)} className="flex items-center gap-3 py-2.5 hover:text-blue"><MapIcon size={16} className="text-muted" /><span className="flex-1 truncate font-semibold">{x.label}</span></Link>
              ))}
              <div className="pt-3"><button className="btn-ghost" onClick={clearRecent}>Clear recent searches</button></div>
            </>}
          </Section>
        </div>
      </div>
    </Container>
  );
}
