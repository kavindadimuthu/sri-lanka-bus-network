"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { fetchMe, postJSON } from "@/lib/me";
import { ArrowRight } from "@/components/icons";

/** Line art for the left panel of the log-in / sign-up card. */
function Lines() {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 480" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs><pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#ffffff14" /></pattern></defs>
      <rect width="400" height="480" fill="url(#dots)" />
      <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 220 L70 220 L210 80 L400 80" stroke="#3b74d8" />
        <path d="M0 322 L80 322 L160 242 L280 242 L330 192 L400 192" stroke="#8fb6ff" />
        <path d="M0 390 L40 390 L160 270 L300 270 L400 170" stroke="#6ea0f5" />
        <path d="M50 480 L170 360 L270 360 L400 230" stroke="#ffffff" strokeWidth="4" />
        <path d="M200 480 L320 360 L400 360" stroke="#3b74d8" />
      </g>
      <g fill="#14336d" stroke="#ffffff" strokeWidth="3">
        {[[80, 322], [160, 242], [210, 195], [305, 195], [170, 360], [270, 360]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" />)}
      </g>
    </svg>
  );
}

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const sp = useSearchParams();
  const next = sp.get("next") || "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const [f, setF] = useState({ name: "", email: "", password: "", website: "" });
  const [show, setShow] = useState(false);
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
  const login = mode === "login";
  return (
    <div className="mx-auto max-w-[960px] px-5 py-8 sm:py-12">
      <div className="card grid overflow-hidden md:grid-cols-[400px_1fr]">
        <div className="relative hidden md:block min-h-[480px] bg-gradient-to-br from-[#10294f] via-[#163a78] to-[#2a64c4]"><Lines /></div>
        <form onSubmit={submit} className="p-7 sm:p-12 space-y-4">
          <div>
            <h1 className="display text-[2.75rem]">{login ? "Log in" : "Create account"}</h1>
            <p className="mt-2 text-[0.9375rem] text-muted">
              {login ? "Use your Pathfinder LK account to manage your contributions." : <>Help fix stops and routes for everyone. Your name is shown with your contributions; your email is only seen by the maintainers. See <Link className="font-semibold text-blue" href="/privacy">Privacy</Link>.</>}
            </p>
          </div>
          {!login && <div><label className="label">Name</label><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" placeholder="Your name" /></div>}
          <div><label className="label">Email address</label><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" placeholder="you@example.com" /></div>
          <div>
            <label className="label">Password{login ? "" : " (8+ characters)"}</label>
            <div className="relative">
              <input className="input pr-16" type={show ? "text" : "password"} required minLength={login ? 1 : 8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={login ? "current-password" : "new-password"} />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[0.8125rem] font-semibold text-blue">{show ? "Hide" : "Show"}</button>
            </div>
          </div>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-hidden="true" />
          {err && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</div>}
          <button className="btn-primary w-full justify-between py-3 text-[0.9375rem]" disabled={busy}>{busy ? "Please wait…" : login ? "Log in" : "Create account"}<ArrowRight size={17} /></button>
          <p className="border-t border-line pt-4 text-[0.875rem] text-muted">
            {login ? <>New to Pathfinder LK? <Link className="font-semibold text-blue" href={`/register?next=${encodeURIComponent(safeNext)}`}>Register</Link></> : <>Already have an account? <Link className="font-semibold text-blue" href={`/login?next=${encodeURIComponent(safeNext)}`}>Log in</Link></>}
          </p>
        </form>
      </div>
    </div>
  );
}
