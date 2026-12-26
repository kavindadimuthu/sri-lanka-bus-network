"use client";
// Interactive map: MapLibre GL with OpenFreeMap vector styles (free, no key).
// Lines and points come in as [lat, lon]; the map draws them as GeoJSON layers on top of the base style.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type * as ML from "maplibre-gl";
import { LocateFixed, Minus, Plus } from "@/components/icons";
import { getSettings, reducedMotion, updateSettings } from "@/lib/settings";

export type MapLine = { id: string; coords: [number, number][]; color?: string; weight?: number; opacity?: number; tooltip?: string; onClick?: () => void };
export type MapPoint = { id: string; lat: number; lon: number; color?: string; radius?: number; label?: string; onClick?: () => void; ring?: boolean };
type Props = {
  lines?: MapLine[];
  points?: MapPoint[];
  fitKey?: string;            // refit the view when this changes
  fitTo?: [number, number][]; // points to fit (defaults to all lines and points)
  pick?: { lat: number; lon: number } | null;
  onPick?: (lat: number, lon: number) => void;
  className?: string;
  panel?: { title: string; sub?: string; icon?: ReactNode }; // label card, top left
  legend?: ReactNode;                                       // bottom left
};

const STYLES = { color: "https://tiles.openfreemap.org/styles/bright", bw: "https://tiles.openfreemap.org/styles/positron" };
type Mode = keyof typeof STYLES;
const SL_BOUNDS: [[number, number], [number, number]] = [[79.5, 5.85], [81.95, 9.9]];
const BLUE = "#1b55b2";

function readMode(): Mode {
  return getSettings().mapStyle;
}

