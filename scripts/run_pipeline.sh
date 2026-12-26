#!/usr/bin/env bash
# Run the dataset pipeline in the right order.
#
#   scripts/run_pipeline.sh                      rebuild outputs from the located stops (build -> docs)
#   scripts/run_pipeline.sh --from extract       everything from the PDF (reuses saved Google results)
#   scripts/run_pipeline.sh --from locate --with-google   re-run stop location including the Google passes
#   scripts/run_pipeline.sh --only package       just pack release files
#   scripts/run_pipeline.sh --list               show the stages
#
# Options
#   --from STAGE     start at STAGE and run to the end (default: build)
#   --only STAGE     run a single stage
#   --with-google    include the Google stage (uses API quota; every SKU stops at 90% of its free monthly cap)
#   --with-ocr       include the OCR cross-check of the Sinhala decoder (slow, needs tesseract + Sinhala model)
#   --package        also build release files at the end
#
# Environment
#   NTC_PDF          path to the NTC "Normal Fares" PDF (extract and ocr stages)
#   OSRM_URL         local OSRM router (default http://127.0.0.1:5000, started from the osrm-lk container)
#   DATASET_VERSION  overrides the VERSION file for stop-ID bookkeeping
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PY="${PYTHON:-$ROOT/.venv/bin/python}"
S="$ROOT/scripts"
export OSRM_URL="${OSRM_URL:-http://127.0.0.1:5000}"
export NTC_PDF="${NTC_PDF:-$HOME/Downloads/Normal Fares (Effect from 2026-07-06).pdf}"

STAGES=(extract merge ocr osm router locate google local build export timetables map docs web triage package)
declare -A DESC=(
  [extract]="PDF -> work/pages_raw.json (Thibus-encoded rows)"
  [merge]="pages -> 630 routes, decoded titles (work/routes_merged.json)"
  [ocr]="OCR cross-check of the Thibus decoder [--with-ocr]"
  [osm]="OpenStreetMap stops/places/POIs -> work/osm_features.json"
  [router]="road-class fixes + local OSRM router (expressways excluded) -> osm/sri-lanka-routing.osrm"
  [locate]="match stages to OSM per route + road geometry"
  [google]="Google passes: text search x3, nearby, place refine, terminals [--with-google]"
  [local]="relaxed local OSM matching, Google bus-stop pins (saved results) + final road geometry"
  [build]="consolidate stops, permanent IDs, names, admin areas, elevation, shapes"
  [export]="CSV, GeoJSON, GeoPackage, GTFS subset -> dataset/"
  [timetables]="NTC timetables (sources/timetables/) -> trips, stop times, GTFS trips, journey times"
  [map]="interactive map -> dataset/network_map.html"
  [docs]="README, data dictionary, QA report"
  [web]="compact data for the web platform -> web/public/data (commit + push to update the site)"
  [triage]="manual-review report for the next release -> review/triage_report.md"
  [package]="release zips + checksums -> releases/<version>/ [--package]"
)

FROM=build; ONLY=""; BUILD_RAN=0; WITH_GOOGLE=0; WITH_OCR=0; PACKAGE=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --from) FROM="$2"; shift 2 ;;
    --only) ONLY="$2"; shift 2 ;;
    --with-google) WITH_GOOGLE=1; shift ;;
    --with-ocr) WITH_OCR=1; shift ;;
    --package) PACKAGE=1; shift ;;
    --list) for s in "${STAGES[@]}"; do printf '  %-8s %s\n' "$s" "${DESC[$s]}"; done; exit 0 ;;
    -h|--help) sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1 (see --help)" >&2; exit 2 ;;
  esac
done
valid() { [[ " ${STAGES[*]} " == *" $1 "* ]] || { echo "unknown stage: $1 (see --list)" >&2; exit 2; }; }
valid "$FROM"; [[ -z "$ONLY" ]] || valid "$ONLY"

