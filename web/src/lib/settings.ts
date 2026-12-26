"use client";
// Personal display settings, saved items and recent searches. Kept in the browser (localStorage) only:
// nothing here is sent to the server.
import { useSyncExternalStore } from "react";
import { safeId, type Service } from "@/lib/data";

export type Settings = {
  textSize: "sm" | "md" | "lg" | "xl";
  density: "comfortable" | "compact";
  motion: "system" | "reduce" | "full";
  showSi: boolean;
  showTa: boolean;
  nameFirst: "en" | "si" | "ta";
  routeCols: { via: boolean; distance: boolean; stops: boolean; fare: boolean };
  routeFilters: { type: boolean; province: boolean };
  routeSort: "number" | "fare" | "distance" | "stops";
  stopCols: { district: boolean; id: boolean; routes: boolean; accuracy: boolean };
  stopFilters: { district: boolean; type: boolean; sort: boolean };
  stopSort: "routes" | "name";
  perPage: 25 | 50 | 100;
  showFares: boolean;
  fareService: Service;
  showAccuracy: boolean;
  showCommunity: boolean;
  showNearby: boolean;
  mapStyle: "color" | "bw";
  showEstimated: boolean;
  homeNetwork: boolean;
  homeStop: string | null;
  showTransfers: boolean;
};

export const DEFAULTS: Settings = {
  textSize: "md", density: "comfortable", motion: "system",
  showSi: true, showTa: true, nameFirst: "en",
  routeCols: { via: true, distance: true, stops: true, fare: true },
  routeFilters: { type: true, province: true },
  routeSort: "number",
  stopCols: { district: true, id: true, routes: true, accuracy: true },
  stopFilters: { district: true, type: true, sort: true },
  stopSort: "routes",
  perPage: 50,
  showFares: true, fareService: "normal", showAccuracy: true, showCommunity: true, showNearby: true,
  mapStyle: "color", showEstimated: true, homeNetwork: true,
  homeStop: null, showTransfers: true,
};

const KEY = "pf_settings";
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function read(): Settings {
  if (cache) return cache;
  let s: Partial<Settings> = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { s = {}; }
  // the map style used to live in its own key
  try { const m = localStorage.getItem("pf_map_style"); if (m === "bw" || m === "color") s.mapStyle ??= m; } catch { /* ignore */ }
  cache = {
    ...DEFAULTS, ...s,
    routeCols: { ...DEFAULTS.routeCols, ...s.routeCols }, routeFilters: { ...DEFAULTS.routeFilters, ...s.routeFilters },
    stopCols: { ...DEFAULTS.stopCols, ...s.stopCols }, stopFilters: { ...DEFAULTS.stopFilters, ...s.stopFilters },
  };
  return cache;
}

function write(s: Settings) {
  cache = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem("pf_map_style", s.mapStyle); } catch { /* private mode */ }
  applyToDocument(s);
  listeners.forEach((l) => l());
}

export function getSettings(): Settings {
  return typeof window === "undefined" ? DEFAULTS : read();
}
export function updateSettings(patch: Partial<Settings>) { write({ ...read(), ...patch }); }
export function resetSettings() { write({ ...DEFAULTS, homeStop: read().homeStop }); }

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; l(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
}

/** Current settings; re-renders when they change (also in other tabs). Defaults during server rendering. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULTS);
}

/** Text size, spacing and motion are applied as attributes on <html> so plain CSS can react to them. */
export function applyToDocument(s: Settings = read()) {
  const h = document.documentElement;
  h.dataset.text = s.textSize;
  h.dataset.density = s.density;
  h.dataset.motion = s.motion;
}

export function reducedMotion(): boolean {
  const m = getSettings().motion;
  if (m === "reduce") return true;
  if (m === "full") return false;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// ---------------------------------------------------------------- saved items and recent searches
export type SavedItem = { kind: "trip" | "route" | "stop"; id: string; label: string; sub?: string; at: number };
const SAVED = "pf_saved", RECENT = "pf_recent";
const savedListeners = new Set<() => void>();
let savedCache: SavedItem[] | null = null, recentCache: SavedItem[] | null = null;
const EMPTY: SavedItem[] = [];

function readList(key: string): SavedItem[] {
  try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function writeList(key: string, list: SavedItem[]) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* private mode */ }
  if (key === SAVED) savedCache = list; else recentCache = list;
  savedListeners.forEach((l) => l());
}
function subSaved(l: () => void) {
  savedListeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key === SAVED) { savedCache = null; l(); } if (e.key === RECENT) { recentCache = null; l(); } };
  window.addEventListener("storage", onStorage);
  return () => { savedListeners.delete(l); window.removeEventListener("storage", onStorage); };
}
const getSaved = () => (savedCache ??= readList(SAVED));
const getRecent = () => (recentCache ??= readList(RECENT));

export const useSaved = () => useSyncExternalStore(subSaved, getSaved, () => EMPTY);
export const useRecent = () => useSyncExternalStore(subSaved, getRecent, () => EMPTY);
export const isSaved = (list: SavedItem[], kind: SavedItem["kind"], id: string) => list.some((x) => x.kind === kind && x.id === id);

export function toggleSaved(item: Omit<SavedItem, "at">) {
  const list = getSaved();
  writeList(SAVED, isSaved(list, item.kind, item.id) ? list.filter((x) => !(x.kind === item.kind && x.id === item.id)) : [{ ...item, at: Date.now() }, ...list].slice(0, 100));
}
export function removeSaved(kind: SavedItem["kind"], id: string) {
  writeList(SAVED, getSaved().filter((x) => !(x.kind === kind && x.id === id)));
}
export function addRecent(item: Omit<SavedItem, "at">) {
  writeList(RECENT, [{ ...item, at: Date.now() }, ...getRecent().filter((x) => !(x.kind === item.kind && x.id === item.id))].slice(0, 8));
}
export function clearRecent() { writeList(RECENT, []); }

export function savedHref(x: SavedItem) {
  if (x.kind === "route") return `/routes/${safeId(x.id)}`;
  if (x.kind === "stop") return `/stops/${x.id}`;
  const [f, t] = x.id.split(">");
  return `/?from=${f}&to=${t}`;
}
