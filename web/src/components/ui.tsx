"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Stop } from "@/lib/data";
import { ChevronRight } from "@/components/icons";

const CONF: Record<Stop["conf"], { label: string; cls: string; dot: string }> = {
  h: { label: "Precise", cls: "bg-emerald-50 text-emerald-800 border-emerald-100", dot: "bg-emerald-600" },
  m: { label: "Approximate", cls: "bg-amber-50 text-amber-800 border-amber-100", dot: "bg-amber-500" },
  l: { label: "Estimated", cls: "bg-violet-50 text-violet-800 border-violet-100", dot: "bg-violet-600" },
  e: { label: "Unknown", cls: "bg-slate-50 text-slate-700 border-slate-200", dot: "bg-slate-400" },
};

export function ConfBadge({ c }: { c: Stop["conf"] }) {
  const x = CONF[c];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.7188rem] font-semibold ${x.cls}`} title="How precisely this stop's position is known">
      <span className={`h-1.5 w-1.5 rounded-full ${x.dot}`} />{x.label}
    </span>
  );
}

export function RouteChip({ id, dark = false }: { id: string; dark?: boolean }) {
  return <span className={dark ? "inline-flex rounded-md bg-navy px-2 py-1 font-mono text-[0.8125rem] font-bold text-white" : "route-chip"}>{id}</span>;
}

/** Network line art used behind page banners. */
function NetworkArt() {
  return (
    <svg className="pointer-events-none absolute inset-y-0 right-0 h-full w-[60%] opacity-40" viewBox="0 0 600 160" preserveAspectRatio="xMaxYMid slice" aria-hidden>
      <g fill="none" stroke="#8fb6ff" strokeWidth="1.6">
        <path d="M40 150 L120 90 L230 90 L300 40 L420 40 L520 120 L600 120" />
        <path d="M120 150 L180 120 L300 120 L360 70 L470 70 L560 20" />
        <path d="M260 160 L260 110 L330 110 L380 150 L600 150" />
      </g>
      <g fill="#10294f" stroke="#8fb6ff" strokeWidth="1.6">
        {[[120, 90], [230, 90], [300, 40], [420, 40], [520, 120], [180, 120], [300, 120], [360, 70], [470, 70], [330, 110], [380, 150]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" />)}
      </g>
    </svg>
  );
}

export function PageBanner({ title, subtitle, stat, children }: {
  title: string; subtitle?: ReactNode; stat?: { value: string; label: string; icon?: ReactNode }; children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-r from-[#15326a] via-[#183d80] to-[#2059b8] px-6 py-6 sm:px-8 sm:py-7 text-white">
      <NetworkArt />
      <div className="relative flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[14rem]">
          <h1 className="text-[2.125rem] sm:text-[2.75rem] font-extrabold tracking-[-0.055em] leading-none">{title}</h1>
          {subtitle && <p className="mt-2 text-[0.9375rem] text-[#dbe8ff]">{subtitle}</p>}
          {children}
        </div>
        {stat && (
          <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-2.5 text-ink shadow-sm">
            {stat.icon && <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-tint text-blue">{stat.icon}</span>}
            <span><span className="block text-[1.375rem] font-extrabold tracking-tight leading-none">{stat.value}</span><span className="text-[0.7188rem] text-muted">{stat.label}</span></span>
          </div>
        )}
      </div>
    </section>
  );
}

export function StatStrip({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="card grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(0,1fr))] divide-line sm:divide-x">
      {items.map(([k, v]) => (
        <div key={k} className="px-4 py-3">
          <div className="text-[0.7812rem] text-muted">{k}</div>
          <div className="text-[1.375rem] font-extrabold tracking-[-0.03em]">{v}</div>
        </div>
      ))}
    </div>
  );
}

export function Breadcrumb({ items }: { items: [string, string | null][] }) {
  return (
    <div className="border-b border-line bg-[#f7f9fd]">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 py-2.5 text-[0.8125rem] text-muted flex items-center gap-1.5">
        {items.map(([t, h], i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-soft">/</span>}
            {h ? <Link className="hover:text-blue" href={h}>{t}</Link> : <span className="text-ink">{t}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CardHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
      <div><h2 className="text-[1.1875rem] font-bold tracking-[-0.03em]">{title}</h2>{sub && <p className="text-[0.8125rem] text-muted">{sub}</p>}</div>
      {right}
    </div>
  );
}

export function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <button className="btn-ghost px-3 py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
      <span className="text-muted tabular-nums">Page {page + 1} of {pages}</span>
      <button className="btn-ghost px-3 py-1.5" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}

export function RowArrow() {
  return <ChevronRight size={16} className="text-blue" />;
}

export function Loading() {
  return <div className="mx-auto max-w-[1280px] px-5 sm:px-8 py-10 text-muted">Loading…</div>;
}

export const Container = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`mx-auto max-w-[1280px] px-5 sm:px-8 ${className}`}>{children}</div>
);

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative block">
      <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input className="input pl-10" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Select({ value, onChange, children, label }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string }) {
  return (
    <label className="relative block">
      <select aria-label={label} className="input appearance-none pr-9 font-medium" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
      <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
    </label>
  );
}
