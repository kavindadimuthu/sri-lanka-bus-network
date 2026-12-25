# Pathfinder LK: web platform

Public site for the Sri Lanka bus network dataset: route finder, route and stop directories, and a contribution
system. Live: https://pathfinder-lk.vercel.app (the old lanka-bus-routes.vercel.app redirects here)

- **Guests** browse every route and stop and search origin → destination (direct buses and one-change trips; fares
  from the NTC fare scale).
- **Contributors** (email + password account) confirm a stop/route, flag it as suspect with reasons, or suggest the
  correct details (drag a pin, fix names/type, mark duplicates). Nothing changes in the dataset automatically.
- **Admins** (emails listed in `ADMIN_EMAILS`) review contributions at `/admin`, mark them accepted / rejected /
  needs info with a note, and export them. The CSV export uses the dataset's `review/reviews.csv` columns
  (ids `W000123`, reviewer `web:<user id>:<name>`) plus `web_status` and `web_admin_note`, so accepted items can be
  applied in the next release by a person or an AI agent.

## Data

The site reads compact copies of the dataset from `public/data/`, written by `scripts/export_web.py` (run it from
the repository root after a dataset build, then redeploy). The dataset itself stays in this repository and its
GitHub releases.

## Stack

Next.js (App Router), Tailwind, Leaflet with OpenStreetMap tiles, Postgres (Neon on Vercel) through `postgres`,
password hashes with bcrypt, a signed session cookie (`jose`). Tables are created on first use
(`src/lib/server/db.ts`).

## Environment

| variable | what |
|---|---|
| `DATABASE_URL` | Postgres connection string (set automatically by the Neon integration on Vercel) |
| `SESSION_SECRET` | 32+ random characters for signing session cookies |
| `ADMIN_EMAILS` | comma-separated emails that get the admin role |

## Develop

```bash
docker run -d --name slbn-pg -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=slbn -p 127.0.0.1:55432:5432 postgres:16-alpine
cp .env.example .env.local   # then edit
npm install
npm run dev
```

## Deploy

The site deploys itself from GitHub through Vercel's Git integration (project `pathfinder-lk`, Root Directory
`web`, region `sin1`):

| push to | result |
|---|---|
| `main` | production: https://pathfinder-lk.vercel.app |
| any other branch / pull request | a preview deployment with its own URL (shown on the PR); uses the preview env vars and the same database |

A push only builds when something under `web/` changed (`ignoreCommand` in `vercel.json`); dataset-only commits are
skipped, so the free build minutes are not used up.

**Update the site after a dataset release**

```bash
scripts/run_pipeline.sh --only web      # writes web/public/data from dataset/
git add web/public/data && git commit -m "Web data for <version>" && git push   # main -> deploys
```

**Deploy by hand** (no code change): Vercel dashboard → Deployments → ⋯ → Redeploy, or
`npx vercel redeploy pathfinder-lk.vercel.app --target production`. Changing an environment variable needs a
redeploy to take effect. To deploy the current local code, run `npx --prefix web vercel deploy --prod` from the repository root (the
project's Root Directory is `web`; the root `.vercelignore` uploads only `web/`, never `cache/` or `.env`).

**Roll back**: Vercel dashboard → Deployments → pick a working one → Instant Rollback, or `npx vercel rollback`.

**Admins**: edit `ADMIN_EMAILS` (Settings → Environment Variables), then redeploy. An admin must have registered on
the site with that email.
