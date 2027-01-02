# 2027-01-01-monitor-backend-structure — spec
> lg · no ticket

## Idea

**Why.** The monitor's backend works and its parts are sound: one database, a numbered change log, migrations, tested
functions. What is missing is who owns what. `collect/` and `feeds/` import each other. The `agent` table is written
from five files. A cache is right only while every writer remembers to say it wrote. A KPI cannot be opened by itself.
`serve.mjs` joins everything at its top level, so no test can start a monitor and stop it. This is for whoever changes
the monitor next.

**What success looks like.** A person using the monitor notices nothing. Someone changing it finds one owner for what
they want to change, one file for the KPI they want to read, and a test that says so when they break the order.

**In your words.**
- "it looks like the monitor backend is just a bunch of flat files, zero sense of a class structure" → D2, D5
- "I would trust online resources more if you could find solid references" → §builder, Where the rules come from
- "let's intake this so we can run it in the fleet" → D14

**The concept.** Every group of data has an owner, the only code that writes it, which also keeps its caches. Folders go
by subject, and imports go one way. What holds state or runs is a class with `start()` and `stop()`; a calculation stays
a function. One `Monitor` starts it all.

```mermaid
flowchart LR
  files[transcripts · fleet records] --> readers
  readers --> owners[owners: projects · agents · fleets · dashboards]
  owners --> store[(Store)]
  store --> reports[reports: KPIs · views' data]
  reports --> feeds --> hub[socket hub · routes] --> pages
  monitor[Monitor] -. starts and stops .-> readers & feeds & hub
```

**How it fits today.** `serve.mjs` opens the database, joins the API, the socket and the collector, then reads
everything once and watches for changes (`collect/index.mjs`). Functions in `feeds/` answer pages from the database, and
`feeds/states.mjs` names what is sent as it changes. Mapped against the folders below, today's imports already fit the
order, but for the sample records. So the order can hold without rewriting what the functions do.

**Approaches considered.** *Chosen:* move first, then give each subject its owner, a step at a time, holding every answer
to what it was. *Rejected:* folders by technical role (collectors, repositories, feeds), which Node's best practices
advise against; an owner for every table, which splits what is saved together; NestJS or an ORM, since builder has no
dependency and no install step; separate models for writing and reading, more than this needs.

## Apps

| App | In scope | What changes | Section |
|---|---|---|---|
| builder | ✅ | `monitor/`, and the tools in `dev/` that compare two versions of it; no page, skill, agent, command or plugin script | §builder |

**Sequencing:** one app, six phases, in the order under §builder.

**Backward compatibility:** the database file is opened by the old and the new code alike: no migration. `serve.mjs` and
`cli.mjs` stay where they are and take the same arguments.

**Blast radius:** `dev/parity/` and `dev/thumbs.mjs` load the monitor by path; comments in `app/` and `app/README.md`
name files that move.

## Decisions

<!-- The one place rulings live. Record the DECISION — and, in one line, why, and why the rejected option lost. A stated preference
     is the INPUT to a row, not the row. Write each Ruling as something later code can be checked
     against without re-interpretation:
       · positive and specific — "store the full number, mask at render", not "don't truncate"
       · scope named — which apps, screens or endpoints it binds
       · "etc." / "and so on" expanded into the list, or the test for membership stated
       · the rejected alternative named, with the reason it lost (check-obligations warns on a bare one)
       · the enforcement hook, where one exists (lint rule, script, test)
     🔴 NEVER quote the user's prompt as the ruling. Operationalize it: a closed list, a measured
     value, an enumerated set of deviations. A ruling a stranger could implement two ways is not
     written yet.
     Who/date carries the provenance, so the Ruling itself needs no quote marks.
     The owner's own words go in §Idea "In your words", linked to this row — never in the Ruling.
     OPEN rows block the build go-ahead. Never delete a ruling; supersede it in place with a date. -->

