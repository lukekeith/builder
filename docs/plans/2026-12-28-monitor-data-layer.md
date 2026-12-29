# Monitor data layer — implementation plan

**Goal:** the monitor reads every project's sources into one SQLite database
(`<Claude config dir>/builder/monitor.db`), serves it over `/api` and a WebSocket, keeps dashboards
in it, and moves to another machine as one file.

**Spec:** `docs/specs/2026-12-28-monitor-data-layer-design.md` (approved 2026-12-28)

**Architecture:** a new `monitor/` folder — `store.mjs` (the only user of `node:sqlite`),
`collect/` (readers built from `mockups/tools/*.mjs`, plus the diffing collector), `api.mjs`,
`live.mjs`, `cli.mjs`, `serve.mjs`. The pages stay in `mockups/`; a new `mockups/lib/data.js` is
the one place a view gets data.

**Tech:** Node ≥ 22.5 ESM, `node:sqlite`, `node:http`, `node:test`. No dependencies.

**One clarification of the spec:** in phase 2 the views keep the data shapes they read today.
`lib/data.js` offers `work()`, `fleet(project)`, `activity(project)`, `spend(project)`, and the API
has matching routes (`/api/view/fleet?project=` …) that build those shapes from the tables. The
entity routes in the spec (`/api/fleet-runs/:id` …) are built too and are what new views use. This
is what lets ten views move without being rewritten.

## Global constraints

- Tests never touch the real database: every test sets `CLAUDE_CONFIG_DIR` to a temp folder or
  passes a path to `open()`. `:memory:` where a file is not the point.
- The collector never writes outside the database. Readers return rows and write nothing.
- No transcript text in any row: names, paths, counts, times, costs.
- A second pass over unchanged sources appends no `change` row. A missing source deletes nothing.
- The server binds 127.0.0.1 only. Non-GET on a read route is 405.
- Each task ends with `node --test monitor/ mockups/tools/` green, and each phase with the dashboard
  at `/` checked in the browser with no console errors.
- Views stay flat (solids and transparency); nothing here changes a view's look.
- No commit unless Luke asks; when he does, one commit per phase, on main.

## Phase 1 — Store and collector (no view changes)

**T1 · Store: open, migrate, refuse.** `monitor/store.mjs`, `monitor/migrations/001-init.sql`,
`monitor/store.test.mjs`.
`open(path = default)` → WAL, `foreign_keys=on`, runs numbered migrations in one transaction, sets
`meta.schema`; throws `monitor.db is newer than this code (N > M)` when it is. `dbPath()` resolves
`CLAUDE_CONFIG_DIR || ~/.claude` + `builder/monitor.db`. A Node older than 22.5 gets one plain line
and exit 1. Tests: empty file → all tables; reopen is a no-op; newer version refused.

**T2 · Schema.** `001-init.sql`: every table in the spec's §Schema, `STRICT`, with the `CHECK`
lists, plus `source_pos(path, size, pos, mtime)`. Indexes: `agent(project_id,a)`, `agent(run_id)`,
`call(agent_id,at)`, `run(feature_id)`, `change(project_id,seq)`, `progress(feature_id,at)`.
Tests: each `CHECK` rejects a value outside its list.

**T3 · Store: put with change.** `put(entity, row)` → inserts or updates only when a field
differs, and appends one `change` (topic from the entity, `data` = the row) in the same
transaction; returns whether it wrote. `changesSince(seq, topics?)`, `lastSeq()`. Tests: same row
twice → one change; a differing field → a second; transaction rolls back both on error.

**T4 · Projects and identity.** `monitor/collect/projects.mjs`: `identityOf(root)` → git remote
URL (normalised: no credentials, no `.git`) else folder name; `machineId()` (kept in `meta`);
`projectsOnDisk(configDir)` from `work.mjs` `projectOf`/`rootOf` and `fleets.mjs` `fleetRoots`.
Writes `project` and `project_path`. Tests: two roots with one remote → one project, two paths;
no remote → name.

**T5 · Reader: transcripts.** `monitor/collect/transcripts.mjs`, on `work.mjs` `readWork` and
`activity.mjs` `readTranscript`/`band`/`roleOf`. Incremental by `source_pos`. Yields `agent` rows
(kind, role, what, model, a, b, calls, parent) and `call` rows. The band `dispatch` is stored as
`agents`. Tests: a scratch transcript → rows; appended lines → only the new calls; a truncated
last line is left for the next pass.

