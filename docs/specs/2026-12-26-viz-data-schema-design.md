# One data schema under every Builder visualization

Status: early draft · 2026-12-26 — superseded by [the monitor data layer](2026-12-28-monitor-data-layer-design.md), which is what was built

## Why

`mockups/` holds fourteen Three.js views of what Builder does: a machine-wide orbit, fleet lanes,
agent heartbeats, and the cube view where everything Builder has built stays on the board and
accepted specs show as framing. Each one draws from its own hand-made sample data. To let a person
switch between views in one UI, every view has to read the same data, produced by the same process,
so that picking a different picture never changes what is being measured.

Builder already records almost all of it, per project: `MANIFEST.md` (stage, size, apps, park
reason, sign-off), `PLAN.md` (phases and tasks), `.builder/fleet/fleet.json` (status, lane timings,
tokens and cost per run, groups, what landed), the archive folder, and one commit per task in git.
Three things are missing: a machine-wide list of projects, a record of change over time (the fleet
file holds only the current state, and sign-off deletes `PLAN.md`), and any statement that a feature
builds on an earlier one.

## Goals

- One versioned schema that all fourteen mockups can be drawn from, with no view-specific fields.
- History is kept: a view can replay how a project grew from its first landed task to now.
- Work that is accepted but not built is first-class (the "framing"), not a special case of a view.
- Works on projects that already exist: their history is back-filled from the archive and git.
- Live enough for a fleet run: a state change shows within about two seconds.
- A view is a small module that declares what it needs and receives data; it never reads Builder's
  files itself.

## Non-goals

- The switcher UI, the look of any view, and which views ship. This doc is the data under them.
- Changing how Builder plans, builds, reviews or merges.
- Anything hosted or shared between machines. No account, no upload.
- Acting on Builder from the UI (unpark, retry, sign off). The data layer is read-only.
- The Codex port.

## Anti-goals

- A collector that writes inside a project's repository or worktrees. It only reads them.
- A fact that was guessed shown the same way as a fact that was recorded.
- Slowing down or blocking a Builder run to feed the visualization.
- Transcript text, prompts, file contents or secrets in the store. Names, paths, counts, times and
  costs only.

## Approaches

1. **Views read Builder's files directly.** Nothing new to store. But every view re-implements the
   parsing, two views can disagree, and there is no history: once a feature is condensed its plan is
   gone from the working tree. Rejected.
2. **A current-state snapshot only.** One collector, one JSON document, simple views. Serves the
   live views well, but cannot replay growth, and "what changed since yesterday" needs a diff of two
   snapshots that nobody kept. Rejected: it cannot serve the cube view.
3. **An append-only event log, with the snapshot computed from it (chosen).** Events are the record;
   the snapshot is a fold over them. Live views read the snapshot, growth views read the log, and
   both come from one process. Costs a little more to build, and the log needs stable ids so a
   rescan never duplicates.

How the log is filled was a second choice. A read-only collector that derives events from files and
git was chosen over Builder emitting events as it works: the collector needs no change to Builder
and can back-fill old projects. The schema is written so Builder could emit the same events natively
later.

Whether a feature is net-new or builds on an earlier one: recorded going forward, inferred for
history (decided by Luke, 2026-12-26).

## Design

### The store

One store per machine, under Claude's config directory (resolved the way `scripts/` already resolve
it, never a hardcoded `~/.claude`): `builder/viz/`.

| File | What it is |
|---|---|
| `events.jsonl` | Append-only. One event per line. The record. |
| `snapshot.json` | Current state, rebuilt from the log. Safe to delete. |
| `projects.json` | The projects the collector knows, with the last position read in each source. |

Every document carries `v: 1`. A reader that sees a higher major version refuses rather than guess.

### Entities

