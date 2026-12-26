"use client";
import { useEffect, useState } from "react";

export type Me = { id: number; email: string; name: string; role: "contributor" | "admin"; photo?: string | null };
let cached: Promise<Me | null> | null = null;
const listeners = new Set<(u: Me | null) => void>();

export function fetchMe(force = false): Promise<Me | null> {
  if (!cached || force) {
    cached = fetch("/api/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { user: null })).then((j) => j.user).catch(() => null);
    cached.then((u) => listeners.forEach((l) => l(u)));
  }
  return cached;
}

export function useMe() {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    listeners.add(setUser);
    fetchMe().then((u) => { setUser(u); setLoading(false); });
    return () => { listeners.delete(setUser); };
  }, []);
  return { user, loading };
}

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  await fetchMe(true);
  window.location.href = "/";
}

export async function postJSON<T = unknown>(url: string, body: unknown, method = "POST"): Promise<T> {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j as T;
}
