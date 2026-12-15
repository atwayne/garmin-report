<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Frontend practices

Keep these when adding or changing UI. Details live in `.cursor/rules/frontend-practices.mdc`.

### Folders
- `components/ui/` — shared primitives (`Modal`, icons, `AsyncStatus`, `Markdown`, `DateRangeControls`)
- `components/workouts/` — list/chart modules; `workouts/share/` for ShareReport
- `components/activity-detail/` — per-activity widgets
- `components/health/charts/` — metric charts + shared frame/theme
- Helpers → `lib/` (do not export range/filter helpers from heavy module files)

### Reuse
- Dialogs: `useModalBehavior` + `Modal`
- Icons: `@/components/ui/icons`
- Status / markdown: `AsyncStatus`, `Markdown`
- Client JSON: `fetchJson` / `useApiResource` from `@/lib/clientApi`
- Desktop/mobile: shared hooks/helpers; thin shells only
- Health charts: shared frame/theme; series-only chart files

### Performance
- Gate home-module fetches with `enabled: active`; do not fetch hidden panels
- Cache identical GETs via `useApiResource` when modules share URLs
- `next/dynamic` for recharts, markdown-heavy UI, mobile shell, rare overlays
- Mount home panels on first visit; keep mounted/`hidden` to preserve state
- Thumbnails: `<img src="/api/activities/:id/thumbnail">`, not fetch-per-cell

### Module size
- Split past ~400 lines by responsibility; avoid thin prop-forwarding wrappers
