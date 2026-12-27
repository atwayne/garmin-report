# Garmin Running Report

Next.js (App Router) TypeScript app that reads running activities from a local SQLite database and shows date-filtered totals, an activity list, and per-run detail pages.

## Prerequisites

- Node.js 20+
- A Garmin SQLite database (default: [`data/garmin.db`](data/garmin.db))

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To check the mobile layout from a phone or tablet on the same network, use the **Network** URL printed by `npm run dev` (for example `http://192.168.x.x:3000`). Restart the dev server after config changes so LAN devices can load HMR and other Next.js dev assets.

Set these in `.env.local` (`~` and absolute paths are supported; relative paths resolve from the repo root). On startup the server logs the resolved paths:

- `GARMIN_DB_PATH` — SQLite file
- `GARMIN_FITS_DIR` — folder joined with `activities.fit_path` filenames (default `~/OneDrive/marathon/garmin-data/fits`)
- `GARMIN_FIT_THUMBNAILS_DIR` — folder joined with `activities.fit_thumbnail_path` filenames (default `~/OneDrive/marathon/garmin-data/fit_thumbnails`)

## Features

- Date range filter with **Today**, **This month**, and **This year** quick actions
- Aggregated running totals (distance, duration, pace, HR, calories, elevation)
- **Goals** module with independent **weekly** and **monthly** distance goals (progress against recorded runs)
- Activity list linking to detail pages (metrics + FIT laps)
- **Events** module for upcoming races (distance presets, finish goals) used as Plan targets
- **Fueling** module for gel definitions (carbs g / serving, caffeine mg / serving) and per-workout gel or water logs
- Desktop **Coach** page for tool-using coach chat with a stored conversation that shows the full agent loop, a **Period Reviews** leaf for on-demand weekly/monthly write-ups, reviewing generated training memories, and browsing **LLM History**
- Per-item **iCalendar (.ics)** export for plan workouts and race events, including future workouts on the mobile Plan view
- Theme dropdown with **Light** and **Dark** modes (persisted in `localStorage`)
- Dedicated **mobile** layout on phones and tablets for browsing activities, opening run details with coach analysis, and viewing the upcoming training plan

Running activity types included: `running`, `track_running`, `trail_running`.

## Scripts

| Command        | Description              |
|----------------|--------------------------|
| `npm run dev`  | Start development server |
| `npm run build`| Production build         |
| `npm run start`| Start production server  |
| `npm run lint` | Run ESLint               |

## Kubernetes deployment

Helm chart, image/chart release scripts, and install/upgrade docs: [`docs/deploy.md`](docs/deploy.md).

## API

- `GET /api/activities?from=YYYY-MM-DD&to=YYYY-MM-DD` — list + totals
- `GET /api/activities/[id]` — activity detail + FIT laps (+ plan vs actual when linked)
- `GET /api/distance-goals?kind=week|month&start=YYYY-MM-DD` — period target + actual running distance
- `PUT /api/distance-goals` — create/update a weekly or monthly distance goal (current/future periods only)
- `GET /api/plan/days?from=YYYY-MM-DD&to=YYYY-MM-DD` — historical day prescriptions (date-keyed; survives the rolling 7-day window)
- `GET /api/plan/calendar/[date]` — inline `text/calendar` event for one future plan workout (`date` may end in `.ics`)
- `GET/POST /api/fueling/gels` — list / create gel definitions
- `GET/PUT/DELETE /api/fueling/gels/[id]` — read / update / delete a gel definition
- `GET/POST /api/activities/[id]/fueling` — list / add workout fueling (gels or water)
- `PUT/DELETE /api/activities/[id]/fueling/[entryId]` — update / remove a workout fueling entry
- `GET/POST /api/events` — list / create race events
- `GET/PUT/DELETE /api/events/[id]` — read / update / delete a race event (plan target locks date, distance, and delete)
- `GET /api/coach/memories` — list non-deleted training memories
- `DELETE /api/coach/memories/[id]` — soft-delete a training memory as the athlete
- `GET /api/coach/message` — load the stored Ask Coach conversation, including every agent-loop step
- `POST /api/coach/message` — send an Ask Coach message through the coach agent, persist the full loop, and apply memory updates
- `GET /api/llm-logs` — newest LLM audit metadata (bodies stay on disk)
- `GET /api/llm-logs/[id]` — one audit entry with the full prompt and response
- `GET /api/coach/review` — list saved period reviews (or one via `?kind=&from=`)
- `POST /api/coach/review` — generate an on-demand weekly/monthly coach review
- `PUT /api/coach/review` — save a period-review write-up for later revisit
