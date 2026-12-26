import "server-only";
// Validation for admin-made announcements and missions, and the release credit type.

const KINDS = new Set(["info", "release", "important"]);
const MISSION_KINDS = new Set(["stops", "route", "district"]);

export type Credit = { user_id: number; name: string; public: boolean; accepted: number };

export function parseAnnouncement(b: Record<string, unknown>) {
  const title = String(b.title || "").trim().slice(0, 140);
  if (title.length < 3) return { error: "Give the announcement a title." } as const;
  const kind = KINDS.has(String(b.kind)) ? String(b.kind) : "info";
  const link = String(b.link || "").trim().slice(0, 300) || null;
  if (link && !/^(\/|https:\/\/)/.test(link)) return { error: "Links must start with / or https://" } as const;
  const days = Number(b.days);
  return {
    title, body: String(b.body || "").trim().slice(0, 2000) || null, link, kind, pinned: !!b.pinned,
    expires_at: Number.isFinite(days) && days > 0 ? new Date(Date.now() + days * 86400e3) : null,
  } as const;
}

export function parseMission(b: Record<string, unknown>) {
  const title = String(b.title || "").trim().slice(0, 140);
  if (title.length < 3) return { error: "Give the mission a title." } as const;
  const kind = String(b.kind || "");
  if (!MISSION_KINDS.has(kind)) return { error: "Choose what the mission covers." } as const;
  const targets = (Array.isArray(b.targets) ? b.targets : String(b.targets || "").split(/[\s,]+/))
    .map((x) => String(x).trim()).filter(Boolean).slice(0, 300);
  if (!targets.length) return { error: "Add at least one stop ID, route number or district." } as const;
  return { title, description: String(b.description || "").trim().slice(0, 1000) || null, kind, targets, active: b.active !== false } as const;
}