| # | Decision | Ruling | Who / date |
|---|---|---|---|
| D1 | Owners | One for each group of data, as the table under Folders: only its folder writes its tables; anyone may read any table. Not one per table: an agent's rows are saved together. Held by `monitor/structure.test.mjs` | owner 2027-01-01 |
| D2 | Folders | `core` `projects` `agents` `fleets` `testruns` `dashboards` `reports` `web`, each importing only those before it. Not by technical role: one subject would be spread over all of them | owner 2027-01-01 |
| D3 | Spend, tokens, live records | Belong to `agents/`, written in the agent's own transaction. Not owners of their own: a failure between two would leave half an agent | owner 2027-01-01 |
| D4 | Caches | The owner that writes keeps them and clears them in the same step. `callsMoved` is deleted. SQLite's `data_version` is still read, since `cli.mjs` writes from another process | owner 2027-01-01 |
| D5 | Classes | For what holds state, has a life or comes in several kinds: those listed under The classes. A calculation stays an exported function; no class holds only static functions | owner 2027-01-01 |
| D6 | KPIs | One definition each, over rows read once in a build; names, units and words stay in `app/schema`. Not a class each: they hold nothing | owner 2027-01-01 |
| D7 | Heavy calculations | Measured at the end of phase 4. One over 50 ms is written down in the ledger and the report; nothing is moved to a worker or kept by the hour here | owner 2027-01-01 |
| D8 | Nothing changes | API answers, socket messages and every table but `meta` are byte for byte what they were, for the same records and clock. A difference is a regression: the expected side is never changed to match. The one allowed: D10 | owner 2027-01-01 |
| D9 | Dependencies and schema | None added; no file added to `monitor/migrations/` | owner 2027-01-01 |
| D10 | Reports write nothing | `kpis.mjs` writes `first_read` today when nothing has. It will work the same value out and not write it; the hourly tidying still writes it. So `meta` may lack that row until then. Not an exception in the test: it would be the only one | (assumed at intake) 2027-01-01 |
| D11 | When a task is done | One function in `reports/kpis/rows.mjs`, used by the KPIs and `counts.mjs`. Each keeps the filter on projects it has now, so neither answer moves. Not one filter: that could change a figure | (assumed at intake) 2027-01-01 |
| D12 | Comparing with a later commit | `dev/parity/answers.mjs` takes the commit to compare with. One after the restructure of 2026-12-30 is used as it is, without the edits and the mapping of ids its old base needs. Without one it works as now | (assumed at intake) 2027-01-01 |
| D13 | What is not a fleet's | `ownPage` and `openTerminal` go from `feeds/waits.mjs` to `web/`: one judges a request, the other opens a window | (assumed at intake) 2027-01-01 |
| D14 | Who builds, and when it lands | The fleet, in its own worktree. It lands on `main` once, after all six phases and after the owner has tried it. Not phase by phase: the owner's monitor restarts on every change under `monitor/` | owner 2027-01-01 |
| D15 | Changeset | None: nobody using builder or the monitor would notice. Not a patch for the record: the changelog is for what users see | (assumed at intake) 2027-01-01 |
| D16 | What the structure test reads | Every `.mjs` under `monitor/` but `*.test.mjs`, `testing.mjs`, `sample.mjs` and `sample-tests.mjs`. Writes: `insert`, `update`, `delete` and `replace` in SQL, and `put('<table>'` and `del('<table>'`. A table's name put together (`delete from ${t}`) is a breach wherever it is but in `core/store.mjs`, so those in `tally`, `pace` and `fleet` are written out. Imports of types do not count. Connections (rule 5): only `web/` imports `node:http` or `node:net`. Until task 6 it goes by the table of where today's files go. Not by reading what runs: a path no test takes would pass | auto (recommended) 2027-01-01 |
| D17 | What may be imported from `app/` | `app/lib` and `app/schema` by all; `app/views` by `dashboards/approval.mjs` alone, which reads the list of views. Not `app/views` by all: a view would become a part of the monitor | auto (recommended) 2027-01-01 |
| D18 | `source_pos` and `meta` | `Store` gets `seen(path)`, `saw(path, sig)`, `forget(path)`, `pathOf(session)` and `trimLog(before)`, and keeps `meta(key, value)`, which any folder but `reports/` may call to write. Not a write of `source_pos` by each reader: that breaks rule 1 | auto (recommended) 2027-01-01 |
| D19 | Opening a session in detail | The route asks `Transcripts.detail(id)`, which reads the file and writes through `Agents`. Not `Agents`: an owner would then need the reader that is made with it. Where there are no transcripts (the sample records) nothing is read, as now | auto (recommended) 2027-01-01 |
| D20 | The order of a pass | `Monitor` keeps today's: transcripts, each project's fleet records, fleets not found, which run each agent belongs to, titles, those not read in full, tokens, old live records, open sessions, tidying, `last_pass`. So `Transcripts` has `read(now)` for the first and `rest(now)` for titles to tokens. A transcript of a fleet that grew is told to `Monitor`, which asks `Fleets` to link it. Not each reader at its own time: the change log would be in another order | auto (recommended) 2027-01-01 |
| D21 | The web server | One more class, `Server` in `web/`: both addresses, routes, files, reload in development and the sample records, with `start()` and `stop()`. `monitor.mjs` opens no connection itself. Not inside `Monitor`: that breaks rule 5 | auto (recommended) 2027-01-01 |
| D22 | What git is asked by the reports | `Store` has a `signal`, aborted as it closes; the git commands of `lasting` and of the commits are started with it, and what comes back after is dropped without a word. Not a class for them: they are calculations that keep an answer | auto (recommended) 2027-01-01 |
| D23 | The order of the KPIs in the answer | As today, by a list of ids in `reports/kpis/index.mjs`; a KPI with nothing to say is left out as now. Not the order of the files: the answer's bytes would change | auto (recommended) 2027-01-01 |
| D24 | Which documents follow the new paths | Comments in `app/`, `app/README.md`, `dev/`, and the monitor's own. Not `docs/specs/`, `docs/plans/` or `docs/research/`: they say what was so when written | auto (recommended) 2027-01-01 |

