# The monitor's data layer: one database, an API, sockets, and dashboards kept in it

Status: approved by Luke 2026-12-28 · one spec (Luke's call), size lg · plan: `docs/plans/2026-12-28-monitor-data-layer.md`
Supersedes: `2026-12-26-viz-data-schema-design.md` (see What carries over)

## Why

The monitor (`mockups/`, served by `mockups/serve.mjs` on port 4517, dashboard at `/`) draws real
work, but its data path is a set of export scripts writing four git-ignored JSON files that the
views fetch and poll:

- `work.json` covers every project; `fleet.json`, `activity.json` and `spend.json` cover **one**
  project (the last one exported). Five views therefore cannot show another project's
  fleet run.
- Views learn of a change by polling a file every 20–30 seconds and reloading themselves.
- Nothing records how a value changed over time: a feature's progress is read as it is now, so the
  Fleet run view invents the shape of the climb.
- There is one dashboard, in `mockups/data/dashboard.json`; panels are changed by editing the file.
- Nothing travels: on another machine the transcripts and fleet records are absent, and so is all
  history.

## Goals

- One backend reads every source for every project, and writes one normalized local database.
- Every view reads the same API, for any project.
- A change reaches an open dashboard over a socket within about two seconds, without polling.
- History the sources do not keep (progress over time, when a status changed) is recorded.
- Several dashboards, each a layout of panels, each panel a viz plus its configuration — all stored
  in the database. Today's grid is the first.
- The database moves to another machine as one file, and keeps working there.
- Builder keeps zero dependencies.

## Non-goals

- Splitting, adding, removing or dragging panels on screen (a follow-on).
- Shipping the monitor in the plugin, a `/builder:monitor` command, or a release.
- An always-on background service.
- Postgres, or anything hosted or shared between machines.
- Acting on Builder from the dashboard (unpark, retry, sign off). The data layer is read-only
  toward Builder.
- The task, area, check and link entities of the earlier draft (the cube view's needs).

## Anti-goals

- Writing anything inside a project's repository or worktrees. The collector only reads them.
- Transcript text, prompts, file contents or secrets in the database. Names, paths, counts, times
  and costs only.
- A guessed fact shown the same way as a recorded one.
- A scan that finds nothing deleting what an import brought in.
- Slowing a Builder run to feed the monitor.

## Decisions

| # | Decision | Ruling | Lost, and why | Who |
|---|---|---|---|---|
| D1 | Engine | SQLite, one file, through Node's built-in `node:sqlite`; SQL kept plain so Postgres is a later port | Postgres: Builder's first dependency and a server to run, dump/restore to move · both behind one interface: two engines to test | Luke 2026-12-28 |
| D2 | Location | `<Claude config dir>/builder/monitor.db`, the folder resolved as `scripts/` already resolve it (`CLAUDE_CONFIG_DIR`, else `~/.claude`) | `~/.builder`: a new place to own · in the repo: lost with the checkout | Luke 2026-12-28 |
| D3 | Shipping | A repo tool for now, in `monitor/`, with tests, nothing assuming this machine | In the plugin now: freezes API and schema while views change daily | Luke 2026-12-28 |
| D4 | Record | Normalized tables the views query, plus an append-only numbered change log | Log as the only truth: most to build, replay on every schema change · tables only: no history of change | Luke 2026-12-28 |
| D5 | Retention | Everything kept for good; individual tool calls older than 90 days roll up into per-minute counts (the age is a setting) | — | Luke 2026-12-28; the 90 days is assumed |
| D6 | Push | Our own WebSocket on `node:http`; one connection per dashboard, shared by its panels; catch-up from the change log by number | Server-sent events: one-way · `ws`: a dependency | Luke 2026-12-28 |
| D7 | Lifecycle | One process started by `npm run dev:all`: collector, API, sockets, pages. Catches up from the sources on start | Always-on login service: a clean later step | Luke 2026-12-28 |
| D8 | Dashboard editing | Switcher; create (blank or copy), rename, delete; a panel's gear opens its settings (viz, options, focus) | Storage only · the full layout editor | Luke 2026-12-28 |
| D9 | Panel focus | A dashboard has one shared focus (project, fleet run, moment) set from the Work list; a panel can be pinned to a project | Shared only: no two projects side by side · each panel on its own: the Work list stops moving the dashboard | Luke 2026-12-28 |
| D10 | Moving machines | Copy the file, or `export`/`import` commands; a schema version with migrations run on open | — | Luke 2026-12-28 |
| D11 | Project identity | A project is its git remote URL, else its folder name — never its path. Paths are kept per machine, beside it | — | assumed |
| D12 | Taxonomies | The entities and fixed lists under Schema | — | assumed |
| D13 | Split | One spec, built in the phases under Order of work | Three specs · two specs | Luke 2026-12-28 |

## Design

### Shape

```
 sources (read-only)                 monitor/ (one Node process)                  browser
 ───────────────────                 ───────────────────────────                  ───────
 ~/.claude/projects/**/*.jsonl ─┐    collector ──► store (monitor.db) ──► api  ──► GET /api/…
 <project>/.builder/fleet/      ├──►  scan · diff     tables + change log   │
   archive.jsonl fleet.json     │      │                    │               └──► ws  /api/live
   fleet.out                    │      └── writes rows and one change per fact that moved
 <worktree> progress files ─────┘                                            pages: /, /catalog, …
```

One process, four modules, each testable on its own:

- **`monitor/store.mjs`** — the only code that touches `node:sqlite`. Opens the file (WAL mode),
  runs migrations, and exposes plain functions (`upsertRun`, `agentsOf(runId)`, `changesSince(n)`).
  Node labels the module experimental; keeping it behind this one file means a change in its
  interface is a change in one place.
- **`monitor/collect/`** — one reader per source, built from today's tools (`mockups/tools/work.mjs`,
  `fleets.mjs`, `activity.mjs`, `spend.mjs`, and `scripts/fleet-core.mjs` for progress). A reader
  returns rows; it never writes. The collector diffs rows against the store and writes what moved.
- **`monitor/api.mjs`** — HTTP routes over the store.
- **`monitor/live.mjs`** — the WebSocket server and the subscriptions.

`mockups/serve.mjs` becomes `monitor/serve.mjs`: it serves the pages as now and mounts the API and
the socket. `npm run dev:all` and `dev:stop` keep their names.

### Schema

Every table is `STRICT`. Times are epoch milliseconds (integers). Ids are text, stable across
rescans, built from what the source holds. `src` is where a row came from; `conf` is `recorded` or
`inferred`.

| Table | One row is | Key fields |
|---|---|---|
| `meta` | a setting of the database | `key`, `value` — schema version, machine id, retention age |
| `project` | a project | `id` (hash of its identity), `identity` (git remote, else name), `name`, `first_seen`, `last_seen` |
| `project_path` | where a project is on a machine | `project_id`, `machine`, `root`, `registry` |
| `feature` | a feature of a project | `id` (`project/name`), `project_id`, `name`, `status`, `size_tasks`, `size_phases`, `size_apps`, `picked_up`, `landed_at`, `cost_usd`, `fix_rounds`, `parks`, `walk_verdicts` (JSON) |
| `fleet_run` | a stretch a project's fleet was working | `id`, `project_id`, `a`, `b`, `open` (0/1), `conf` |
| `run` | one headless run of one feature | `id` (`feature#n`), `feature_id`, `fleet_run_id`, `n`, `lane`, `stage`, `a`, `b`, `open`, `turns`, `cost_usd`, tokens in/out/cache |
| `dispatch` | an agent a run sent out, as the fleet's meter recorded it | `run_id`, `idx`, `kind`, `task`, `ms`, `model`, `tool_uses`, `test_runs`, `description` |
| `agent` | a transcript: a session, a headless run, or an agent sent out | `id` (transcript id), `project_id`, `feature_id`, `run_id`, `parent_id`, `kind` (`session` · `run` · `agent`), `role`, `what`, `model`, `a`, `b`, `calls`, `live` (0/1) |
| `call` | one tool call of an agent | `agent_id`, `at`, `band`, `ms` |
| `call_minute` | tool calls rolled up | `agent_id`, `minute`, `band`, `n`, `ms` |
| `stop` | a park or a failure | `feature_id`, `run_id`, `at`, `status`, `why`, `next` |
| `progress` | a reading of how far along a feature is | `feature_id`, `at`, `pct`, `label` — one row each time it moves |
| `spend` | what a kind of agent cost in an hour | `project_id`, `hour`, `role`, `model`, `usd`, `tokens` |
| `change` | one fact that moved | `seq` (autoincrement), `at`, `project_id`, `topic`, `entity`, `id`, `op` (`put` · `del`), `data` (JSON: the row as it now is) |
| `dashboard` | a dashboard | `id`, `title`, `position`, `layout` (JSON tree), `focus` (JSON), `created`, `updated`, `rev` |
| `panel` | a panel of a dashboard | `id`, `dashboard_id`, `viz`, `title`, `config` (JSON: the viz's options), `picks` (JSON), `memory` (JSON), `pin_project_id`, `fixed`, `bar` (`top`, `bottom`, `none`) |

Fixed lists, enforced by `CHECK`:

- `agent.kind`: session, run, agent. In the views: a *session* you ran, an *agent run* (a feature's
  headless runs outside a fleet, joined), and — inside a fleet run — its runs and agents.
- `run.lane`: build, walk. `run.stage`: audit, plan, build, walk, ship, fixes (what
  `mockups/lib/forecast.js` derives today, now derived once, in the collector).
- `agent.role`: orchestrator, audit, implement, review, fix, walk, other.
- `call.band`: read, edit, shell, tests, agents, think.
- `feature.status`: as the fleet writes it (queued, building, walking, waiting, awaiting-walk,
  awaiting-ship, parked, failed, done), plus `landed`.
- `conf`: recorded, inferred. A fleet run is inferred (no source names one: it is runs with no gap
  over twenty minutes); a run's stage is inferred; an agent's link to a run is inferred by overlap.

A dashboard's `layout` is the split tree `mockups/lib/gridview.js` already draws, with leaves that
name a `panel.id`. Sizes live in the tree; everything about a panel lives in its row.

### The collector

- **On start:** a full pass over every source. Transcripts are read incrementally: the store keeps
  each file's size and last position (`meta`-like table `source_pos`), so a pass reads only what
  grew. The first pass on this machine reads about 35 days of transcripts.
- **While running:** `fs.watch` on each project's `.builder/fleet/` and on the transcript folders,
  debounced to one pass per second per source; plus a pass every 15 seconds for what watching
  misses (a fleet's progress is in its worktree; a process that died leaves no event).
- **Finding fleets:** a folder is a fleet's project if its `.builder/fleet/` has `fleet.json` or
  `archive.jsonl` — a first fleet has no archive until something lands. The folders looked in are
  those transcripts have named, and the ones beside them.
- **What it cannot read** (`monitor/problems.mjs`, `/api/problems`): fleet records or a transcript
  that fail to be read twice running, and a fleet whose transcripts were written to in the last ten
  minutes while no records of it are found, for a minute. The dashboard's top bar says so. It knows
  a fleet's transcripts by the `<project>.fleet/` folder, so one given its own `agent_walk.worktrees`
  is not covered.
- **Writing:** each reader's rows are compared with the store. A row that is new or differs is
  written and one `change` is appended, in the same transaction. A rescan that finds the same thing
  writes nothing — the test for this is that a second pass appends no change.
- **Never deleting on absence:** a source that is missing (another machine, a removed worktree, a
  rotated transcript) changes nothing. Rows are removed only by an explicit rule (the fleet's
  in-flight feature that landed becomes `landed`, it is not deleted).
- **Projects:** every folder Claude has transcripts for, and any sibling folder with fleet records
  (as `tools/fleets.mjs` finds them), minus temp folders. Each is matched to a `project` by
  identity; its path is recorded in `project_path` for this machine.

### The API

All under `/api`, JSON, loopback only. Every list takes `project`, `from`, `to` where they apply.

| Route | Gives |
|---|---|
| `GET /api/projects` | projects with their colour rank and summary counts |
| `GET /api/work?from&to&project&kind` | the Work list and the timelines: fleet runs, agent runs, sessions |
| `GET /api/fleet-runs?project` · `GET /api/fleet-runs/:id` | a fleet run with its features, runs, dispatches, stops and progress readings |
| `GET /api/fleet-runs/:id/agents` | its agents, each with its calls (or minutes, when rolled up) |
| `GET /api/activity?from&to&bin` | agents working per bin, by project and kind (tunnel, trends, master timeline) |
| `GET /api/spend?project&from&to` | spend by hour, role and model |
| `GET /api/estimates?project&before` | usual stage lengths, from features landed before a moment |
| `GET /api/changes?since=<seq>` | the change log after a number (the socket's catch-up, also usable alone) |
| `GET /api/dashboards` · `POST` · `GET/PATCH/DELETE /api/dashboards/:id` | dashboards; `PATCH` carries `rev` and is refused when stale (the guard `/config/dashboard.json` has today) |
| `PATCH /api/panels/:id` | a panel's viz, config, picks, memory, pin |
| `GET /api/vizzes` | the registry: each viz's id, title, scope, and its options with their types and defaults |

The viz registry is `mockups/lib/scenes.js` grown by one field per scene: `options`, a list of
`{ key, title, type: choice|number|flag, values, default }`. Panel settings are drawn from it, and
the URL parameters a view reads today (`?p=3h&mode=fill`, `?size=sm`) are those options.

### Live

- `GET /api/live` upgrades to a WebSocket (RFC 6455, text frames, ping/pong, close; no extensions).
- Client → server: `{ sub: [topics], since: <seq> }`, `{ unsub: [topics] }`.
- Server → client: `{ seq, at, topic, entity, id, op, data }` — a `change` row — and `{ hello,
  seq }` on connect.
- Topics: `work`, `project:<id>`, `fleet-run:<id>`, `dashboard:<id>`. A change is sent to a
  connection subscribed to any of its topics.
- **Catch-up:** on connect or reconnect the client says the last `seq` it applied; the server sends
  what followed, then goes live. If `since` is older than the log the client holds (or the gap is
  over a limit), the server says `{ reset: true }` and the client refetches.
- **In the page:** `mockups/lib/data.js` (new) holds one connection per dashboard in the grid's
  document, as `lib/store.js` holds the clock. A view asks it for a query and a topic and gets the
  rows and then their changes; a view on a page of its own opens its own connection. Views stop
  polling and stop reloading themselves.

### Dashboards

- **Switcher:** in the dashboard's top-left, a dropdown of dashboards with *New*, *Duplicate*,
  *Rename*, *Delete*. The URL is `/d/<id>`; `/` opens the first.
- **Panel settings:** the gear opens a modal (the filter modal's layer and style, `lib/layer.js`):
  the viz (from the registry), its options, the title, and *Follows the dashboard* or *Pinned to
  \<project\>*. Applying writes the panel and reloads that panel only.
- **Focus:** `{ project, fleetRun, live }` on the dashboard. The Work list sets it; panels that
  follow read it from the shared store and ask the API for that project or run. The shared clock
  (`lib/store.js`) stays as it is and stays in the page: the moment being looked at is not saved.
- **Saved:** every size dragged to, choice picked and filter set, as now — through the API.
- **First run:** if the database has no dashboard, one is made from `mockups/data/dashboard.json`
  when it exists, else from the Fleet watch layout in `lib/grids.js`.

### Moving machines

- `node monitor/cli.mjs export <file>` writes a consistent copy (`VACUUM INTO`); `import <file>`
  puts it in place, refusing to overwrite a non-empty database without `--replace`. Copying
  `monitor.db` while the monitor is stopped is the same thing.
- On open, the store compares `meta.schema` with the code's and runs the migrations between
  (numbered SQL files in `monitor/migrations/`), inside one transaction; a database newer than the
  code is refused, not guessed at.
- On the new machine each project is found again by identity and gets a `project_path` for that
  machine; history stays attached. A project not present there keeps its history and simply
  receives nothing new.

### What carries over from the 26 December draft

The read-only collector, no transcript text, loopback only, the recorded/inferred marking, and
idempotent rescans. Its file store (`events.jsonl`, `snapshot.json`), its server-sent stream and its
task, area, check, need and link entities are not built here.

## Order of work

Each phase leaves a working monitor.

1. **Store and collector.** `monitor/store.mjs`, migrations, the readers, the collector, the CLI's
   `export`/`import`. Tests on scratch folders, as `mockups/tools/*.test.mjs` do now. No view changes.
2. **API, and the views move over.** The routes; `lib/data.js` with fetch only. Views switch one at
   a time (Work list, timelines, tunnel, trends; then Fleet run, heatmap and equalizer, pipeline,
   master timeline), each reading `/api` for the focused project. The export scripts and the four
   JSON files are removed when the last view has moved.
3. **Live.** The WebSocket server, the change log's topics, catch-up; `lib/data.js` applies
   changes; polling and self-reloading are removed. The Fleet run view draws recorded progress.
4. **Dashboards.** Tables, routes, first-run import, the switcher, panel settings, focus and
   pinning. `/config/dashboard.json` and `mockups/data/dashboard.json` are removed.

## Testing

- Store: migrations from an empty file and from each earlier version; a newer file is refused.
- Collector: scratch projects with fleet records and transcripts → expected rows; a second pass
  appends no change; a missing source deletes nothing; an in-flight run opens and closes.
- API: each route against a seeded store.
- Live: handshake, framing (short, 16-bit and 64-bit lengths, masking), ping, close; subscribe,
  catch-up from a number, `reset` past the limit; two clients, one topic each.
- Dashboards: stale `rev` refused; duplicate copies panels; first-run import.
- Moving: export, import into an empty folder with different project paths, history still attached.
- In the browser: the dashboard on a running fleet — another project's run loads in every view; a
  change appears without a reload; a second dashboard is created, configured and survives a restart.

## Risks

- **`node:sqlite` is experimental.** Contained in `store.mjs`; the Node version the monitor needs is
  stated and checked at start.
- **Our own WebSocket code.** Small, but protocol code: it gets the tests above, and the client
  falls back to `GET /api/changes` polling if the socket cannot be opened.
- **The change log has gaps** for the hours the monitor was off. Views draw a gap as unknown, not as
  a straight line.
- **Moving ten views is most of the work.** One at a time, behind the same shapes they read now.
- **Database size.** Tool calls dominate; the roll-up bounds them. The size is shown by the CLI's
  `status`.

## Left to the builder (my calls)

- Exact column spellings, indexes, and which fields are columns and which JSON.
- The watch and pass intervals, and the catch-up limit.
- The modal's layout for panel settings.
- Whether `call` rows are written per call or in batches per pass.

## Open, for Luke

- Nothing blocking. The 90-day roll-up age and the project-identity rule (git remote, else name)
  are my assumptions; say if either is wrong.
