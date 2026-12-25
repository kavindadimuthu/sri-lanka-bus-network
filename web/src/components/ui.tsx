"use client";
import { CONF_COLOR, CONF_LABEL, type Stop } from "@/lib/data";

export function ConfBadge({ c }: { c: Stop["conf"] }) {
  return (
    <span className="chip border-transparent text-white" style={{ background: CONF_COLOR[c] }} title="How precisely this stop's position is known">
      {CONF_LABEL[c]}
    </span>
  );
}

export function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Prev</button>
      <span className="text-slate-600">Page {page + 1} of {pages}</span>
      <button className="btn-ghost" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next ›</button>
    </div>
  );
}

export function Loading() {
  return <div className="p-8 text-slate-500">Loading…</div>;
}