export default function Map({ lines = [], points = [], fitKey, fitTo, pick, onPick, className = "h-96", panel, legend }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof ML | null>(null);
  const map = useRef<ML.Map | null>(null);
  const ready = useRef(false);
  const marker = useRef<ML.Marker | null>(null);
  const meMarker = useRef<ML.Marker | null>(null);
  const popup = useRef<ML.Popup | null>(null);
  const lastFit = useRef<string | undefined>(undefined);
  const props = useRef({ lines, points, fitKey, fitTo, pick, onPick });
  const [mode, setMode] = useState<Mode>("color");

  // ---- create the map once
  useEffect(() => {
    let dead = false;
    const initial = readMode();
    setMode(initial); // eslint-disable-line react-hooks/set-state-in-effect -- reads the saved map style after mount
    import("maplibre-gl").then((m) => {
      if (dead || !el.current || map.current) return;
      const L = ((m as unknown as { default?: typeof ML }).default ?? m) as typeof ML;
      lib.current = L;
      try { L.setWorkerUrl("/maplibre-gl-worker.mjs"); } catch { /* already set */ }
      const mp = new L.Map({
        container: el.current, style: STYLES[initial], bounds: SL_BOUNDS, fitBoundsOptions: { padding: 20 },
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
      });
      mp.touchZoomRotate.disableRotation();
      const ro = new ResizeObserver(() => mp.resize()); // the box can change size without a window resize
      ro.observe(el.current);
      mp.on("remove", () => ro.disconnect());
      map.current = mp;
      (el.current as unknown as { __map?: ML.Map }).__map = mp; // handy for debugging in the browser console
      popup.current = new L.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
      mp.on("style.load", () => { addLayers(); ready.current = true; sync(); });
      mp.on("click", (e) => {
        const hit = mp.queryRenderedFeatures(e.point, { layers: ["pf-points", "pf-lines"].filter((l) => mp.getLayer(l)) });
        const f = hit[0];
        if (f) {
          const id = String(f.properties?.id);
          if (f.layer.id === "pf-points") props.current.points.find((p) => p.id === id)?.onClick?.();
          else props.current.lines.find((l) => l.id === id)?.onClick?.();
          if (props.current.points.find((p) => p.id === id)?.onClick || props.current.lines.find((l) => l.id === id)?.onClick) return;
        }
        props.current.onPick?.(e.lngLat.lat, e.lngLat.lng);
      });
      for (const layer of ["pf-points", "pf-lines"]) {
        mp.on("mousemove", layer, (e) => {
          const f = e.features?.[0];
          const label = f?.properties?.label;
          const clickable = f?.properties?.click;
          mp.getCanvas().style.cursor = clickable ? "pointer" : "";
          if (label) popup.current!.setLngLat(e.lngLat).setText(String(label)).addTo(mp);
        });
        mp.on("mouseleave", layer, () => { mp.getCanvas().style.cursor = ""; popup.current!.remove(); });
      }
    });
    return () => { dead = true; map.current?.remove(); map.current = null; ready.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addLayers() {
    const mp = map.current!;
    const empty = { type: "FeatureCollection" as const, features: [] };
    if (!mp.getSource("pf-lines")) mp.addSource("pf-lines", { type: "geojson", data: empty });
    if (!mp.getSource("pf-points")) mp.addSource("pf-points", { type: "geojson", data: empty });
    if (!mp.getLayer("pf-lines")) mp.addLayer({
      id: "pf-lines", type: "line", source: "pf-lines", layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": ["get", "color"], "line-width": ["get", "w"], "line-opacity": ["get", "o"] },
    });
    if (!mp.getLayer("pf-points")) mp.addLayer({
      id: "pf-points", type: "circle", source: "pf-points",
      paint: {
        "circle-color": ["get", "color"], "circle-radius": ["get", "r"],
        "circle-stroke-color": ["get", "sc"], "circle-stroke-width": ["get", "sw"],
      },
    });
  }

  function sync() {
    const mp = map.current, L = lib.current;
    if (!mp || !L || !ready.current) return;
    const { lines, points, fitKey, fitTo, pick } = props.current;
    (mp.getSource("pf-lines") as ML.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: lines.map((l) => ({
        type: "Feature", properties: { id: l.id, color: l.color || BLUE, w: l.weight ?? 4, o: l.opacity ?? 0.9, label: l.tooltip || "", click: !!l.onClick },
        geometry: { type: "LineString", coordinates: l.coords.map(([a, b]) => [b, a]) },
      })),
    });
    (mp.getSource("pf-points") as ML.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: points.map((p) => ({
        type: "Feature", properties: {
          id: p.id, color: p.color || BLUE, r: p.radius ?? 5, sc: p.ring ? "#102647" : "#ffffff", sw: p.ring ? 3 : 1.5,
          label: p.label || "", click: !!p.onClick,
        },
        geometry: { type: "Point", coordinates: [p.lon, p.lat] },
      })),
    });
    if (pick) {
      if (!marker.current) {
        marker.current = new L.Marker({ draggable: true, color: "#dc2626" }).setLngLat([pick.lon, pick.lat]).addTo(mp);
        marker.current.on("dragend", () => { const ll = marker.current!.getLngLat(); props.current.onPick?.(ll.lat, ll.lng); });
      } else marker.current.setLngLat([pick.lon, pick.lat]);
    } else if (marker.current) { marker.current.remove(); marker.current = null; }
    if (fitKey !== undefined && fitKey !== lastFit.current) {
      const pts: [number, number][] = fitTo ?? [...lines.flatMap((l) => l.coords), ...points.map((p) => [p.lat, p.lon] as [number, number])];
      if (pts.length) {
        lastFit.current = fitKey;
        if (pts.length === 1) mp.jumpTo({ center: [pts[0][1], pts[0][0]], zoom: 15 });
        else {
          const b = new L.LngLatBounds([pts[0][1], pts[0][0]], [pts[0][1], pts[0][0]]);
          pts.forEach(([a, c]) => b.extend([c, a]));
          mp.fitBounds(b, { padding: 44, maxZoom: 15, duration: reducedMotion() ? 0 : 600 });
        }
      }
    }
  }

  useEffect(() => {
    props.current = { lines, points, fitKey, fitTo, pick, onPick };
    sync();
  });

  function switchMode(m: Mode) {
    if (m === mode) return;
    setMode(m);
    updateSettings({ mapStyle: m });
    ready.current = false;
    map.current?.setStyle(STYLES[m]);
  }

  function locate() {
    if (!navigator.geolocation || !map.current || !lib.current) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const ll: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      const dot = document.createElement("div");
      dot.className = "h-4 w-4 rounded-full border-[3px] border-white bg-blue shadow-[0_0_0_6px_rgba(27,85,178,0.25)]";
      meMarker.current?.remove();
      meMarker.current = new lib.current!.Marker({ element: dot }).setLngLat(ll).addTo(map.current!);
      map.current!.flyTo({ center: ll, zoom: 14, duration: reducedMotion() ? 0 : undefined });
    }, () => {}, { enableHighAccuracy: true, timeout: 10000 });
  }

  const ctl = "grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-ink shadow-sm hover:bg-blue-tint";
  return (
    <div className={`relative w-full overflow-hidden rounded-[19px] border border-line bg-[#e8f0fb] ${className}`}>
      <div className="absolute inset-0"><div ref={el} className="h-full w-full" /></div>
      {panel && (
        <div className="absolute left-3 top-3 z-10 flex items-center gap-2.5 rounded-xl border border-line bg-white/95 px-3 py-2 shadow-sm">
          {panel.icon && <span className="grid h-7 w-7 place-items-center rounded-lg bg-blue-tint text-blue">{panel.icon}</span>}
          <span><span className="block text-[0.8125rem] font-bold leading-tight">{panel.title}</span>{panel.sub && <span className="block text-[0.7188rem] text-muted">{panel.sub}</span>}</span>
        </div>
      )}
      <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
        <div className="flex rounded-xl border border-line bg-white p-1 text-[0.7812rem] font-semibold shadow-sm">
          {(["color", "bw"] as Mode[]).map((m) => (
            <button key={m} onClick={() => switchMode(m)} className={`rounded-lg px-2.5 py-1 ${mode === m ? "bg-blue-tint text-ink" : "text-muted hover:text-ink"}`}>{m === "color" ? "Color" : "B&W"}</button>
          ))}
        </div>
        <button className={ctl} aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><Plus size={17} /></button>
        <button className={ctl} aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><Minus size={17} /></button>
        <button className={ctl} aria-label="Show my location" onClick={locate}><LocateFixed size={17} /></button>
      </div>
      {legend && <div className="absolute bottom-3 left-3 z-10 rounded-xl border border-line bg-white/95 px-3 py-2 text-[0.7812rem] shadow-sm">{legend}</div>}
    </div>
  );
}
