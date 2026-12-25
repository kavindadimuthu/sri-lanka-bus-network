import { sql, ready } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/admin";

// Columns of the dataset's review/reviews.csv (scripts/review_lib.py REVIEW_FIELDS), then web-only columns.
const REVIEW_FIELDS = ["review_id", "created_utc", "reviewer", "dataset_version", "target_type", "target_id", "verdict",
  "reasons", "note", "sug_lat", "sug_lon", "sug_name_si", "sug_name_en", "sug_name_ta", "sug_stop_type", "sug_same_as",
  "sug_separate", "sample", "snap_lat", "snap_lon", "snap_name_si", "snap_name_en", "snap_stop_type", "snap_stop_id"];
const EXTRA = ["web_status", "web_admin_note", "web_reviewed_by", "web_reviewed_utc", "web_target_label"];

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (a instanceof Response) return a;
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "";
  const format = u.searchParams.get("format") === "json" ? "json" : "csv";
  await ready();
  const rows = await sql()`
    select s.*, u.name as user_name, r.name as reviewer_name
    from submissions s join users u on u.id = s.user_id left join users r on r.id = s.reviewed_by
    where (${status} = '' or s.status = ${status}) order by s.id`;
  const out = rows.map((s) => {
    const raw = s.snapshot;
    const snap = (typeof raw === "string" ? JSON.parse(raw) : raw || {}) as Record<string, unknown>;
    return {
      review_id: `W${String(s.id).padStart(6, "0")}`,
      created_utc: new Date(s.created_at).toISOString().replace(/\.\d+Z$/, "Z"),
      reviewer: `web:${s.user_id}:${s.user_name}`,
      dataset_version: s.dataset_version || "",
      target_type: s.target_type, target_id: s.target_id || "",
      verdict: s.verdict === "comment" ? "suspect" : s.verdict,
      reasons: (s.reasons || []).join(";"),
      note: (s.verdict === "comment" ? "[comment] " : "") + (s.note || ""),
      sug_lat: s.sug_lat ?? "", sug_lon: s.sug_lon ?? "", sug_name_si: s.sug_name_si || "", sug_name_en: s.sug_name_en || "",
      sug_name_ta: s.sug_name_ta || "", sug_stop_type: s.sug_stop_type || "", sug_same_as: s.sug_same_as || "",
      sug_separate: "", sample: "",
      snap_lat: snap.lat ?? "", snap_lon: snap.lon ?? "", snap_name_si: snap.name_si ?? "", snap_name_en: snap.name_en ?? "",
      snap_stop_type: snap.stop_type ?? "", snap_stop_id: snap.stop_id ?? "",
      web_status: s.status, web_admin_note: s.admin_note || "", web_reviewed_by: s.reviewer_name || "",
      web_reviewed_utc: s.reviewed_at ? new Date(s.reviewed_at).toISOString() : "", web_target_label: s.target_label || "",
    } as Record<string, unknown>;
  });
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    return new Response(JSON.stringify(out, null, 1), {
      headers: { "content-type": "application/json", "content-disposition": `attachment; filename="web_contributions_${stamp}.json"` },
    });
  }
  const cols = [...REVIEW_FIELDS, ...EXTRA];
  const body = [cols.join(","), ...out.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
  return new Response(body, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="web_contributions_${stamp}.csv"` },
  });
}