| Entity | Id | Fields |
|---|---|---|
| **Project** | slug of the repo folder + short hash of its path | path, name, apps[], target branch |
| **Area** | `<project>/<app>/<area>` | app, path prefix. A stable region of code: the app, then its top-level source folder. |
| **Feature** | `<project>/<folder name>` | name, size, stage, status, apps[], program, kind, buildsOn[], branch, pr, createdAt, landedAt |
| **Task** | `<feature>#T<n>` | phase, name, app, state, areas[], linesAdded, linesRemoved, commit, fixRounds |
| **Session** | Claude session id, or `<run>/<lane>/<n>` for a dispatch | project, feature, task, role, model, effort, parent, startedAt, endedAt, lastActivityAt, toolCalls, tokens, costUsd, contextPct |
| **Run** | `<project>/<start time>` | project, startedAt, endedAt, target, lanes |
| **Check** | `<feature>/<suite>/<test id>` | suite, tier, result, durationMs, at |
| **Need** | `<feature>/<type>` | type, reason, next, since, blocks[] |
| **Link** | `<from>→<to>/<type>` | type, confidence |

Fixed vocabularies:

- `stage`: spec, aligned, audited, planned, building, built, signed-off, verified, shipped (as the
  manifest writes it).
- `status`: running, queued, waiting (needs a person), parked, failed, done.
- `task.state`: framed (accepted, not started), building, built, fix (built after a fix round),
  failed.
- `feature.kind`: new, deepen, modify, fix.
- `session.role`: orchestrator, planner, implementer, reviewer, verifier, walker, interactive.
- `need.type`: walk, ship, decision, parked, failed.
- `link.type`: depends-on, builds-on, same-feature (one feature's lots in two apps).
- `confidence`: recorded, inferred. On `feature.kind`, `feature.buildsOn`, `task.areas` and every
  link. Views decide how to show the difference; the schema only guarantees it is there.

### What a Session and a Run are

- **A Session is one agent's stretch of work.** Three kinds share the entity: a fleet lane run, a
  dispatch inside one (`parent` is the lane run; role and task come from the fleet's per-dispatch
  meter), and a person's own Claude session in the project (`role: interactive`). Any field the
  source does not hold is null: an interactive session has no task or effort, and a finished fleet
  dispatch keeps only what the meter kept.
- **A Run is synthesized.** `fleet.json` has no run id, so a run is the project plus the earliest
  `runStartedAt` among the features that share one fleet process. Past runs are rebuilt from the
  fleet archive rows by overlapping times and carry `confidence: inferred`.
- **Reading transcripts.** The collector reads a transcript's structure (timestamps, tool-call
  entries, usage numbers) to count and time things. No message text is stored or served.

### History is thinner than live data

Some records exist only while a feature is being built: the build ledger
(`.builder/<feature>/progress.md`) and verifier verdicts (`.builder/verify/`) are git-ignored and
removed at ship. So:

- **Live:** task-to-commit mapping, fix rounds and check results are read from those files and are
  `recorded`.
- **Back-filled:** a landed feature gets one built task per task commit between its go-ahead and its
  sign-off, matched to the plan index (read from git at the go-ahead commit) by order, with
  `confidence: inferred`. Lines and areas come from the commit itself and are exact. `fixRounds` is
  null and there are no check results.

The cube view needs only the count, areas and lines of landed tasks, so it is exact on old projects;
task names on old cubes may be off by one where a fix commit sat between two tasks.

### Events

Envelope: `{ v, id, ts, project, type, entity, data, source: { kind, ref }, confidence }`.
`source.kind` is one of manifest, plan, fleet, git, session, archive, inferred; `ref` is the path,
commit or session it was read from. `id` is a hash of type, entity and the source position, so
reading the same thing twice produces the same id and the second is dropped.

| Type | When | Carries |
|---|---|---|
| `project.seen` | first scan of a project | path, apps |
| `feature.created` | a feature folder first appears | name, size, apps, kind, buildsOn |
| `feature.stage` | manifest `state:` changes | from, to |
| `feature.status` | fleet status or `blocked:` changes | from, to, reason |
| `task.framed` | a plan is accepted (go-ahead) | phase, name, app |
| `task.started` / `task.built` / `task.fix` | the ledger or the task's commit | commit, areas, lines |
| `session.started` / `session.ended` | a dispatch or fleet lane run | role, model, tokens, cost |
| `session.beat` | sampled while live, at most one per session per 2 s | toolCalls, contextPct |
| `check.result` | a verifier verdict | suite, result, duration |
| `need.opened` / `need.closed` | a wait on a person starts or ends | type, reason |
| `feature.landed` | merged to the target | commit |
| `link.added` | a dependency or builds-on is known | type, confidence |