**T6 · Reader: fleet.** `monitor/collect/fleet.mjs`, on `fleets.mjs` (`readFeatures`, `openRun`,
`fleetRuns`) and the body of `mockups/tools/export-fleet.mjs` (runs, dispatches, in-flight
features, `progressOf` via `scripts/fleet-core.mjs`), `activity.mjs` `readStops`. Yields
`feature`, `fleet_run`, `run` (with `lane`, and `stage` derived once — the rule moves here from
`mockups/lib/forecast.js`), `dispatch`, `stop`, and a `progress` row when pct or label moved.
Tests: archive rows → runs and fleet runs (20-minute gap rule); an open run opens then closes;
progress 27 → 27 → 32 writes two rows.

**T7 · Reader: spend, and linking.** `monitor/collect/spend.mjs` on `spend.mjs`
(`readUsage`, `split`) → `spend` by hour, role, model. `link.mjs`: sets `agent.run_id` and
`agent.feature_id` by worktree path and time overlap, `conf = inferred`. Tests: an agent inside a
run's window in its worktree is linked; one outside is not.

**T8 · Collector.** `monitor/collect/index.mjs`: `pass(store, { configDir, now })` runs the
readers for every project and `put`s; `watch(store, onChange)` — `fs.watch` on fleet folders and
transcript folders, debounced 1 s per source, plus a pass every 15 s. Tests: second pass → zero
changes; removing a source folder → zero deletions; one file change → only that project re-read.

**T9 · Roll-up.** `rollup(store, olderThanMs)` moves `call` rows past the age (default 90 days,
`meta.rollup_days`) into `call_minute` and deletes them. Tests: counts and ms are preserved.

**T10 · CLI.** `monitor/cli.mjs`: `status` (path, schema, size, rows per table, last pass),
`scan` (one pass), `export <file>` (`VACUUM INTO`), `import <file> [--replace]` (refuses a
non-empty target without it; migrates after). Tests: export → import into an empty config dir with
a different project root → history intact and a new `project_path` after a scan.

**Phase check:** `node monitor/cli.mjs scan && node monitor/cli.mjs status` on this machine;
compare counts with today's `work.json` (units, fleets) and one project's `fleet.json` (features,
runs). Report the numbers and the first-pass time.

## Phase 2 — API, and the views move over

**T11 · Server.** `monitor/serve.mjs` takes over from `mockups/serve.mjs` (pages, `--stop`, port
4517, the pid file), opens the store, runs a pass, starts `watch`. `package.json` scripts point at
it. `/live/work.json` and `/config/dashboard.json` keep working until T16 and T24 remove them.

**T12 · API: entities.** `monitor/api.mjs`, `monitor/api.test.mjs`: `/api/projects`, `/api/work`,
`/api/fleet-runs`, `/api/fleet-runs/:id`, `/api/fleet-runs/:id/agents`, `/api/activity`,
`/api/spend`, `/api/estimates`, `/api/changes`. Tests: each against a seeded `:memory:` store;
unknown id → 404; bad `from`/`to` → 400.

**T13 · API: view shapes.** `/api/view/work`, `/api/view/fleet?project=`,
`/api/view/activity?project=`, `/api/view/spend?project=` return today's file shapes from the
tables. Tests: for a fixture, each equals what the old export script wrote for the same sources
(field-for-field, order aside).

**T14 · `mockups/lib/data.js`.** `data.work()`, `data.fleet(project)`, `data.activity(project)`,
`data.spend(project)`, `data.projects()`; one in-flight request per key; lives in the grid's
document when framed, as `lib/store.js` does. `store.focus` (`{ project, fleetRun }`) added to
`lib/store.js`, set by the Work list's `go()`; default = the project with a fleet going, else the
most recent fleet run's.

**T15 · Move the all-project views.** 21 Work list, 19 Agent timeline, 20 Trends, 17 Tunnel →
`data.work()`.