## Contract

No interface changes. What must stand exactly as it is:

| Contract | Producer | Consumers | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| every route of `/api` and `/sample/api` | builder | builder (the pages) | as now | as now | byte for byte as now | as now |
| the socket `/api/live`, its topics and messages | builder | builder (the pages) | as now | as now | as now | as now |
| `serve.mjs` and `cli.mjs`: place, arguments, output | builder | builder (`package.json`, `dev/`, the walk) | — | as now | as now | as now |

## Schema & API changes

No schema change (established 2027-01-01).

**Data plan:** nothing to fill in or move. Existing rows are read as they are.

## builder

### The rules

1. Only the owner's folder writes its tables. Others ask the owner.
2. The owner keeps the cache of what it wrote, and clears it in the same step as the write.
3. Anyone may read any table. Reports write nothing.
4. Imports go down the list of folders only.
5. Only `web/` touches a connection; only the socket hub holds the sockets. The rest says what moved.
6. What runs has `start()` and `stop()`, called by `Monitor`. Starting is quick. Stopping ends its timers, watchers and
   child processes, and is safe twice or before a start.
7. A class is for state, a life, or several kinds.
8. `monitor/structure.test.mjs` holds rules 1, 3, 4 and 5 with no dependency, and is run with the monitor's tests.

### Folders

Each may import those above it. Any may import `app/lib` and `app/schema` (plain functions and lists; `app/views`: D17),
and builder's own `scripts/`, as the fleet records do now.

