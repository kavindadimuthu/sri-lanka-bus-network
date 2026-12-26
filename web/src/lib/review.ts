// Contribution model, shared by the forms and the API. Mirrors the dataset's review/ format
// (scripts/review_lib.py) so contributions can be exported straight into the review pipeline.
export const VERDICTS = {
  verified: "Correct: I confirm this is right",
  suspect: "Looks wrong, but I don't know the correct details",
  suggest: "Wrong, and I know the correct details",
  comment: "Idea or other comment",
} as const;
export type Verdict = keyof typeof VERDICTS;

export const TARGETS = { stop: "Stop", route_stop: "Stop on a route", route: "Route", general: "General" } as const;
export type Target = keyof typeof TARGETS;

export const REASONS: Record<string, string> = {
  wrong_position: "wrong position", wrong_side: "wrong side of the road", wrong_town: "wrong town / area",
  wrong_order: "wrong order on the route", duplicate: "duplicate of another stop",
  merged_different_places: "two different places merged", wrong_name_si: "wrong Sinhala name",
  wrong_name_en: "wrong English name", wrong_name_ta: "wrong Tamil name", wrong_type: "wrong stop type",
  wrong_road: "route takes the wrong road", not_exist: "stop does not exist", missing_stop: "a stop is missing",
  other: "other",
};

export const STOP_TYPES = ["locality", "town", "junction", "bus_stand", "school", "religious", "hospital", "office",
  "bridge", "post", "market", "police", "depot", "railway_station", "factory", "military", "road", "other"];

export const STATUSES = { open: "Open", accepted: "Accepted", rejected: "Rejected", needs_info: "Needs info" } as const;
export type Status = keyof typeof STATUSES;

export type Submission = {
  id: number; user_id: number; user_name?: string; user_email?: string; user_trusted?: boolean; dataset_version: string | null;
  target_type: Target; target_id: string | null; target_label: string | null; verdict: Verdict; reasons: string[];
  note: string | null; sug_lat: number | null; sug_lon: number | null; sug_name_si: string | null; sug_name_en: string | null;
  sug_name_ta: string | null; sug_stop_type: string | null; sug_same_as: string | null; snapshot: Record<string, unknown> | null;
  status: Status; admin_note: string | null; reviewed_by: number | null; reviewer_name?: string | null; reviewed_at: string | null;
  created_at: string;
};