# ---------------------------------------------------------------- helpers
step() {  # step [ENV=VAL ...] script.py [args]
  local envs=()
  while [[ "$1" == *=* ]]; do envs+=("$1"); shift; done
  local t0=$SECONDS
  echo "  -> ${envs[*]:+${envs[*]} }$1" >&2
  env "${envs[@]}" "$PY" "$S/$1" "${@:2}"
  echo "     ($((SECONDS - t0)) s)" >&2
}
OSRM_IMAGE="${OSRM_IMAGE:-ghcr.io/project-osrm/osrm-backend}"
create_osrm_container() {
  docker create --name osrm-lk -p 127.0.0.1:5000:5000 -v "$ROOT/osm:/data" "$OSRM_IMAGE" \
    osrm-routed --algorithm mld --max-table-size 2000 --max-viaroute-size 2000 --max-matching-size 2000 \
    /data/sri-lanka-routing.osrm >/dev/null
}
build_router() {  # corrected extract -> OSRM car profile (MLD) -> fresh osrm-lk container
  step osm_routing_overrides.py
  local t0=$SECONDS
  echo "  -> osrm-extract / partition / customize" >&2
  docker run --rm -v "$ROOT/osm:/data" "$OSRM_IMAGE" osrm-extract -p /opt/car.lua /data/sri-lanka-routing.osm.pbf >work/osrm_build.log 2>&1
  docker run --rm -v "$ROOT/osm:/data" "$OSRM_IMAGE" osrm-partition /data/sri-lanka-routing.osrm >>work/osrm_build.log 2>&1
  docker run --rm -v "$ROOT/osm:/data" "$OSRM_IMAGE" osrm-customize /data/sri-lanka-routing.osrm >>work/osrm_build.log 2>&1
  echo "     ($((SECONDS - t0)) s, log: work/osrm_build.log)" >&2
  docker rm -f osrm-lk >/dev/null 2>&1 || true
  create_osrm_container
}
need_osrm() {
  if curl -sf "$OSRM_URL/nearest/v1/driving/79.86,6.93" >/dev/null; then return; fi
  [[ -f "$ROOT/osm/sri-lanka-routing.osrm.mldgr" ]] || build_router
  docker inspect osrm-lk >/dev/null 2>&1 || create_osrm_container
  echo "  starting OSRM container osrm-lk ..." >&2
  docker start osrm-lk >/dev/null
  for _ in $(seq 1 60); do curl -sf "$OSRM_URL/nearest/v1/driving/79.86,6.93" >/dev/null && return; sleep 2; done
  echo "OSRM not reachable at $OSRM_URL" >&2; exit 1
}
need_pdf() { [[ -f "$NTC_PDF" ]] || { echo "PDF not found: $NTC_PDF (set NTC_PDF)" >&2; exit 1; }; }
need_key() { [[ -f "$ROOT/.env" ]] || { echo "Google stage needs .env with GOOGLE_MAPS_API_KEY (see .env.example)" >&2; exit 1; }; }
geometry_with_local() {  # final road geometry using OSM + Google + relaxed local matches
  step route_geometry.py
  step locate_local.py
  step locate_pins.py
  step USE_LOCAL=1 route_geometry.py
}

run_stage() {
  echo "== $1: ${DESC[$1]}" >&2
  case "$1" in
    extract) need_pdf; step extract_pdf.py "$NTC_PDF" ;;
    merge)   step merge_routes.py ;;
    ocr)     need_pdf; step verify_decoder.py ;;
    osm)     step osm_features.py ;;
    router)  build_router; need_osrm ;;
    locate)  need_osrm; step locate_osm.py; step route_geometry.py ;;
    google)  need_osrm; need_key
             # three text-search passes; each later pass only tries stops the earlier ones did not cover
             step GGROUPS=google_groups_pass1.json locate_google.py
             geometry_with_local
             step ONLY_NEW=google_groups_pass1.json GGROUPS=google_groups_pass2.json locate_google.py
             step locate_google_nearby.py
             step REFINE_PLACES=1 locate_google_nearby.py
             step locate_terminals.py
             geometry_with_local
             step ONLY_NEW=google_groups_pass1.json,google_groups_pass2.json GGROUPS=google_groups_pass3.json locate_google.py ;;
    local)   need_osrm; geometry_with_local ;;
    build)   need_osrm; step build_dataset.py; BUILD_RAN=1 ;;
    export)  step export_dataset.py ;;
    timetables) step timetables.py --write ;;
    map)     step make_map.py ;;
    docs)    step write_docs.py ;;
    web)     step export_web.py ;;
    triage)  step review_triage.py ;;
    package) step package_release.py ;;
  esac
}

# ---------------------------------------------------------------- run
[[ -x "$PY" ]] || { echo "python not found at $PY (create .venv and pip install -r requirements.txt)" >&2; exit 1; }
echo "dataset version: $(cat VERSION 2>/dev/null || echo unversioned)" >&2
T0=$SECONDS
if [[ -n "$ONLY" ]]; then
  run_stage "$ONLY"
else
  started=0
  for s in "${STAGES[@]}"; do
    [[ "$s" == "$FROM" ]] && started=1
    [[ $started -eq 1 ]] || continue
    if [[ "$s" == google && $WITH_GOOGLE -eq 0 ]]; then echo "== google: skipped (reusing work/occ_google.json; add --with-google to re-run)" >&2; continue; fi
    if [[ "$s" == ocr && $WITH_OCR -eq 0 ]]; then echo "== ocr: skipped (add --with-ocr)" >&2; continue; fi
    if [[ "$s" == package && $PACKAGE -eq 0 ]]; then continue; fi
    run_stage "$s"
  done
fi
echo "done in $((SECONDS - T0)) s" >&2
if [[ $BUILD_RAN -eq 1 ]]; then
  "$PY" - >&2 <<'PYEOF'
import json
r = json.load(open("work/stop_id_changes.json"))
print(f"stop IDs: reused {r['reused']}, new {len(r['new'])}, retired {len(r['retired'])}, "
      f"renamed {len(r['renamed'])}, moved >500 m {len(r['moved_over_500m'])}  (details: work/stop_id_changes.json)")
PYEOF
fi