| Folder | What it is | Writes |
|---|---|---|
| `core/` | the database, the change log, what has been read so far, problems | `meta` `change` `source_pos` |
| `projects/` | projects and where they are on this machine | `project` `project_path` |
| `agents/` | transcripts and open sessions: reading, keeping, what an agent did, used and cost | `agent` `stretch` `call` `call_minute` `step` `asked` `tally` `touched` `spend` `tokens` `live_*` |
| `fleets/` | fleet records, and what waits on a person | `feature` `fleet_run` `run` `dispatch` `progress` `stop` `ignored` |
| `testruns/` | test runs, read from their files and never written | nothing |
| `dashboards/` | dashboards, panels, presets, which settings fit, approval | `dashboard` `panel` `preset` |
| `reports/` | what is worked out from several subjects: the KPIs, hours, shares, the views' data | nothing |
| `web/` | routes, the socket hub, what is sent as it changes, files, reload in development | nothing |

Above them all: `monitor.mjs` (the `Monitor`), `serve.mjs` and `cli.mjs` (the commands), `banner.mjs`.
`sample.mjs`, `sample-tests.mjs` and `testing.mjs` make up records, so they may write any table; only tests, `dev/` and,
for the catalog's sample records, `web/` may use them.

An agent's spend and tokens belong to `agents/`, not to an owner of their own: they are saved and replaced with
the agent, in one transaction, and one owner is what keeps that whole.

### Where today's files go

| Today | Then |
|---|---|
| `store`, `feeds/problems` | `core/` |
| `collect/projects` | `projects/` |
| `collect/` `transcripts` `work` `activity` `spend` `tally` `tokens`; `feeds/` `sessions` `pace` `calls`; the reading half of `feeds/detail` | `agents/` |
| `collect/` `fleet` `fleets`; `feeds/waits`, less its last two functions | `fleets/` |
| `feeds/tests` | `testruns/` |
| `repo/` `dashboards` `presets`; `misfits`, `approval` | `dashboards/` |
| `feeds/` `kpis` `counts` `hours` `lasting` `measures` `shares` `tokens` `views`; `repo/work`; the showing half of `feeds/detail` | `reports/` |
| `api`, `routes`, `live`, `feeds/states`; `ownPage` and `openTerminal`, out of `feeds/waits`; files and reload, out of `serve` | `web/` |
| `collect/index` | `monitor.mjs`, whole, in phase 2; then the tidying to each owner (phase 3), the watching to the readers (phase 5); `unseen` to `fleets/` |
| `collect/collect.test` | `monitor.test.mjs`: it tests the pass |

`migrations/` stays where it is. What is found by a file's own place is set right as it moves: the migrations (`store`),
`../app` (`approval`, `serve`), the builder this is part of (`waits`), and the newest file under all of `monitor/` that a
page compares itself with in development (`BOOT`). `serve.mjs` keeps reading the dashboard a machine had
(`mockups/data/dashboard.json`) and hands it over: `app/imports.test.mjs` names it as the one file that may.

### The classes

| Class | Holds | Does |
|---|---|---|
| `Store` | the database, its prepared statements, the change log | `all` `get` `tx` `log` and the rest as now; D18 and D22 |
| `Projects` `Agents` `Fleets` `Dashboards` `Presets` | the store, and the caches of their own data | the only writes to their tables; the reads others share |
| `Transcripts` `FleetRecords` `OpenSessions` | how far each file was read, watchers, timers | `start()` `stop()` `read(now)` |
| `Feed` | its last answer and when it goes stale | `make()` `stale()`: one for each of today's `STATES` |
| `SocketHub` | connections and what each listens to | `start()` `stop()` `moved(topic)` |
| `Server` | the two listening addresses, the pages listening for a saved file, the sample records | `start()` `stop()` (D21) |
| `Monitor` | all of the above | `start()` `stop()`; stops in the reverse order of starting |

