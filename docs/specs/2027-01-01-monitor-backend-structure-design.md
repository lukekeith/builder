# The monitor's backend, by subject, with an owner for everything it keeps

Status: designed 2027-01-01, not built. Waiting on the owner's approval.

## Why

The monitor works and its parts are sound: one database, a numbered change log, migrations, tested functions. What is
missing is who owns what.

- **The folders depend on each other both ways.** `collect/` imports `feeds/` and `feeds/` imports `collect/`.
- **A table has many writers.** `agent` is written from five files: `transcripts`, `tally`, `tokens`, `detail`, `fleet`.
- **Caches depend on being told.** `calls.mjs` is right only while every writer of calls remembers `callsMoved`.
- **Rules are written twice.** When a task counts as done is in both `kpis.mjs` and `counts.mjs`.
- **A KPI cannot be opened.** They are worked out together in two long functions of `kpis.mjs`.
- **Starting is a script.** `serve.mjs` joins everything at its top level, so a test cannot start a monitor and stop it.

Nothing a page shows changes. No answer of the API, message on the socket, table or setting changes either.

## The rules

1. **One owner for each group of data.** Only the owner's folder writes its tables. Others ask the owner.
2. **The owner keeps the cache** of what it wrote, and clears it in the same step as the write.
3. **Anyone may read.** A report may query any table. It never writes.
4. **Imports go one way**, down the list under Folders.
5. **Only the socket hub touches a connection.** The rest says what moved.
6. **What runs has `start()` and `stop()`**, called by one `Monitor`. Starting is quick; stopping ends its timers and
   watchers, and is safe twice or before a start.
7. **A class is for what holds state, has a life, or comes in several kinds.** A calculation stays a function.
8. **A test holds rules 1, 3, 4 and 5.** It needs no dependency and runs with the monitor's tests.

## Folders

Each may import those above it. Any may import `app/lib` and `app/schema` (plain functions and lists), and builder's own
`scripts/`, as the fleet records do now.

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

Above them all: `monitor.mjs` (the `Monitor`), `serve.mjs` and `cli.mjs` (the commands), `banner.mjs`. `sample.mjs`, `sample-tests.mjs` and
`testing.mjs` make up records, so they may write any table; nothing but tests, the catalog and `dev/` may use them.

An agent's spend and tokens belong to `agents/`, not to an owner of their own: they are saved, replaced and deleted with
the agent, in one transaction, and one owner is what keeps that whole.

### Where today's files go

| Today | Then |
|---|---|
| `store`, `feeds/problems` | `core/` |
| `collect/projects` | `projects/` |
| `collect/` `transcripts` `work` `activity` `spend` `tally` `tokens`; `feeds/` `sessions` `pace` `calls`; the reading half of `feeds/detail` | `agents/` |
| `collect/` `fleet` `fleets`; `feeds/waits` | `fleets/` |
| `feeds/tests` | `testruns/` |
| `repo/` `dashboards` `presets`; `misfits`, `approval` | `dashboards/` |
| `feeds/` `kpis` `counts` `hours` `lasting` `measures` `shares` `tokens` `views`; `repo/work`; the showing half of `feeds/detail` | `reports/` |
| `api`, `routes`, `live`, `feeds/states`; files and reload, out of `serve` | `web/` |
| `collect/index` | the pass and the watching to `monitor.mjs`; the tidying to each owner |

## The classes

| Class | Holds | Does |
|---|---|---|
| `Store` | the database, its prepared statements, the change log | `all` `get` `tx` `log`, as now |
| `Projects` `Agents` `Fleets` `Dashboards` `Presets` | the store, and the caches of their own data | the only writes to their tables; the reads others share |
| `Transcripts` `FleetRecords` `OpenSessions` | how far each file was read, watchers, timers | `start()` `stop()` `read(now)` |
| `Feed` | its last answer and when it goes stale | `make()` `stale()`: one for each of today's `STATES` |
| `SocketHub` | connections and what each listens to | `start()` `stop()` `moved(topic)` |
| `Monitor` | all of the above | `start()` `stop()`; stops in the reverse order of starting |

