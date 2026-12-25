"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { fetchMe, postJSON } from "@/lib/me";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const sp = useSearchParams();
  const next = sp.get("next") || "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const [f, setF] = useState({ name: "", email: "", password: "", website: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await postJSON(`/api/auth/${mode}`, f);
      await fetchMe(true);
      window.location.href = safeNext;
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-sm px-4 py-10">
      <form onSubmit={submit} className="card p-6 space-y-3">
        <h1 className="text-lg font-semibold">{mode === "login" ? "Log in" : "Create a contributor account"}</h1>
        {mode === "register" && <p className="text-xs text-slate-600">Help fix stops and routes for everyone. Your name is shown with your contributions; your email is only seen by the maintainers. See <Link className="underline" href="/privacy">Privacy</Link>.</p>}
        {mode === "register" && <div><label className="label">Name</label><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></div>}
        <div><label className="label">Email</label><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></div>
        <div><label className="label">Password{mode === "register" ? " (8+ characters)" : ""}</label><input className="input" type="password" required minLength={mode === "register" ? 8 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={mode === "login" ? "current-password" : "new-password"} /></div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-hidden="true" />
        {err && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{err}</div>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
        <p className="text-xs text-slate-600 text-center">
          {mode === "login" ? <>No account? <Link className="underline" href={`/register?next=${encodeURIComponent(safeNext)}`}>Create one</Link></> : <>Have an account? <Link className="underline" href={`/login?next=${encodeURIComponent(safeNext)}`}>Log in</Link></>}
        </p>
      </form>
    </div>
  );
}
