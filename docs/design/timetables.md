# Timetables from several sources (design)

**Status: proposed, not built.** Written 2026-12-26. Once it is built, the lasting parts move into the
reference docs (see [After it is built](#after-it-is-built)) and this file is removed.

Goal: show bus times for Sri Lanka's inter-provincial routes, in the dataset and on Pathfinder LK, using
official and community sources together, for the public good and without giving up reliability.

## 1. Principles

1. **Every fact has a source.** No time exists without the document, post or rider report behind it.
2. **Label it, don't hide it.** Official, operator-announced and rider-reported times can all appear, each
   labelled; nothing is shown as more certain than it is.
3. **Freshness counts as much as source.** Every time shows its date.
4. **Riders keep it honest.** Confirmations ("I took this bus", "no longer runs") keep data true over time.
5. **People decide disputes.** Automatic checks catch mistakes; admins resolve real conflicts.
6. **Facts, not people.** Store times and fares. Never publish phone numbers, bus registration numbers,
   posters' names or other people's images. No automated collection from Facebook or other sites.

Partial data is normal. All routes stay in the dataset and on the site whether or not they have a
timetable. A timetable usually gives times only at a few timing points; other stops get a time estimated
from road distance (labelled "estimated") or none. Missing times stay empty; nothing is made up.

## 2. Sources and tiers

| Tier | Sources | Starting trust | Marked "may be outdated" after (no confirmation) |
|---|---|---|---|
| A, Official | NTC timetables, SLTB depot timetables | High | Never hidden; always shows its effective date; newer evidence can dispute it |
| B, Operator | an operator's own notice | Medium-high | 6 months |
| C, Platform | booking sites, aggregators | Medium | 3 months (or the stated date for single-date lists) |
| D, Rider | a rider's photo or typed report | Low, rises with confirmations | 3 months |

Reports from contributors marked Trusted count for more.

Known official source (checked 2026-12-26): NTC's timetable page `https://www.ntc.gov.lk/Bus_info/time_table.php`
links three Google Drive folders: normal-road timetables (about 92 PDFs, normal / semi-luxury / luxury,
2014-2026, about 65 dataset routes), expressway timetables (17 PDFs, routes not in the dataset) and operator
timecards (bus rotas with registration numbers: not used). About half the PDFs have a text layer; the rest
are scans that need OCR. Some timetables differ by day type (normal / special day; Friday / weekend /
Monday / other days).

## 3. Data model (four layers)

```
Sources        ->   Reports              ->   Trips (published)   <-   Confirmations
(evidence)          (what a source says)       (merged answer)          (riders' checks)
```

* **Source**: one document or report. Tier, title, route numbers, effective date, date seen, evidence
  (PDF, photo or link; kept private for review, never republished), submitter.
* **Report**: a structured claim from a source: route, direction, service type (normal / semi-luxury /
  luxury), day type, departure, times at timing points, arrival.
* **Trip**: one real bus run as shown to the public: route, direction, service type, days, times at
  timing points, status, confidence, and links to every report behind it.
* **Confirmation**: a rider's dated check of a trip: took it on time / took it about N min late / didn't
  come / no longer runs / time changed to ___.

## 4. Trip lifecycle

```
reported -> verified -> confirmed -> (aging) -> stale -> retired
                 \-> disputed -/
```

* **reported**: submitted, automatic checks passed, waiting for an admin. Not public.
* **verified**: an admin checked it against the evidence. Public.
* **confirmed**: riders confirmed it recently. Highest confidence.
* **disputed**: sources conflict, or riders say it doesn't run. Shown with a warning while an admin
  looks into it.
* **stale**: the tier's time limit passed with no confirmation. Shown greyed out as "may be outdated";
  becomes a community mission.
* **retired**: replaced or confirmed gone. Kept in history, not shown.

Confidence comes from tier, age, confirmations and disputes. The site shows it in words
("NTC timetable, 2025", "confirmed by 4 riders this month"), not as a number.

## 5. Merging and choosing the time shown

* Reports with the same route, direction and service type and times within about 10 minutes are the
  same trip; their evidence adds up. A repost of an official table is extra evidence, not a new trip.
* The public sees **one line per trip** with its time and a "Sources (n)" list that opens to show each
  source and date.
* When sources differ slightly, the time shown follows this order:
  1. an admin's decision;
  2. recent rider confirmations (e.g. several riders say "time changed to 05:35");
  3. the newest official timetable;
  4. operator notice, then booking site, then a single rider report (newest first within each).

  Where it matters, the other time shows as a note ("Riders report 05:35").
* When they differ a lot, the trip is **disputed** and the public sees both times side by side, each
  labelled, marked "under review", until an admin decides: retire the old trip, keep both (different
  buses) or reject the reports.
* A newer official timetable retires the older one's trips (history kept).
* A trip known to only one source is its own trip with that source's label.
* Nothing is deleted on conflict; the merged answer can always be rebuilt from the evidence.

## 6. Automatic checks (every report)

* Times increase along the trip; both directions are consistent.
* Speed between timing points is plausible against the dataset's road distance.
* The route exists in the dataset; if not, it becomes a "new route spotted" item.
* Any fare in the source matches the fare tables (example: posts for 025/076 Rs 1,773, 003-001 Rs 724
  and 122/210 Rs 793 all match the dataset).
* Duplicate check against existing trips.
* Service type is plausible for the route.

## 7. Where it shows on the website

* **Find a path (home page):** a "Leave at" time (default now; optional "Arrive by") and day. Each route
  shows its next departures from the chosen stop and the estimated arrival; journeys with a change
  chain the times. Routes without a timetable show an estimated journey time.
* **Route page:** a Timetable section with direction and day type, departures with columns for the
  source's timing points, service type per trip, first / last bus, buses per hour, typical journey time,
  source labels and warnings, "I took this bus" and "Report a timetable". Selecting a stop shows its
  estimated times. The print sheet includes the timetable.
* **Stop page:** a departure board of upcoming buses from that stop across all routes.
* **Routes list:** "Has timetable" and "Has A/C buses" badges and filters.
* **Settings:** show official times only, or official plus checked community times.
* **Community:** missions for stale routes and routes with no timetable.
* **Admin:** a timetable review queue and a "timetable health" view (stale, disputed, missing, new routes
  spotted).
* Works offline like the rest of the route data. Always presented as **schedules, not live times**:
  there is no GPS data.

## 8. How data is collected and goes live

**Official (through the repo, like the fare tables).** The maintainer downloads NTC's folders now and
then (for example quarterly) and types or OCRs each timetable into `sources/timetables/ntc/` (one CSV per
timetable, with its effective date). The pipeline checks it, builds trips and estimated stop times and
writes dataset and website data files. Live after commit, push and deploy (minutes).

**Community (through the website, live).** "Report a timetable" (times, service type, days, photo or link,
date seen) runs the automatic checks and goes to the admin review queue. Live as soon as an admin
approves; no deploy. Confirmations, "may be outdated" status and admin dispute decisions (including
decisions about official trips) are also live, stored in the database.

**The website merges both** when showing times: official trips from the data files, community trips,
confirmations and decisions from the database.

**Dataset releases (periodic snapshots).** Export verified community data from the site (facts only) into a
dated file in the repo, run the pipeline (official + verified community trips), package and publish the
GitHub release, then record the release on the site (announcement and credits for the contributors whose
timetables went in).

| What | How it goes live | How fast |
|---|---|---|
| New NTC timetable | CSV in repo, push, deploy | Minutes |
| Rider / operator timetable | report, admin approval | On approval |
| Confirmation | one tap | Instant |
| "May be outdated" | automatic from dates | Continuous |
| Dispute decision | admin action | Instant |
| Dataset on GitHub | export, pipeline, release | Each release |

## 9. Dataset outputs

* `timetable_sources.csv`, `trips.csv` (one row per trip: chosen times, status, confidence),
  `trip_times.csv` (times at timing points; estimated stop times marked), `trip_reports.csv` (every
  source's version, linked to its trip).
* GTFS: `trips.txt`, `stop_times.txt`, `calendar.txt` and `feed_info.txt` for verified and confirmed trips
  only, so the GTFS feed becomes usable for the covered routes.
* Releases contain NTC official timetables plus admin-verified community reports, each labelled.
  Unverified and stale data stays out. Evidence files are never released. NTC data is credited to NTC;
  community data is under the dataset's ODbL licence.

## 10. Contributing and abuse control

* "Report a timetable" and one-tap confirmations for signed-in users; confirmations are the most valuable
  contribution and the easiest to give.
* Points: small for confirmations, more for verified timetables. Missions target gaps.
* Rate limits, evidence required for new trips, and the existing moderation tools (suspend, mute,
  trusted). A single anonymous claim cannot overturn official data.
* Operators submit like everyone else; their trips show as "Announced by the operator".
* Evidence photos are deleted a set time after review (for example 6 months); only the facts are kept.

## 11. Decisions (made 2026-12-26)

1. Community timetables appear publicly only after an admin checks them.
2. "May be outdated" after 6 months for operator notices and 3 months for booking sites and rider
   reports; NTC official timetables are never hidden and always show their date.
3. Operators go through normal review; no verified-operator role for now.
4. Dataset releases include NTC official plus admin-verified community timetables, labelled.

## 12. Rollout

1. **Foundation:** sources and trips; NTC pilot on three routes of different kinds (Kegalle - Colombo,
   text PDF; Matara - Colombo, scan with timing points; Kandy - Colombo luxury, day types); journey times
   calibrated from the timetables' distance and running-time footers; display with labels.
2. **All NTC normal-road timetables** (about 65 routes), plus trips in the dataset and GTFS.
3. **Community:** "Report a timetable", confirmations, the lifecycle (stale, disputed), missions.
4. **Extras:** service-type badges ("has A/C buses"), fare cross-checks, "new route spotted", help reading
   photos. Expressway services are a separate, later project (new routes and expressway fares needed).

## After it is built

Move what stays true into the reference docs, then delete this file (git history keeps it):

* data files and fields -> `dataset/README.md`, `dataset/DATA_DICTIONARY.md`, `dataset/QA_REPORT.md`
* adding an NTC timetable -> `sources/timetables/README.md` (like `sources/fare_tables/README.md`)
* website behaviour, review and moderation -> `web/README.md`
* the decisions in section 11, if still in force -> a short "Timetable rules" section in `web/README.md`
* the change itself -> `CHANGELOG.md`