`session.beat` is the only high-volume type. Beats older than a day are dropped when the log is
compacted; everything else is kept for good.

### The snapshot

`{ v, asOf, projects[], areas[], features[], tasks[], sessions[], runs[], checks[], needs[], links[] }`,
each a flat list of the entities above, joined by id. It is exactly the fold of the log, and a test
holds that: fold(events) equals the snapshot the collector wrote.

### Where each fact comes from

| Fact | Source |
|---|---|
| Projects | folders Claude has sessions for that contain `.claude/builder.md`; a `roots` list in the store's config overrides |
| Feature stage, size, apps, park reason | `<registry>/*/MANIFEST.md` and its git history |
| Tasks framed | `PLAN.md` task index, read at the go-ahead commit |
| Tasks built, lines, areas | the task's commit (`git log --numstat`); mapped to its task by the build ledger while it exists, by order afterwards |
| Status, lanes, cost, tokens | `.builder/fleet/fleet.json` and the fleet archive rows |
| Session activity | the session's transcript file: its size and tool-call count, never its text |
| Checks | verifier verdict files |
| Landed features | `<registry>/_archive/*/SPEC.md` header and the merge commit |
| Depends-on | `PROGRAM.md` §Children, fleet `groups` |
| Builds-on, kind | recorded line (below), else inferred |

### Builds-on and kind

- **Recorded, going forward.** `/builder:spec` writes two lines the archive keeps:
  `kind: new | deepen | modify | fix` and `builds-on: <feature>[, <feature>] | none`. Builder
  proposes both from the brainstorm and the person confirms them with the rest of the spec. This is
  the one change to Builder's own skills, and it ships separately from the collector.
- **Inferred, for history.** A feature builds on the earlier feature whose files it changed most.
  If under a threshold of its changed lines fall in files an earlier feature created, it is `new`;
  otherwise `deepen` when it mostly adds, `modify` when it mostly rewrites, `fix` when it is small
  and its commits are `fix(…)` commits. Inferred values carry `confidence: inferred`, and a recorded line
  always replaces them.

### How views get data

- A local server bound to 127.0.0.1 serves `GET /snapshot`, `GET /events?since=<id>` and a
  server-sent stream of new events.
- A small client store in the page holds the snapshot, applies events as they arrive, and exposes
  selectors by scope: machine, project, fleet run, feature.
- A view is a module: `meta = { id, title, question, scopes, needs }` and `mount(stage, store)`.
  The switcher lists the views whose `scopes` include the current selection.
- A fixture generator produces sample data in this schema (tasks, sessions, areas, links and
  events included; today's `mockups/lib/data.js` holds only per-feature totals and is replaced).
  It loads through the same store, so every view can be developed and tested without a live
  project. The bar is that every view renders from the schema, not that it matches today's
  mockup pixel for pixel.

### Order of work

1. Schema, validator, fixture, client store; port Build blocks and Session helix to it.
2. Collector back-fill from archive and git; the cube view replays a real project.
3. Live: fleet state, sessions, needs; port the remaining twelve views.
4. `kind:` and `builds-on:` in `/builder:spec`.

## Constraints

- Node only, no new runtime dependency for the collector; it follows the patterns in `scripts/`.
- Read-only toward every project. The store is the only place written.
- The server listens on loopback only.
- A full rescan of a project is idempotent: the log is byte-identical after a second scan.
- Unit-testable on scratch repos, the way `scripts/test/` already tests fleet and registry code.

## Left to the builder (my calls)

- File and script names, and the exact JSON field spellings.
- How an Area is cut below the app (top-level source folder is the starting rule).
- The inference thresholds, tuned against two or three real projects' histories.
- Polling versus file watching for the live path.
- Whether the log is one file or one per project behind the same reader.
- Compaction schedule for `session.beat`.

## Open, for Luke

- Does the visualization ship in the plugin for every Builder user, or stay a tool on this machine
  for now? It changes packaging and the release, not the schema.