The three readers share the contract `start` `stop` `read`, not a base class: they have no code in common yet. Each is
given the owner it writes through. An owner is made with a store, so a test makes one over `:memory:`.

    const store = new Store(path)
    const projects = new Projects(store)
    const agents = new Agents(store, projects)
    const fleets = new Fleets(store, projects, agents)   // tells agents which run each belongs to: agents.ranIn(id, run)

What is hung on the database today gets a place: `machine` and `roots` in `Projects` (`machine` is still made only when
first needed, so `cli.mjs status` writes nothing and `scan` looks where it does now), `toldSessions` in `Agents`, and what
is followed, tried and priced in `Transcripts`. The sample's `tests` and `commits` are given to its store when it is made.

`agents.callTimes(starts)` takes the place of `callTimes` and `callsMoved`: no one outside has to say calls moved.
`cli.mjs` is another process, so the owner still looks at SQLite's `data_version` before it trusts its cache.

### The KPIs

One file for each group in `reports/kpis/` (time, cost, tasks, features, code), listing definitions:

    { id: 'first-pass', reads: ['tasks'], make: ({ tasks }) => ({ at: ratio(tasks.clean, tasks.all, 100), since: tasks.since }) }

- **`reads`** names rows that are read once in a build and shared by all that need them: `tasks`, `stretches`, `spend`
  and so on, each a function in `reports/kpis/rows.mjs`. What counts as a done task is there, and only there;
  `counts.mjs` uses it. The KPI leaves throwaway projects out and the treemap does not at that point, so each keeps that
  filter of its own on top (D11).
- **Names, units and words** stay in `app/schema`. A test holds the two lists to each other, both ways.

### The order

Six phases. Each ends with the monitor working, every test passing, lint, format and types clean, and the comparisons
under Testing without a difference. One commit for each task.

**1. Safety net**
1. `monitor/structure.test.mjs` (D16), with today's breaches listed by name. The list may only get shorter.
2. `dev/parity/answers.mjs` takes a commit to compare with (D12), and `preload.mjs` finds the store at either place, as
   it is now and as a class. The commit is the one this work starts from. With one given: `trees`, `seed`, `serve` and
   `ids` leave out what is only for the old base; both sides are asked in today's ids; and it also asks the routes the old
   base had not (`/api/kpis/hours`, `/api/view/measure`, `/api/view/days`, `/api/datasets`, `/api/tests`), compares the
   sample's answers whole, and compares what the socket sends: each topic on subscribing, after records are added, and
   after time passes.
3. A check in `dev/parity/` has both versions read the same invented transcripts and fleet records from nothing, then
   again after they grow, and compares every table but `meta`'s `first_read`. Both read at one and the same path, one
   after the other, with the files' times set: paths and times are in the tables.
4. Times taken by a tool in `dev/parity/`, the two versions in turn, the median of five: a first reading, a pass with
   nothing new, and each feed. Written in the ledger and the report.

**2. Folders: files move and split, nothing in them is rewritten**
5. `core/` `projects/` `agents/` `fleets/` `testruns/` `dashboards/`, with their tests.
6. `reports/` and `web/`; `detail.mjs` split into its reading and its showing half; D13.
7. Every old path in `dev/`, `app/` and the docs. Searched for until none is left.

**3. Owners**
8. `Store`, with the methods it has now.
9. `Dashboards` and `Presets`.
10. `Projects`.
11. `Fleets`, with the waits left out of the count.
12. `Agents`: a session saved with its spend, tokens, steps and live records in one transaction. Nothing deletes one.
13. The tool-call cache inside `Agents` (D4).

**4. KPIs**
14. `reports/kpis/rows.mjs`: rows read once in a build; D10 and D11. When the monitor began is one function there, used by
    the KPIs and by `focusOf`, which today takes the present moment until the KPIs have been asked for.
15. Each KPI a definition, in files by group. A test holds them to the list in `app/schema`, both ways.
16. Measured again (D7).

