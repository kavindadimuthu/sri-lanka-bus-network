"use client";
// Installable app + offline support (service worker in public/sw.js).
import { useSyncExternalStore } from "react";
import { routesP, safeId } from "@/lib/data";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type State = { canInstall: boolean; installed: boolean; online: boolean; ios: boolean };

let deferred: InstallEvent | null = null;
let state: State = { canInstall: false, installed: false, online: true, ios: false };
const SERVER: State = { canInstall: false, installed: false, online: true, ios: false };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
let started = false;

/** Called once from the layout: registers the service worker and listens for install / connection events. */
export function startPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  set({ installed: standalone, online: navigator.onLine, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone });
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; set({ canInstall: true }); });
  window.addEventListener("appinstalled", () => { deferred = null; set({ canInstall: false, installed: true }); });
  window.addEventListener("online", () => set({ online: true }));
  window.addEventListener("offline", () => set({ online: false }));
  if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    // after a new deploy, ask the service worker to re-save the page shells (they name this build's files)
    navigator.serviceWorker.ready.then((reg) => {
      const build = [...document.scripts].map((s) => s.src).filter((s) => s.includes("/_next/static/")).sort().join("|");
      let last = "";
      try { last = localStorage.getItem("pf_build") || ""; } catch { /* ignore */ }
      if (navigator.onLine && build && build !== last) {
        reg.active?.postMessage("refresh-shells");
        try { localStorage.setItem("pf_build", build); } catch { /* ignore */ }
      }
    }).catch(() => {});
  }
}

export function usePwa(): State {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => SERVER);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  set({ canInstall: false });
  return outcome === "accepted";
}

const DATA = "pf-data";
const shapeUrl = (id: string) => `/data/shapes/${encodeURIComponent(safeId(id))}.json`;

/** How many route shapes are saved on this device, out of how many. */
export async function offlineStatus(): Promise<{ saved: number; total: number }> {
  if (!("caches" in window)) return { saved: 0, total: 0 };
  const routes = await routesP();
  const keys = await (await caches.open(DATA)).keys();
  const have = new Set(keys.map((k) => new URL(k.url).pathname));
  return { saved: routes.filter((r) => have.has(decodeURIComponent(shapeUrl(r.id))) || have.has(shapeUrl(r.id))).length, total: routes.length };
}

/** Saves every route's road shape, the timetables and the data files, so all route pages work without a connection. */
export async function downloadForOffline(onProgress: (done: number, total: number) => void): Promise<void> {
  const cache = await caches.open(DATA);
  for (const f of ["/data/meta.json", "/data/stops.json", "/data/routes.json", "/data/seq.json", "/data/overview.json"]) await cache.add(f).catch(() => {});
  const routes = await routesP();
  const urls = [...routes.map((r) => shapeUrl(r.id)), ...routes.filter((r) => r.tt).map((r) => `/data/timetables/${encodeURIComponent(safeId(r.id))}.json`)];
  let done = 0;
  const queue = [...urls];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      if (!(await cache.match(u))) await cache.add(u).catch(() => {});
      onProgress(++done, urls.length);
    }
  }));
  await import("maplibre-gl").catch(() => {}); // load the map code so it is saved too
  reportAssets();
  navigator.serviceWorker?.controller?.postMessage("refresh-shells"); // and the page shells
}

/** Tells the service worker which app files this page loaded, so they are saved for offline use. */
export function reportAssets() {
  const ctl = navigator.serviceWorker?.controller;
  if (!ctl) return;
  const urls = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.includes("/_next/static/"));
  if (urls.length) ctl.postMessage({ type: "cache-assets", urls });
}

export async function clearOffline(): Promise<void> {
  for (const k of await caches.keys()) if (k.startsWith("pf-")) await caches.delete(k);
}