The three readers share the contract `start` `stop` `read`, not a base class: they have no code in common yet. Each is
given the owner it writes through. An owner is made with a store, so a test makes one over `:memory:`.

    const store = new Store(path)
    const projects = new Projects(store)
    const agents = new Agents(store, projects)
    const fleets = new Fleets(store, projects, agents)   // tells agents which run each belongs to: agents.ranIn(id, run)

`agents.callTimes(starts)` takes the place of `callTimes` and `callsMoved`: no one outside has to say calls moved.
`cli.mjs` is another process, so the owner still looks at SQLite's `data_version` before it trusts its cache.

## The KPIs

One file for each group in `reports/kpis/` (time, cost, tasks, features, code), listing definitions:

    { id: 'first-pass', reads: ['tasks'], make: ({ tasks }) => ({ at: ratio(tasks.clean, tasks.all, 100), since: tasks.since }) }

- **`reads`** names rows that are read once in a build and shared by all that need them: `tasks`, `stretches`, `spend`
  and so on, each a function in `reports/kpis/rows.mjs`. What counts as a done task is there, and only there.
- **Names, units and words** stay in `app/schema`. A test holds the two lists to each other, both ways.

## Heavy calculations

One process reads, calculates and answers, so a long calculation holds up the rest. Measured on the owner's records:
about 100 ms for the KPIs, 165 ms for the treemap's totals.

This design does not move them off. Reading shared rows once comes first, and is then measured. If one still takes more
than 50 ms, the next step is a design of its own: totals kept by the hour as records come in, or a worker with its own
read-only connection.

## The order

Each step ends with the monitor working, all tests passing and one commit. It may stop after any of them.

1. **The test of the rules**, with today's breaches listed by name. The list may only get shorter.
2. **`Store`, and the folders.** Files move and split; nothing in them is rewritten.
3. **The owners**, one at a time: dashboards and presets, projects, fleets, agents. The caches move in with them.
4. **The KPIs** as definitions, over shared rows. Measured before and after.
5. **The readers and the feeds** as classes, with `start()` and `stop()`.
6. **`Monitor`**, and `serve.mjs` down to reading its arguments and starting one. The list of breaches is empty and goes.

It is built in a worktree of its own: the owner's monitor restarts whenever a file in `monitor/` changes, and would
otherwise run half-moved code over real records.

## How it is proven

- **The same answers.** `dev/parity/answers.mjs` already asks two versions everything and compares every byte. It is run
  by hand after each step, with invented records and a fixed clock. Not in CI. Its old side is a commit from before the
  monitor was last restructured (`PIN` in `trees.mjs`), so step 1 lets it be told another: the commit before step 1.
- **The same records.** Both versions read the same made-up transcripts and fleet records from nothing, then a second
  time after they grow. Every table must be equal.
- **The same messages.** The socket tests stay as they are, and must pass unchanged but for their imports.
- **Start and stop.** New: a monitor starts and stops twice in one test and leaves no timer, watcher or socket.
- **No slower.** A first reading, a pass with nothing new and each feed are timed before and after.

## Not part of it

- NestJS, or any dependency. Builder has none, and no install step.
- A second database, or separate models for writing and reading.
- A table changed, added or renamed.
- An owner for every table, or every query sent through one.
- Any change to what a page shows.

## What can go wrong

- **Moved files break what names them:** `dev/parity/` (it loads the old and the new monitor by path), `app/` comments,
  docs. Step 2 searches for each old path.
- **Agents is the largest owner.** It is a folder of several files behind one class. If the class passes 400 lines, its
  live records (`live_*`) are the part to split off.
- **Work elsewhere in `monitor/` meanwhile** will conflict, step 2 above all. Steps 2 and 3 are best done without a gap.

## Where the rules come from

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