**5. Readers and feeds**
17. `Transcripts`, `FleetRecords` and `OpenSessions`.
18. `Feed` in place of the entries of `STATES`, and `SocketHub`.

**6. One Monitor**
19. `Monitor`, and `serve.mjs` down to its arguments and starting one.
20. The list of breaches, now empty, is deleted; `app/README.md` says how the backend is laid out.

### Where the rules come from

| Rule | Source |
|---|---|
| One owner for a group, not for a table; reads may go around it | [Microsoft, persistence layer](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design), [reads](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/cqrs-microservice-reads) |
| What is saved together has one owner | [Fowler, aggregate](https://martinfowler.com/bliki/DDD_Aggregate.html) |
| The writer clears the cache | [Microsoft, cache-aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) |
| Folders by subject, simple layers | Node best practices: [components](https://raw.githubusercontent.com/goldbergyoni/nodebestpractices/master/sections/projectstructre/breakintcomponents.md), [layers](https://raw.githubusercontent.com/goldbergyoni/nodebestpractices/master/sections/projectstructre/createlayers.md) |
| Imports one way, held by a check | VS Code: [layers](https://github.com/microsoft/vscode/wiki/Source-Code-Organization), [lint rules](https://github.com/microsoft/vscode/wiki/Custom-eslint-rules) |
| Start and stop | [OpenTelemetry, component](https://raw.githubusercontent.com/open-telemetry/opentelemetry-collector/main/component/component.go) |
| The hub apart from what makes the data | [Grafana Live](https://grafana.com/docs/grafana/latest/setup-grafana/set-up-grafana-live/) |
| Long calculations | [Node, the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop), [Prometheus, recording rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/) |

Where a class is right (rule 7) is a judgement: none of these sources rules on it. One subject's folder using another's
owner directly, and the exact list of folders, are this design's own.

## Testing

- **builder.** The suites `monitor`, `pages` and `rules` pass after every task. Tests move with their files and change
  only what they import, except where a task makes a new class. New: the structure test; each owner over `:memory:`; the
  KPI definitions against `app/schema`; a `Monitor` started and stopped twice in one test, leaving no timer, watcher,
  child process or socket; and one stopped while it is still starting, which never makes its first pass.
- **By hand at the end of each phase, not in CI:** the same answers (task 2's tool) and the same tables (task 3's).
- **No slower:** the times of task 4, taken again at the end of phases 4 and 6. More than a tenth slower is a regression.
- **The walk.** On a monitor of its own with a scratch `CLAUDE_CONFIG_DIR`: the dashboard opens with its starters; a
  panel is added, set and removed; a preset is saved and deleted; a session opens in the Session view; a transcript that
  grows shows within about two seconds; the catalog's samples draw; stopping the monitor ends it at once. Its folder is
  empty to begin with: the walk writes invented transcripts under `projects/` in it first, and adds lines to one.
- **The owner's look, before it lands:** the same steps, on the finished build in the fleet's worktree, started on a
  port of its own over invented records.

## Out of scope

- Any dependency, NestJS included.
- A second database, or separate models for writing and reading.
- A table added, changed or renamed.
- An owner for every table, or every query sent through one.
- Moving a calculation off the main process (D7).
- Anything a page shows. A bug found on the way is written down, not slipped in.

## Findings & risks

| # | Finding | Resolution |
|---|---|---|
| F1 | `dev/parity/trees.mjs` edits files only its old base has, and `ids.mjs` maps that base's ids | D12; task 2 |
| F2 | `monitor/feeds/kpis.mjs` writes `meta` while answering a page | D10; task 14 |
| F3 | The rule for a done task is the same in two places, but what each leaves out before it is not | D11; task 14 |
| F4 | Opening a session in detail writes what it read (`detailOf`), from a GET | It stays so; the route asks `Transcripts` (D19). Task 12, and 17 |
| F5 | `Agents` is the largest owner | A folder of several files behind one class. Past 400 lines its live records are split off; the 800-line rule stands. Task 12 |
| F6 | Other work in `monitor/` during phases 2 and 3 would conflict | The owner keeps other changes out until it lands |
| F7 | `fleets/` writes two tables of others today: `agent.run_id` (`link`) and `project.untimed` (`derive`) | `agents.ranIn`, as designed, and `projects.untimed(id, n)`. Tasks 10 to 12 |
| F8 | What is saved for several owners at once (a fleet's records, a transcript and how far it was read) is one transaction today | `store.tx` inside another joins it, as now; every owner writes through it. Tasks 8 to 12 |
| F9 | A project first met in a transcript that then fails to be read is taken back, but `roots` still has its id; what follows in that project cannot be saved until the monitor starts again | A bug from before, kept as it is and told to the owner (Out of scope). Task 10 |
| F10 | Left running by today's stop: the watching of `app/`, the two servers, the first pass's timer, the pass and its watchers, the sample's database, a topic asked for again after three seconds, and git | Each ended by the class that has it. Tasks 17 to 19 |
| F11 | `app/imports.test.mjs` lists the files that may name `mockups` | `serve.mjs` keeps that line, so the test does not change. Task 19 |
| F12 | CI runs `mounts`, `together` and `bars` through `preload.mjs`, which fails once the store moves | Task 2 is before task 5, and each is run at the end of phases 2 and 3 |
| F13 | SQL without an `order by` gives rows in an order that a change of its text can change | Moved queries keep their text; one that has to change is held by tasks 2 and 3 · build-time risk: tasks 14 and 15 |
| F14 | What is asked of git or worked out may still be under way when the store closes | D22; the test of stopping waits for it · build-time risk: task 19 |

## Plan

The plan, task by task: `docs/specs/2027-01-01-monitor-backend-structure/PLAN.md` (§PLAN.md).

- Phase 1 · Task 1 · The structure test
- Phase 1 · Task 2 · The same answers, compared with a later commit
- Phase 1 · Task 3 · The same tables, from the same records
- Phase 1 · Task 4 · Times to hold it to
- Phase 2 · Task 5 · The folders of what is kept
- Phase 2 · Task 6 · `reports/` and `web/`
- Phase 2 · Task 7 · No old path is left
- Phase 3 · Task 8 · `Store`
- Phase 3 · Task 9 · `Dashboards` and `Presets`
- Phase 3 · Task 10 · `Projects`
- Phase 3 · Task 11 · `Fleets`
- Phase 3 · Task 12 · `Agents`
- Phase 3 · Task 13 · The tool calls' times, kept by who writes them
- Phase 4 · Task 14 · Rows read once in a build
- Phase 4 · Task 15 · Each KPI a definition
- Phase 4 · Task 16 · Git ends with the store, and the times again
- Phase 5 · Task 17 · The three readers
- Phase 5 · Task 18 · `Feed` and `SocketHub`
- Phase 6 · Task 19 · One `Monitor`
- Phase 6 · Task 20 · No breach is left, and how it is laid out

## Fixes

- [x] builder: a transcript that grows shows within about two seconds, also when `projects/` is made after the monitor starts — expected about 2 s, saw 2.6 to 14.5 s in the API and 2.9 to 14.8 s on the page (agent walk round 1). Cause: `Transcripts.start()` in `monitor/agents/transcripts.mjs` tries to watch `<config>/projects` once; with no such folder the error is swallowed and only the 15 s pass reads. With the folder there at the start it took about 0.5 s. Ruling: main tries only once too, so this is a bug from before; §Testing's walk starts on an empty folder and asks for two seconds, so it is fixed here, openly and only this: the watch is tried again until it holds, and `stop()` still ends everything. Its test makes the folder after the start. It needs a changeset. Done in 0949e37: tried every second until it holds, then what was written to in the last day is read; phase tier GREEN. The next walk covers only this.
