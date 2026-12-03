# Garmin Running Report

Next.js (App Router) TypeScript app that reads running activities from a local SQLite database and shows date-filtered totals, an activity list, and per-run detail pages.

## Prerequisites

- Node.js 20+
- SQLite database at [`data/garmin.db`](data/garmin.db)

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Features

- Date range filter with **Today**, **This month**, and **This year** quick actions
- Aggregated running totals (distance, duration, pace, HR, calories, elevation)
- Activity list linking to detail pages (metrics + splits)
- Theme dropdown with **Light** and **Dark** modes (persisted in `localStorage`)

Running activity types included: `running`, `track_running`, `trail_running`.

## Scripts

| Command        | Description              |
|----------------|--------------------------|
| `npm run dev`  | Start development server |
| `npm run build`| Production build         |
| `npm run start`| Start production server  |
| `npm run lint` | Run ESLint               |

## API

- `GET /api/activities?from=YYYY-MM-DD&to=YYYY-MM-DD` — list + totals
- `GET /api/activities/[id]` — activity detail + splits
