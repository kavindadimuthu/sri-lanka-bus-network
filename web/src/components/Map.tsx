"use client";
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";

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
};

const SL_BOUNDS: [[number, number], [number, number]] = [[5.85, 79.5], [9.9, 81.95]];

export default function Map({ lines = [], points = [], fitKey, fitTo, pick, onPick, className = "h-96" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const pickMarker = useRef<Leaflet.Marker | null>(null);
  const onPickRef = useRef(onPick);
  const lastFit = useRef<string | undefined>(undefined);
  const drawRef = useRef<() => void>(() => {});

  useEffect(() => {
    let dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current || map.current) return;
      const Lf = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      L.current = Lf;
      const m = Lf.map(el.current, { preferCanvas: true, zoomControl: true, attributionControl: true }).fitBounds(SL_BOUNDS);
      Lf.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
      m.on("click", (e: Leaflet.LeafletMouseEvent) => onPickRef.current?.(e.latlng.lat, e.latlng.lng));
      layer.current = Lf.layerGroup().addTo(m);
      map.current = m;
      (el.current as unknown as { __map?: Leaflet.Map }).__map = m; // handy for debugging in the browser console
      drawRef.current();
    });
    return () => { dead = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const Lf = L.current, m = map.current, g = layer.current;
    if (!Lf || !m || !g) return;
    g.clearLayers();
    const renderer = Lf.canvas({ padding: 0.3 });
    for (const ln of lines) {
      const pl = Lf.polyline(ln.coords, { color: ln.color || "#0f766e", weight: ln.weight ?? 4, opacity: ln.opacity ?? 0.85, renderer });
      if (ln.tooltip) pl.bindTooltip(ln.tooltip, { sticky: true });
      if (ln.onClick) pl.on("click", (e) => { Lf.DomEvent.stopPropagation(e); ln.onClick!(); });
      pl.addTo(g);
    }
    for (const p of points) {
      const c = Lf.circleMarker([p.lat, p.lon], {
        radius: p.radius ?? 5, color: p.ring ? "#111827" : "#fff", weight: p.ring ? 3 : 1.5,
        fillColor: p.color || "#0f766e", fillOpacity: 1, renderer,
      });
      if (p.label) c.bindTooltip(p.label);
      if (p.onClick) c.on("click", (e) => { Lf.DomEvent.stopPropagation(e); p.onClick!(); });
      c.addTo(g);
    }
    if (pick) {
      if (!pickMarker.current) {
        pickMarker.current = Lf.marker([pick.lat, pick.lon], {
          draggable: true,
          icon: Lf.divIcon({ className: "", html: '<div style="font-size:30px;line-height:30px;transform:translate(-4px,-26px)">📍</div>', iconSize: [24, 30] }),
        }).addTo(m);
        pickMarker.current.on("dragend", () => {
          const ll = pickMarker.current!.getLatLng();
          onPickRef.current?.(ll.lat, ll.lng);
        });
      } else pickMarker.current.setLatLng([pick.lat, pick.lon]);
    } else if (pickMarker.current) { pickMarker.current.remove(); pickMarker.current = null; }
    if (fitKey !== undefined && fitKey !== lastFit.current) {
      const pts: [number, number][] = fitTo ?? [...lines.flatMap((l) => l.coords), ...points.map((p) => [p.lat, p.lon] as [number, number])];
      if (pts.length) {
        lastFit.current = fitKey;
        if (pts.length === 1) m.setView(pts[0], 15);
        else m.fitBounds(Lf.latLngBounds(pts), { padding: [24, 24], maxZoom: 16 });
      }
    }
  }

  useEffect(() => {
    onPickRef.current = onPick;
    drawRef.current = draw; // the map loads asynchronously and draws with the latest props once ready
    draw();                 // redraw on every prop change (cheap: canvas renderer)
  });

  return <div ref={el} className={`w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 z-0 ${className}`} />;
}