**T16 · Move the project views.** 16 Fleet run, 11 Equalizer and heatmap, 18 Master timeline
(both), 02 Pipeline, 06 Ridges, and `lib/store.js`'s file cache → `data.fleet/activity/spend
(store.focus.project)`; each re-reads when the focus changes. Then delete
`mockups/tools/export-work.mjs`, `export-fleet.mjs`, the `/live` route, and `mockups/data/real/`.
`mockups/tools/{work,fleets,activity,spend}.mjs` and their tests move under `monitor/collect/`.

**Phase check (browser):** with a fleet running, click another project's fleet run in the Work
list — Fleet run, heatmap, equalizer, pipeline and master timeline all show it; click back.

## Phase 3 — Live

**T17 · WebSocket server.** `monitor/live.mjs`, `monitor/live.test.mjs`: upgrade handshake
(`Sec-WebSocket-Accept`), frames (7-bit, 16-bit, 64-bit lengths; client masking required; text
only), ping every 30 s and drop on no pong, close. Tests with a raw `net` client: each length,
an unmasked frame → close 1002, ping/pong, clean close.

**T18 · Subscriptions and catch-up.** `{ sub, since }`, `{ unsub }`; `{ hello, seq }`; a `put`
fans out to connections whose topics match (`work`, `project:<id>`, `fleet-run:<id>`,
`dashboard:<id>`); `since` → the rows after it, then live; a gap over 5,000 changes →
`{ reset: true }`. Tests: two clients, one topic each; reconnect with `since`; reset.

**T19 · Client.** `lib/data.js` opens one socket per dashboard, resubscribes on reconnect with its
last `seq`, falls back to `GET /api/changes` every 5 s when the socket cannot open.
`data.on(topic, fn)`; the `fleet/activity/spend/work` results are refreshed in place when a change
for their topic arrives (coalesced to one refetch per 500 ms).

**T20 · Views stop polling.** Remove the stamp-and-reload polls in 16 and 11, the 30 s refresh in
21, and the per-view refetch timers; each redraws from `data.on`. (The Work list's one-second
counting clock stays — it is a clock, not a poll.)

**T21 · Recorded progress.** `/api/view/fleet` carries each in-flight feature's `progress`
readings; 16 draws the fill from them, with stretches the monitor was not running drawn as
unknown (a gap), and the forecast to the right of now unchanged.

**Phase check (browser):** a running fleet's change (a run ending, progress moving) shows within
about two seconds with no reload; stop and restart the server → the page reconnects and catches up.

## Phase 4 — Dashboards

**T22 · Dashboards in the store.** `/api/dashboards` (GET, POST with `{ title, from? }`),
`/api/dashboards/:id` (GET, PATCH with `rev` → 409 when stale, DELETE — refused for the last one),
`PATCH /api/panels/:id`. Duplicate copies the layout and every panel. First run: import
`mockups/data/dashboard.json` if present, else `lib/grids.js` Fleet watch. Tests for each.

**T23 · Viz registry.** `options` on each entry of `mockups/lib/scenes.js` that is offered on a
dashboard (the URL parameters each reads today, with titles, types and defaults);
`GET /api/vizzes`. Test: every option's default is one of its values.

**T24 · The dashboard page.** `index.html` reads `/d/<id>` (`/` → the first), builds
`gridView` from the dashboard and its panels, saves sizes, picks and memory through the API, and
subscribes to `dashboard:<id>` so a second tab follows instead of silently going stale. Remove
`/config/dashboard.json` and the file.

**T25 · Switcher.** A dropdown at the dashboard's top-left (the title bar's Select): the
dashboards, then New, Duplicate, Rename, Delete (Delete asks first, by name).

**T26 · Panel settings.** The gear opens a modal in the float layer (`lib/layer.js`, the filter
modal's style and transition): viz, its options from the registry, title, and *Follows the
dashboard* / *Pinned to <project>*. Apply → `PATCH /api/panels/:id`, reload that panel only.
A pinned panel reads its own project from its frame; others read `store.focus`.

**T27 · Focus saved.** The dashboard's `focus` is written when the Work list changes it and
restored on load; the moment in time is not.

**Phase check (browser):** create a second dashboard by duplicating, change a panel's viz and
options, pin one panel to another project, restart the server — both dashboards come back as left.

## End

- `node --test monitor/` green; the four phase checks reported with what was and was not seen.
- `mockups/README` (or the serve startup line) says where the database is and names the CLI.
- Memory note `viz-dashboard-goal` updated: dashboards now live in `monitor.db`.
- Not done here (spec §Non-goals): the layout editor, shipping in the plugin, an always-on service.
