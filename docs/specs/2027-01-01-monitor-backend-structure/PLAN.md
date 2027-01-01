# The monitor's backend, by subject — implementation plan

> **For agentic workers:** this plan is executed by `/builder:build`, one task at a time, with a
> fresh implementer per task, tested and reviewed as the go-ahead's test plan sets. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each group of the monitor's data has one owner, and one `Monitor` starts and stops it all; every answer stays as it was.

**Architecture:** First a safety net: a structure test, and comparisons with commit `1122618`, which this work starts from. Then files move, unchanged; then classes and definitions replace loose functions.

**Commands** (`npm --prefix dev run …`, made in Task 3)**:** `same` compares answers, socket and tables with `1122618`; `check` is lint, format and types.

**Tech Stack:** Node 22.5+ (`node:sqlite`, `node:test`), plain `.mjs`, no dependency.

**Spec:** `docs/specs/2027-01-01-monitor-backend-structure/SPEC.md`

## Global Constraints

- **Your task touches ONE app.** Its `App:` line says which. Do not edit another app "while you are in there".
- **Run the tests for the code you change and the type-check, not the app's whole suite** — the verifier runs the rest on every commit, in the background. Run every command in the foreground. **Never kill a process you did not start in this task, and never `pkill`/`killall` by pattern**: other worktrees share this machine and their suites look like yours; wrap a command that may hang in `timeout`.
- The repo is public. Never write the name of any of the owner's other projects or features, a personal name, an email address or a home-folder path into code, tests, docs or commit messages. Examples use the invented names in `monitor/sample.mjs`.
- Never read or write the real monitor database, and never start a monitor without its own `CLAUDE_CONFIG_DIR`: opening a database applies its migrations.
- A dashboard someone made is theirs: never put one in git. Only the starters in `lib/grids.js` ship.
- A view's approval is the owner's alone: never add, remove or infer one.
- No runtime dependency and no build step. Development tools stay under `dev/` and nothing shipped imports them.
- Flat drawing: solids and transparency. No glow, bloom or large pulses. Right of now is a forecast.
- Every change a user would notice has a changeset in the same commit: `node scripts/changeset.mjs add <bump> <kind> <slug>`.
- Commits: **exactly one commit for this task** — code and tests together — `<area>: <what is true now>`, such as `monitor: …`. If review sends you back, each fix round is its own commit. **Never `git commit --amend`.**
- Never create a branch, a worktree or a ticket. Never open a PR. Never push.
- Report: status · commits · one-line test summary · concerns, under 15 lines; the detail goes to your report file.

## Phases

| Phase | App | Tasks | Goal |
|---|---|---|---|
| 1 | builder | 1–4 | The order is held by a test, and two versions can be compared: answers, tables, times |
| 2 | builder | 5–7 | Every file is in its subject's folder, with nothing in it rewritten |
| 3 | builder | 8–13 | Each group of tables has one owner, which keeps its own caches |
| 4 | builder | 14–16 | Each KPI is one definition over rows read once; reports write nothing |
| 5 | builder | 17–18 | Readers, feeds and the socket hub are classes that start and stop |
| 6 | builder | 19–20 | One `Monitor` starts and stops everything; no breach is left |

---

### Task 1: The structure test
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D1, D2, D16, D17, D18

**Files:**
- Create: `monitor/structure.test.mjs`

**Interfaces:**
- Produces, inside the file: `breaches` — `{ path from monitor/: text }` → sorted, distinct strings in the forms of `KNOWN`; `PLACE` — a file not moved yet → its folder; `KNOWN`

**Behaviour:**
- comments are left out first; the files are D16's (D16)
- a file's folder is its first path part, else `PLACE[file]`; `serve`, `cli`, `banner`, `collect/index` are above them all and import any (D2)
- static and dynamic imports count, a type in a comment does not; `scripts/` may be imported by all (D2, D16, D17)
- writes are D16's forms, with `insert or …` and a line break after `put(` allowed for; one outside the table's folder is a breach (D1, D16)
- so is a name put together, `put(` or `del(` of something not in quotes too, but in the store (D16)
- `.meta(key, value)` is a breach in `reports/` only (D18)
- only `web/` imports `node:http` or `node:net`; outside `web/` nothing imports `sample.mjs`, `sample-tests.mjs` or `testing.mjs` (D16)
- mending a breach forces its line out of `KNOWN` (D16)

**Pattern:**
- `dev/rules.mjs:9`, `dev/rules.test.mjs:15`

**Tests:**
- what the names say (D16)

```js
test('each check catches a planted break', () => {
  const broken = {
    'core/a.mjs': "import { x } from '../web/b.mjs'",
    'agents/a.mjs': "db.run('update feature set open = 0')\ndb.put(\n  'project', { id })",
    'agents/b.mjs': 'db.run(`delete from ${t} where id = ?`, id)',
    'reports/a.mjs': "db.meta('first_read', now)",
    'reports/b.mjs': "import { VIEWS } from '../../app/views/index.js'",
    'fleets/a.mjs': "import 'node:http'\nimport { sampleDb } from '../sample.mjs'",
  }
  assert.deepEqual(breaches(broken), [
    'agents/a.mjs writes feature',
    'agents/a.mjs writes project',
    'agents/b.mjs writes a table whose name is put together',
    'core/a.mjs imports web/b.mjs',
    'fleets/a.mjs imports node:http',
    'fleets/a.mjs imports sample.mjs',
    'reports/a.mjs writes meta',
    'reports/b.mjs imports app/views/index.js',
  ])
})
const KNOWN = Object.entries({
  'collect/fleet.mjs': ['writes a table whose name is put together', 'writes agent', 'writes project', 'writes source_pos'],
  'collect/index.mjs': ['writes call', 'writes call_minute', 'writes change'],
  'collect/tally.mjs': ['writes a table whose name is put together'],
  'collect/transcripts.mjs': ['writes source_pos'],
  'feeds/kpis.mjs': ['writes meta'],
  'feeds/pace.mjs': ['writes a table whose name is put together'],
  'serve.mjs': ['imports node:http', 'imports sample.mjs'],
}).flatMap(([f, all]) => all.map((x) => `${f} ${x}`))
test('the monitor keeps to its order, but for what is listed', () => assert.deepEqual(breaches(FILES), KNOWN))
```

- [ ] **Step 1:** Write the tests, and `PLACE` from the spec's table of where files go (`feeds/detail.mjs` is `agents` until Task 6); run `node --test monitor/structure.test.mjs`, see them fail
- [ ] **Step 2:** Write `breaches`, see them pass. A real breach `KNOWN` lacks is listed and reported; a false one is the check's to mend
- [ ] **Step 3:** Run `npm --prefix dev run lint` and `format`; commit `monitor: a test holds which folder writes what, and who imports whom`

### Task 2: The same answers, compared with a later commit
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D8, D12

**Files:**
- Modify in `dev/parity/`: `trees.mjs:9-36,62,95` `preload.mjs:46-63` `serve.mjs:43,96` `seed.mjs` `ids.mjs:19-26` `answers.mjs`
- Create: `dev/parity/hold.mjs` `heard.mjs`
- Test: `dev/parity/later.test.mjs`

**Interfaces:**
- Produces: `against` (trees) — an argv list → the commit after `--against`, or null; `AGAINST` — this process's; `held` (hold) — a module's address and text → the text that sets `globalThis.parityDb`; `heardAlike` (heard) — two lists of socket messages → the topics they differ in

**Behaviour:**
- without `--against` all works as now; a commit without `monitor/migrations/012-view-ids.sql` is refused: "is from before the restructure: leave --against out" (D12)
- with it: neither side's files are edited (`pinned`, `unlisted`, `unapproved`), each commit has its own room under `.builder/parity/`, `address` and `sent` are applied to what either side is asked, `kept` changes nothing (D12)
- `seed.mjs` uses `monitor/repo/dashboards.mjs` and `app/lib/grids.js` where the base has those, its cells named by the ids in the base's own migration 012 (D12)
- `held` knows the store at `monitor/store.mjs` and `monitor/core/store.mjs`, as `open` or as `export class Store`; of a class it exports a `Store` that extends it and keeps itself when its `path` is not `:memory:`. Neither → today's error (D12, F12)
- with it, every answer is equal to the byte, `/api/vizzes` and the sample's too; asked besides: `/api/kpis/hours`, `/api/view/measure`, `/api/view/days` (each `of`; `days` 1, 7, 30, 90, wrong), `/api/datasets`, `/api/tests`, and these under `/sample/api` (D8, D12)
- with it, a socket to each side subscribes to each topic, `kpis` first, then `work`; then `tick(6000)` and `put` of a feature, a run and a stop; then `tick(61000)`; each time until neither speaks for a second. Each topic is compared, in order (D8, D12)

**Tests:**
- what the names say (D12); beside these, `heardAlike` finds the topic whose messages are missing or in another order

```js
test('a commit to compare with is read from the command line, and one from before the restructure is refused', () => {
  assert.equal(against(['--show']), null)
  assert.equal(against(['--against', '1122618']), '1122618')
  assert.throws(() => against(['--against', '185c05c']), /before the restructure/)
})
test('the store is kept hold of, as a function and as a class, at either place', async () => {
  const made = held('file:///x/monitor/core/store.mjs', 'export class Store { constructor(path) { this.path = path } }\n')
  const { Store } = await import(`data:text/javascript,${encodeURIComponent(made)}`)
  new Store(':memory:')
  assert.equal(globalThis.parityDb, undefined)
  assert.equal(new Store('/a.db'), globalThis.parityDb)
  assert.throws(() => held('file:///x/monitor/store.mjs', 'export const nothing = 1'), /no record can be added/)
})
```

- [ ] **Step 1:** Write `dev/parity/later.test.mjs`; run `node --test dev/parity/later.test.mjs`, see it fail
- [ ] **Step 2:** Write it all; it and `npm --prefix dev test` pass
- [ ] **Step 3:** Run `answers.mjs --against 1122618`: no difference. Change a word of one answer in a working file, see it named, undo it. Run `npm --prefix dev run mounts`
- [ ] **Step 4:** Lint, format; commit `dev: answers and the socket can be compared with any later commit`

### Task 3: The same tables, from the same records
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D8, D10, D20

**Files:**
- Create: `dev/parity/reading.mjs`; `dev/parity/machine.mjs` — the invented records, with their times
- Modify: `dev/parity/serve.mjs:96` — `start` takes `fill` and `names`
- Modify: `dev/package.json` — scripts `reading`; `same`: `answers` then `reading`, both `--against 1122618`; `check`: `lint`, `format`, `types`
- Test: `dev/parity/reading.test.mjs`

**Interfaces:**
- Produces: `machine` — a folder and how many sessions (default 6) → `{ names, grow() }`; `tablesOf` — a database file → `{ table: rows }`; `unlike` — two of those → `[table, first row that differs]` pairs. `start`'s `fill(folder)` is called in place of copying the seed; `names` are the projects to wait for

**Behaviour:**
- `serve.mjs` of each side is run, one after the other, under one `own` folder, each file's time set from `T0` (D8)
- the records: a person's sessions, one with agents; headless runs with and without a recorded cost; two models, a failed call, a title, a question, an open session; a fleet worktree's transcripts; `fleet.json`, `archive.jsonl`, `fleet.out` with a feature landed, one going, one parked. Names are `monitor/sample.mjs`'s (D8)
- `grow()` adds to a person's and a fleet's transcript, adds a new one, lands a feature; `tick(15000)` follows at once, so the pass reads it and not the watcher (D20)
- three readings are compared: from nothing, after it grew, and after `tick(3600000)`, when the tidying runs (D8)
- rows are compared in the order the table gives them, all but `first_read`; a difference is named and ends 1 (D8, D10)

**Pattern:**
- `monitor/collect/collect.test.mjs:46`

**Tests:**
- what the names say (D8, D10)

```js
test('two readings are compared row by row, all but when the first was', () => {
  const a = { meta: [{ key: 'first_read', value: '1' }, { key: 'schema', value: '12' }], call: [{ at: 1 }, { at: 2 }] }
  assert.deepEqual(unlike(a, { meta: [{ key: 'schema', value: '12' }], call: a.call }), [])
  assert.deepEqual(unlike(a, { ...a, call: [{ at: 2 }, { at: 1 }] }).map(([t]) => t), ['call'])
})
```

- [ ] **Step 1:** Write `dev/parity/reading.test.mjs`; run `node --test dev/parity/reading.test.mjs`, see it fail
- [ ] **Step 2:** Write `machine`, `tablesOf`, `unlike`, the tool and the scripts; see it pass
- [ ] **Step 3:** Run `npm --prefix dev run same`: no difference, and every table the readers write has rows
- [ ] **Step 4:** Run `check`; commit `dev: two versions read the same records, and their tables are compared`

### Task 4: Times to hold it to
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D7

**Files:**
- Create: `dev/parity/times.mjs` — the two versions timed in turn
- Modify: `dev/package.json` — the script `times`, `--against 1122618`; `app/README.md:77` — the three tools, `same` and `check`, in two sentences
- Test: `dev/parity/times.test.mjs`

**Interfaces:**
- Produces: `verdict` — two lists of ms, old and new → `{ was, is, ratio, slower }`, by medians

**Behaviour:**
- measured: a first reading and a pass with nothing new, as `cli.mjs scan` on a machine of 300 sessions less what `cli.mjs status` takes; each feed by its path, 10 asks a round, `tick(60000)` before each so it is worked out anew (D7)
- five rounds, who goes first changing each time; medians of `performance.now()` (D7)
- over 1.1 is slower; only what is slower twice ends 1 (spec, Testing)
- a line for each, old, new and ratio, with a feed over 50 ms marked (D7)

**Tests:**
- what the names say (D7)

```js
test('the median decides, and a tenth is allowed', () => {
  assert.deepEqual(verdict([10, 10, 10, 90, 10], [11, 11, 11, 1, 11]), { was: 10, is: 11, ratio: 1.1, slower: false })
  assert.equal(verdict([10], [12]).slower, true)
})
```

- [ ] **Step 1:** Write `dev/parity/times.test.mjs`; run `node --test dev/parity/times.test.mjs`, see it fail
- [ ] **Step 2:** Write `verdict` and the tool; see it pass
- [ ] **Step 3:** Run `npm --prefix dev run times` with nothing heavy beside it; its output goes in the report
- [ ] **Step 4:** Phase's check: all tests, `check`; commit `dev: how long the monitor's readings and feeds take, old against new`

### Task 5: The folders of what is kept
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D2, D8, D16

**Files:**
- Move, by `git mv`, each with its tests: the rows of SPEC §Where today's files go for `core/` `projects/` `agents/` `fleets/` `testruns/` `dashboards/`. Not yet: the reading half of `feeds/detail`; `waits` goes whole
- Move: `collect/index` → `monitor/monitor.mjs`, whole; `collect/collect.test` → `monitor/monitor.test.mjs`
- Modify: what imports them
- Test: `monitor/structure.test.mjs`

**Interfaces:**
- Produces: the same names, at the new paths

**Behaviour:**
- nothing is rewritten, renamed or reordered; tests change only what they import (D8)
- `MIGRATIONS` finds `monitor/migrations` one folder up; `approval.mjs` finds `app/views` two up; `installed` in `waits.mjs` still ends at the repo (D8)
- `KNOWN` keeps its 13 entries, paths changed (D16)

**Tests:**
- Task 1's tests by the new paths; `store.test`, `approval.test` and `waits.test`, moved, prove what is found by a file's own place (D8, D16)

- [ ] **Step 1:** Change `PLACE` and `KNOWN`; run `node --test monitor/structure.test.mjs`, see it fail
- [ ] **Step 2:** Move the files, set imports right; run `node --test 'monitor/**/*.test.mjs' 'app/**/*.test.mjs'`: they pass, no fewer than before
- [ ] **Step 3:** `same`, `check`; commit `monitor: what it keeps is in folders by subject`

### Task 6: `reports/` and `web/`
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D2, D8, D13, D16

**Files:**
- Move, by `git mv`, each with its tests: the rows of SPEC §Where today's files go for `reports/` and `web/`, `boards.test` to `web/`; files and reload stay in `serve.mjs` until Task 19
- Split: `feeds/detail.mjs` → `monitor/agents/detail.mjs` (from the top to `writeSteps`) and `monitor/reports/detail.mjs` (`steps` to `detailView`); `detail.test.mjs` the same way
- Create: `monitor/web/asks.mjs` — `ownPage`; `monitor/web/terminal.mjs` — `openTerminal`
- Modify: `monitor/fleets/waits.mjs` — less those two; `quoted` is exported and `terminal.mjs` imports it
- Modify: what imports them
- Test: `monitor/structure.test.mjs`

**Interfaces:**
- Produces: `ownPage`, `openTerminal`, `quoted`, and the same names at the new paths

**Behaviour:**
- what is moved is not rewritten; `fleets/` opens no window and judges no request (D8, D13)
- `PLACE` is gone: the test goes by folders alone. `KNOWN` still has 13 (D16)

**Tests:**
- what the names say (D2)

```js
test('every file is in a folder of its subject, or above them all', () => {
  const above = Object.keys(FILES).filter((f) => !FOLDERS.includes(f.split('/')[0]))
  assert.deepEqual(above.sort(), ['banner.mjs', 'cli.mjs', 'monitor.mjs', 'serve.mjs'])
})
```

- [ ] **Step 1:** Write the test, take `PLACE` out; run it, see it fail
- [ ] **Step 2:** Move, split, set imports right; run the monitor's and pages' tests, see them pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: what is worked out and what is served have their folders`

### Task 7: No old path is left
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D12, D24

**Files:**
- Modify, comments alone: the files of `app/`, `dev/` and `monitor/` the test lists, and `app/README.md`
- Test: `monitor/structure.test.mjs`

**Interfaces:**
- nothing new

**Behaviour:**
- every path named in `app/`, `dev/`, `monitor/`, `README.md`, `CONTRIBUTING.md`, `package.json` is one that is there; `dev/parity/` may name the old store and base, which it opens (D12, D24)
- `app/views/approved.js` is changed in its comment alone; its list is the owner's (D24)

**Tests:**
- what the names say (D24)

```js
test('nothing names a file where it was', () => {
  const was = '(collect|feeds|repo)/[a-z]+\\.mjs|monitor/(store|api|live|routes|misfits|approval)\\.mjs'
  const r = spawnSync('git', ['-C', ROOT, 'grep', '-nE', was, '--', ':!docs', ':!CHANGELOG.md', ':!dev/parity', ':!monitor/structure.test.mjs'])
  assert.equal(String(r.stdout), '')
})
```

- [ ] **Step 1:** Write the test, run it, watch it list them
- [ ] **Step 2:** Set each right, and bare file names in comments that now mislead; see it pass
- [ ] **Step 3:** Phase's check: all tests, `check`, `same`, and `mounts`, `together`, `bars` (F12); commit `monitor: every path named is where the file is`

### Task 8: `Store`
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D4, D8, D9, D10, D18, D22

**Files:**
- Modify: `monitor/core/store.mjs` — `open` becomes the class `Store`
- Modify: who reads or writes `source_pos` and `change`, and who calls `open`, tests too
- Test: `monitor/core/store.test.mjs`

**Interfaces:**
- Produces: `Store` — made with a path (default `dbPath()`) and `{ migrations, tests, commits }`, with every field and method `open` gave, and: `seen` — a path → its sig or null; `saw` — path, sig; `forget` — path; `pathOf` — a session's id → its transcript's path or null; `trimLog` — a time; `signal` — an `AbortSignal`; `tests` — as given; `commits` — what the function given makes of the store, worked out when first asked and kept. The last two are undefined when not given

**Behaviour:**
- `open` is gone; `configDir` `dbPath` `MIGRATIONS` `wants` stay exported (spec, The classes)
- SQL keeps its words: `pathOf` has the escaped `like` there is now, `trimLog` the delete in `tidy` (D8, D18)
- a `tx` in another joins it; listeners are told once, after the outermost (F8)
- `readTranscripts`' delete by `like` becomes: forget `pathOf(id)` until there is none (D18)
- `close` is safe twice, and aborts `signal` before the database is closed (D22)
- `tidy` still writes `first_read` when nothing has; no migration is added (D9, D10)
- out of `KNOWN`: `agents/transcripts.mjs` and `fleets/fleet.mjs writes source_pos`, `monitor.mjs writes change` (D18)

**Tests:**
- what the names say (D18, D22, F8); the tests there are of `put`, of a failed transaction and of `tidy` hold the rest

```js
test('what has been read so far is kept by path, and found by session', () => {
  const s = new Store(':memory:')
  assert.equal(s.seen('/c/projects/-a/s_1.jsonl'), null)
  s.saw('/c/projects/-a/sx1.jsonl', '6:1')
  s.saw('/c/projects/-a/s_1.jsonl', '7:2')
  assert.equal(s.seen('/c/projects/-a/s_1.jsonl'), '7:2')
  assert.equal(s.pathOf('s_1'), '/c/projects/-a/s_1.jsonl')
  s.forget('/c/projects/-a/s_1.jsonl')
  assert.deepEqual([s.pathOf('s_1'), s.pathOf('sx1')], [null, '/c/projects/-a/sx1.jsonl'])
})
test('closing says so to what is under way, and is safe twice', () => {
  const s = new Store(':memory:')
  let open = null
  s.signal.addEventListener('abort', () => (open = s.get('select 1 x').x))
  s.close()
  s.close()
  assert.deepEqual([s.signal.aborted, open], [true, 1])
})
```

- [ ] **Step 1:** Write the tests, shorten `KNOWN`; run `node --test monitor/core/store.test.mjs monitor/structure.test.mjs`, see them fail
- [ ] **Step 2:** Write `Store`, change its callers; run the monitor's and pages' tests, see them pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: the database is a Store, and keeps what has been read so far`

### Task 9: `Dashboards` and `Presets`
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D1, D5, D8

**Files:**
- Modify: `monitor/dashboards/dashboards.mjs`, `monitor/dashboards/presets.mjs` — a class each
- Create: `monitor/web/owners.mjs` — the owners of one store
- Modify: `web/api.mjs:56` `web/routes.mjs:83-194` `serve` `testing`
- Test: `monitor/dashboards/dashboards.test.mjs` (new); `api` `boards` `approval` tests change what they call

**Interfaces:**
- Produces: `Dashboards` — made with a store: `list` `get` `create` `patch` `order` `remove` `panel` `patchPanel` `ensureFirst`, each today's function less its first argument; `Presets` — the same: `list` `get` `create` `patch` `remove`; `ownersOf` — takes a store, returns `{ store, dashboards, presets }`, and grows in Tasks 10 to 12; `api` — takes the owners in place of the database; a route's `ask` has each owner by name, and `db`, the store

**Behaviour:**
- answers, refusals (`'stale'`, `'last'`, `'bad'`, `{ why }`, null) and the order of writes are as now (D8)
- `PANEL`, `fields`, `parse` stay functions; `using` in `approval.mjs` only reads, and stays (D1, D5)

**Tests:**
- what the name says (D1); `api.test` and `boards.test` hold the rest, presets too, over the owners (D8)

```js
test('a dashboard is made and removed through its owner, over a store of its own', () => {
  const d = new Dashboards(new Store(':memory:')), one = d.ensureFirst({ start: { m: 'empty' } })
  assert.deepEqual([d.ensureFirst({ start: { m: 'empty' } }), d.remove(one.id)], [null, 'last'])
  assert.deepEqual([d.create({ from: one.id }).title, d.remove(one.id)], ['Fleet watch copy', true])
})
```

- [ ] **Step 1:** Write the test; run `node --test monitor/dashboards/dashboards.test.mjs`, see it fail
- [ ] **Step 2:** Write the classes and `ownersOf`, change their callers; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: dashboards and presets have their owners`

### Task 10: `Projects`
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D1, D4, D8

**Files:**
- Create: `monitor/projects/index.mjs` — the class; `monitor/projects/projects.mjs` keeps `normalRemote` and `identityOf`
- Modify: `web/owners.mjs`; `monitor.mjs`; `agents/transcripts.mjs` and `fleets/fleet.mjs`, given `projects` beside the store
- Modify: `reports/work.mjs:33` `reports/views.mjs:360` `web/routes.mjs` `serve` `cli` `testing`
- Test: `monitor/projects/projects.test.mjs` (new, with the two of `monitor.test` that are about projects)

**Interfaces:**
- Produces: `Projects` — made with a store: `idOf` — a folder or null, a name, the time → the project's id, made if new (was `projectFor`); `machine` — this machine's id, made when first asked for; `known` — the same once this object was asked for it, else null; `untimed` — a project's id and a number. `pass(owners, opts)`, `watch(owners, opts, timing)`. `projects` (reports/work) and `fleetView` take the machine as a last argument, null by default; routes give `projects.known`

**Behaviour:**
- `db.machine` and `db.roots` are gone; `cli.mjs status` writes nothing; `pass` reads `known` before the transcripts, so `scan` looks at every machine's folders as now (D8)
- `serve.mjs` asks for `machine` before it makes a dashboard: ids are made in the same order (D8)
- a folder once found is remembered in the owner, also when its transcript then fails: a bug from before (F9), left as it is and named in the report
- `untimed` goes through `put`: logged only when it differs (D1, F7)
- out of `KNOWN`: `fleets/fleet.mjs writes project` (D1)

**Tests:**
- what the names say (D4, D8); the pass that writes nothing twice holds `untimed`

```js
test('this machine is named when it is first needed, and known only from then', () => {
  const s = new Store(':memory:'), p = new Projects(s), named = () => s.get("select count(*) n from meta where key like 'machine:%'").n
  assert.deepEqual([p.known, named()], [null, 0])
  const id = p.machine
  assert.deepEqual([p.known, named(), new Projects(s).known, new Projects(s).machine], [id, 1, null, id])
})
```

- [ ] **Step 1:** Write the test, shorten `KNOWN`; run `node --test monitor/projects/projects.test.mjs`, see it fail
- [ ] **Step 2:** Write `Projects`, change its callers; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: projects have their owner`

### Task 11: `Fleets`
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D1, D8, D16

**Files:**
- Create: `monitor/fleets/index.mjs` — what `readFleet`, `derive`, `link`, `ignore`, `unseen` do
- Create: `monitor/agents/index.mjs` — `Agents`, with `ranIn` alone for now
- Modify: `fleets/fleet.mjs` `fleets/waits.mjs` keep what reads; `monitor.mjs` `web/owners.mjs` `web/routes.mjs` `sample` `testing`
- Test: `monitor/fleets/index.test.mjs` (new); `waits` `monitor` `api` tests change what they call

**Interfaces:**
- Produces: `Agents` — made with a store and `projects`; `ranIn` — a transcript's agent id, and a run's id or null. `Fleets` — made with a store, `projects`, `agents`: `read` — a folder, `{ now, alive }` → false where no records are kept; `derive` — a project's id, the time, since when; `link` — a project's id, the time; `ignore` — a feature's id, on, the time → false where there is none; `missing` — the folders found, `{ now, temp }`. `waitsView`, `stretches`, `commandOf` stay functions of the store

**Behaviour:**
- `read` is one transaction, `derive` and `saw` in it, in today's order of writes; it throws with nothing changed when `fleet.json` is not whole (D8, F8)
- `ranIn` first gives the run to the agents that one sent out, where theirs differs; then, only if its own differs, to it, with `conf: 'inferred'`. Where its own is the same nothing is put: its `conf` may say `recorded` again, and stays (D8)
- the delete of a dropped feature's rows names its tables: `progress`, then `dispatch` (by its runs), then `run`, then the feature (D16)
- out of `KNOWN`: `fleets/fleet.mjs writes agent`, and its name put together (D1, D16)

**Tests:**
- what the names say (D8, F7); `waits.test` and `monitor.test` hold the rest, through the owner

```js
test('a run is given to a transcript and to those it sent out; one that has it is left as it is', () => {
  const { store: s, agents } = ownersOf(seeded()), run = 'p1/cart#build#1'
  const rows = () => s.all("select run_id r, conf c from agent where id like 'ffff%' order by id")
  s.run("update agent set run_id = null, conf = 'recorded'")
  agents.ranIn('ffff0000-1', run)
  assert.deepEqual(rows(), [{ r: run, c: 'inferred' }, { r: run, c: 'recorded' }])
  s.run("update agent set conf = 'recorded'")
  agents.ranIn('ffff0000-1', run)
  assert.equal(rows()[0].c, 'recorded')
})
```

- [ ] **Step 1:** Write the test, shorten `KNOWN`; run `node --test monitor/fleets/index.test.mjs`, see it fail
- [ ] **Step 2:** Write `Fleets` and `ranIn`, bodies as they are; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: fleet records have their owner`

### Task 12: `Agents`
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D1, D3, D8, D16, D19

**Files:**
- Modify: `monitor/agents/index.mjs` — the class; past 400 lines its live records go to `monitor/agents/live.mjs` (F5)
- Modify: `monitor/agents/transcripts.mjs` — reads, and asks the owner to write; takes `keep` from `tally.mjs`, so they no longer import each other
- Modify: `tally` `tokens` `detail` `pace` — their `write…` are called by `Agents` alone; `monitor.mjs` `cli` `routes`
- Test: `monitor/agents/index.test.mjs` (new); `tally` `tokens` `pace` `detail` and `monitor` tests change what they call

**Interfaces:**
- Produces, on `Agents`: `save` — an id, its row, what was read of it (was `store`); `spent` — a session's id and a function giving `{ cells: [[step, role, model, usd]], priced }`; `live` — an id, the pace reader, a function usd(row), the time; `title` — an id, a title; `again` — an id whose steps are to be read again; `lost` — a session's id; `counted` — an id, a token reader or null, the time; `open` — what `openSessions` gives; `trimLive` `fold` — the time; `rollup` — days (as now), the time → how many went

**Behaviour:**
- a session and all kept of it is one transaction; nothing deletes an agent (D3, F8)
- `spent` deletes the old rows **before** it calls its function: the rates it works out read `spend`, and must not find this session's own (D8)
- writes keep today's order: a session's rows, its live records, each agent's the same way, its spend (D8)
- `open` keeps what it was last told, in place of `db.toldSessions`, and writes only what moved (D1)
- `tidy` stays in `monitor.mjs` and only asks: the log of the store, then `agents.rollup`, then `agents.fold` (D1)
- `detailOf` still writes on a GET, through the owner; over the sample nothing is read (D19, F4)
- out of `KNOWN`: `monitor.mjs writes call` and `call_minute`; the names put together in `tally` and `pace`, now written in full (D1, D16)

**Tests:**
- what the names say (D3, D8); `pace`, `tally` and `tokens` tests hold the rest, through the owner

```js
test('a session that cannot be saved whole is not saved at all', () => {
  const { store: s, agents } = ownersOf(seeded()), count = () => ['agent', 'stretch', 'change'].map((t) => s.get(`select count(*) n from ${t}`).n)
  const was = count(), read = { w: { stretches: [{ a: 1, b: 2, n: 1, bins: [0, 1] }] }, a: 1, b: 2, calls: 1 }
  assert.throws(() => s.tx(() => (agents.save('s1', { project_id: 'p1', kind: 'session' }, read), agents.spent('s1', () => { throw new Error('no') }))), /no/)
  assert.deepEqual(count(), was)
})
test('what a session cost is worked out with its old rows gone', () => {
  const { store: s, agents } = ownersOf(seeded()), id = 'ffff0000-1', rows = () => s.all('select step, usd from spend where agent_id = ?', id)
  let left = null
  agents.spent(id, () => ((left = rows()), { cells: [[1, 'walk', 'opus-5-6', 2]], priced: 2 }))
  assert.deepEqual([left, rows(), s.get('select priced from agent where id = ?', id).priced], [[], [{ step: 1, usd: 2 }], 2])
})
```

- [ ] **Step 1:** Write the tests, shorten `KNOWN`; run `node --test monitor/agents/index.test.mjs`, see them fail
- [ ] **Step 2:** Write the class, SQL as it is; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: an agent and all that is kept of it have one owner`

### Task 13: The tool calls' times, kept by who writes them
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D4, D8

**Files:**
- Modify: `monitor/agents/index.mjs` — holds the cache; `monitor/agents/calls.mjs` — works it out, and keeps nothing
- Modify: `reports/kpis.mjs:476` `web/states.mjs` `web/api.mjs`, tests that call `focusOf`
- Test: `monitor/agents/index.test.mjs`, `monitor/monitor.test.mjs` (the test of what is kept)

**Interfaces:**
- Produces: `callTimes` on `Agents` — a list of times → a map of agent → for each time, ms after it in the order of `ACTS`; `focusOf` — the store and `{ agents, now, commits }`, `agents` required; `statesOf` — the store and `{ agents, sessions }`

**Behaviour:**
- `callsMoved` is deleted: `save` and `rollup` mark what moved as they write (D4)
- `data_version` is read before what is kept is trusted; over 300 moved agents, or other times, read all again (D4)

**Tests:**
- the test there is, `what the calls of each agent came to is kept…`, ported to owners; and (D4)

```js
test('the times of the calls are kept while nothing moved, and another program’s writing is noticed', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'monitor-a-')), 'm.db'), s = seeded(path), other = new Store(path)
  const a = new Agents(s, new Projects(s)), first = a.callTimes([0]), ms = (m) => m.get('ffff0000-1')[0].reduce((x, y) => x + y, 0)
  const had = ms(first)
  assert.equal(a.callTimes([0]), first)
  other.run("insert into call (agent_id, at, band, ms) values ('ffff0000-1', ?, 'shell', 7)", T0 + 999)
  assert.equal(ms(a.callTimes([0])), had + 7)
  a.rollup(0, T0 + 864e5)
  assert.equal(a.callTimes([0]).size, 0)
  other.close()
})
```

- [ ] **Step 1:** Write and port the tests; run `node --test monitor/agents/index.test.mjs monitor/monitor.test.mjs`, see them fail
- [ ] **Step 2:** Move the cache, delete `callsMoved`, give `focusOf` its `agents`; the monitor's tests pass
- [ ] **Step 3:** Phase's check: all tests, `check`, `same`, and `mounts`, `together`, `bars` (F12); commit `monitor: who writes the tool calls keeps what they came to`

### Task 14: Rows read once in a build
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D6, D8, D10, D11

**Files:**
- Create in `monitor/reports/kpis/`: `rows.mjs`; `math.mjs` — `counted` `hours` `ratio` `median` `most` `middle` `daysOf` `midnight` `figureOf`, moved out of `kpis.mjs`
- Modify: `monitor/reports/kpis.mjs:218-430`, `monitor/reports/counts.mjs:64`
- Test: `monitor/reports/kpis/rows.test.mjs`

**Interfaces:**
- Consumes: `stretches` (fleets/waits)
- Produces: `rowsOf` — the store and `{ now, commits, lasting }` → a function: a name → its rows, read when first asked, kept for that build; `ROWS` — name → function, for `stretches` `spend` `landed` `spare` `tasks` `fixes` `started` `fleetRuns` `calls` `paid` `made` `waits` `forecasts` `tally` `files` `switches` `commits` `lasting`; `taskKey` — a row → its plan's task; `doneTasks` — rows `{ id, p, f, parent, task, role, b }` and the time → a map of `taskKey` → `{ id, at }`; `beganAt` — the store and the time → when the monitor began

**Behaviour:**
- a task is done when an `implement` agent was last heard from over 120000 ms ago; given twice it is the later agent's, of two at one moment the later row's (D11)
- the KPIs leave throwaway projects out before; `counts.mjs` leaves none out; each keeps its own query, words and `order by` included (D11, F13)
- `beganAt` is `first_read`, else the oldest change, else now; it writes nothing. The KPIs and `focusOf` both use it (D10)
- build-time risk, F13: without an `order by`, rows' order can change with a query's text. Moved queries keep theirs; one that has to change is named in the report and held by `same`
- out of `KNOWN`: `reports/kpis.mjs writes meta` (D10)

**Tests:**
- with the store's `all` counted, asking every name of `ROWS` twice sends no query twice (D6); and what the names say (D10, D11)

```js
test('a task is done once, by who was last at it, and not while it may still be going', () => {
  const r = (id, b, more) => ({ id, b, p: 'p', f: 'cart', parent: null, task: 'T1', role: 'implement', ...more })
  const done = doneTasks([r('a', 10), r('b', 30), r('c', 30), r('d', 20), r('e', 40, { role: 'fix' }),
    r('f', 999999, { task: 'T2' }), r('g', 5, { f: null, parent: 's1' })], 1000000)
  assert.deepEqual([...done], [['p|cart|T1', { id: 'c', at: 30 }], ['p|s1|T1', { id: 'g', at: 5 }]])
})
test('when the monitor began is worked out, and never written here', () => {
  const s = new Store(':memory:')
  assert.equal(beganAt(s, 77), 77)
  s.put('project', { id: 'p', identity: 'p', name: 'p' })
  s.run('update change set at = 50')
  kpisView(s, { now: 77 })
  assert.deepEqual([beganAt(s, 77), s.meta('first_read')], [50, null])
  s.meta('first_read', 40)
  assert.equal(beganAt(s, 77), 40)
})
```

- [ ] **Step 1:** Write the tests, shorten `KNOWN`; run `node --test monitor/reports/kpis/rows.test.mjs`, see them fail
- [ ] **Step 2:** Write `rows.mjs`; have `kpis`, `more`, `forecasts`, `focusOf` and `countsOf` use it; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: what the KPIs are made of is read once`

### Task 15: Each KPI a definition
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D6, D8, D23

**Files:**
- Create in `monitor/reports/kpis/`: `time.mjs` `cost.mjs` `tasks.mjs` `features.mjs` `code.mjs` (the definitions), `index.mjs` (`ORDER`, `kpisView`)
- Create: `monitor/reports/focus.mjs` (`focusOf`), `monitor/reports/commits.mjs` (`commitsOf` `commitsBy`)
- Delete: `monitor/reports/kpis.mjs`; what its comment says of a KPI goes beside its definition
- Move: `monitor/reports/kpis.test.mjs` → `monitor/reports/kpis/kpis.test.mjs`
- Modify: who imports or names them, `app/README.md` (Adding a KPI) too
- Test: `monitor/reports/kpis/kpis.test.mjs`

**Interfaces:**
- Produces: `DEFINITIONS` (index) — each `{ id, reads, make }`, `make` given only the rows it names, and giving what `figureOf` takes or null; `ORDER` — the ids in the answer's order; `kpisView`, `focusOf`, `commitsBy`, `commitsOf` with today's arguments and Task 13's

**Behaviour:**
- `time`: active-time leverage sessions agent-runs fleet-runs tool-calls active-days consistency peak-agents parallelism focus-share projects switches · `cost`: spend cost-per-feature cost-per-task · `tasks`: tasks-done first-pass fix-rounds tasks-per-hour autonomy · `features`: features-landed lead-time waiting response forecast · `code`: commits lasting-code files-changed lines-added test-runs failed-steps (D6)
- `ORDER` is the order `kpisView` gives before this task with `commits: []` and `lasting: []`: print it first, then write it down; it is not that of the files (D23)
- `make` gives null where there is nothing to say, and the KPI is left out (D23)
- while `untallied` is over 0 the five made from steps are `reading`, and the steps are not read (D8)
- build-time risk, F13: queries keep their text; one that has to change is named in the report and held by `same`

**Tests:**
- what the names say (D6); `same` and the figures in `kpis.test` hold the order and what is left out (D8, D23)

```js
test('one KPI can be worked out by itself', () => {
  const k = DEFINITIONS.find((d) => d.id === 'first-pass'), made = k.make({ tasks: { all: () => 4, clean: () => 3, since: 9 } })
  assert.deepEqual([k.reads, made.at(0, 1), made.since], [['tasks'], 75, 9])
})
test('the definitions are the KPIs there are, both ways, and read rows there are', () => {
  const ids = DEFINITIONS.map((d) => d.id).sort()
  assert.deepEqual(ids, KPIS.filter((k) => k.source === 'kpis').map((k) => k.id).sort())
  assert.deepEqual([...ORDER].sort(), ids)
  for (const d of DEFINITIONS) for (const name of d.reads) assert.equal(typeof ROWS[name], 'function', `${d.id}: ${name}`)
})
```

- [ ] **Step 1:** Write the tests; run `node --test monitor/reports/kpis/kpis.test.mjs`, see them fail
- [ ] **Step 2:** Split the file, write the definitions; the monitor's and pages' tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: each KPI is one definition, in a file of its group`

### Task 16: Git ends with the store, and the times again
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D7, D22

**Files:**
- Modify: `monitor/reports/lasting.mjs:46,139,182,226`, `monitor/reports/commits.mjs`
- Test: `monitor/reports/lasting.test.mjs`

**Interfaces:**
- Produces: `lastingOf` and `commitsBy`, their arguments as now; null once the store is closed

**Behaviour:**
- every `execFile` and `spawn` here is started with the store's `signal`; `lasting`'s own 60 s timer ends with its process (D22)
- after the store closed nothing is thrown, rejected, logged or asked of it (D22)
- what takes over 50 ms is written in the ledger and the report with its time; nothing is moved or kept longer (D7)

**Tests:**
- what the names say (D22)

```js
test('git ends with the store, without a word', async () => {
  const s = await one() // a store whose one project is a repository, made as `repo` does
  const all = [lastingOf(s), commitsBy(s)]
  s.close()
  assert.deepEqual(await Promise.all(all), [null, null])
  assert.deepEqual(await Promise.all([lastingOf(s), commitsBy(s)]), [null, null])
})
```

- [ ] **Step 1:** Write the test; run `node --test monitor/reports/lasting.test.mjs`, see it fail
- [ ] **Step 2:** Pass the signal, drop what comes after; the monitor's tests pass
- [ ] **Step 3:** Run `npm --prefix dev run times`: nothing over a tenth slower
- [ ] **Step 4:** Phase's check: all tests, `check`, `same`; commit `monitor: what is asked of git ends when the database closes`

### Task 17: The three readers
App: builder
Phase: 5
Recipe: test-driven-development
Decisions: D5, D8, D19, D20

**Files:**
- Modify: `monitor/agents/transcripts.mjs` — `Transcripts`; `monitor/agents/sessions.mjs` — `OpenSessions`
- Create: `monitor/fleets/records.mjs` — `FleetRecords`
- Modify: `monitor.mjs` `web/routes.mjs:70` `web/api.mjs` `serve` `cli`
- Test: `monitor/agents/transcripts.test.mjs` (new); `monitor` `tally` `tokens` `pace` `sessions` tests change what they call

**Interfaces:**
- Produces: `Transcripts` — made with the owners and `{ configDir }`: `read` — the time, since → `{ read, roots }`; `rest` — the time: titles, those not read in full, tokens; `look` — a transcript's path; `detail` — a session's id → false where its transcript is gone; `start` — told a project's id when its fleet's transcript grew; `stop`. `FleetRecords` — made with the owners and `{ temp, alive }`: `read` — the time, the folders just met → how many projects keep records; `start` — a function called when a fleet folder changes; `folders` — watches those met since; `stop`. `OpenSessions` — made with the owners and `{ configDir, isAlive }`: `read`; `now` — as `openSessions` gives it; `start`; `stop`. `readersOf` — owners and options → `{ transcripts, records, sessions }`; `pass(owners, readers, opts)`

**Behaviour:**
- the pass is in D20's order, then old live records, open sessions, tidying, `last_pass` (D20)
- a grown transcript is read 500 ms after the first word of it, its fleet linked by who was told; a fleet folder's change makes a pass within a second; every second those not read in full and the tokens go on, 200 ms each (D8, D20)
- the pass's 15 s timer is set **before** the readers start, as now: when both are due the pass goes first (D20)
- what is followed, tried and priced is the object's, not the module's (D5)
- `stop` ends every timer and watcher, is safe twice and before a start, and nothing is read after it (F10)
- the route asks `transcripts.detail`; the sample has none, and nothing is read (D19, F4)

**Tests:**
- `monitor.test`, over the readers, holds the order and, with `start` and a line added to the fleet's transcript, that its project's id is told (D20); and (F10)

```js
test('a reader that is stopped reads no more, and stopping is safe at any time', async () => {
  const m = machine(), o = ownersOf(new Store(':memory:')), t = new Transcripts(o, { configDir: m.config })
  t.stop()
  t.read(NOW)
  t.start(() => {})
  appendFileSync(join(m.sess, 'aaaa0000-1.jsonl'), line(50, m.proj))
  t.stop()
  const seq = o.store.lastSeq()
  await new Promise((r) => setTimeout(r, 900))
  assert.equal(o.store.lastSeq(), seq)
})
```

- [ ] **Step 1:** Write the tests (`machine` and `line` move from `monitor.test.mjs` to `testing.mjs`); run `node --test monitor/agents/transcripts.test.mjs`, see them fail
- [ ] **Step 2:** Write the three classes, bodies moved as they are, then `pass` and `watch` over them; the monitor's tests pass
- [ ] **Step 3:** `same`, `check`; commit `monitor: what reads the records starts and stops`

### Task 18: `Feed` and `SocketHub`
App: builder
Phase: 5
Recipe: test-driven-development
Decisions: D5, D8

**Files:**
- Modify: `web/states.mjs` `web/live.mjs` `web/api.mjs` `web/routes.mjs` `serve` `testing`
- Test: `monitor/web/live.test.mjs`, `monitor/web/states.test.mjs` (new); `reports/feeds.test.mjs` changes what it calls

**Interfaces:**
- Produces: `Feed` — made with one entry of `STATES` and what it is made from; `make` → a promise of the state; `stale`; `path` `about` `clock` `parts`. `feedsOf` — the store and `{ agents, sessions }` → topic → `Feed` (was `statesOf`). `SocketHub` — made with a store, feeds and `{ limit, pingEvery, settle, minute }`: `start` `stop` `moved` (a topic; was `push`) `upgrade` `conns`

**Behaviour:**
- when a state is worked out again does not change; one that failed is not kept (D8)
- the hub listens to the store and sets its timers in `start`, not when made; no feed knows of it (F10)
- `stop` ends every timer, the 3 s one for what is still being read too, lets go of the store, closes each socket with 1001, and sends nothing after; safe twice and before a start (F10)

**Tests:**
- what the names say (D8, F10)

```js
test('a feed is worked out once while nothing moved, and again after it failed', async () => {
  let n = 0
  const make = async () => { if (!n++) throw new Error('no'); return n }
  const f = new Feed({ path: '/x', about: '', make }, { store: new Store(':memory:') })
  await assert.rejects(f.make())
  assert.deepEqual([await f.make(), await f.make()], [2, 2])
})
test('a hub that is stopped holds nothing and says nothing', async () => {
  const s = new Store(':memory:'), sent = []
  let made = 0
  const hub = new SocketHub(s, { x: { make: async () => (made++, {}) } }, { settle: 0, minute: 20 })
  hub.stop()
  hub.start()
  hub.conns.add({ topics: ['x'], send: (o) => sent.push(o), end: () => {} })
  s.put('project', { id: 'p', identity: 'p', name: 'p' })
  const going = hub.moved('x')
  hub.stop()
  await going
  const was = made
  await new Promise((r) => setTimeout(r, 400))
  assert.deepEqual([s.listeners.size, made, sent.filter((o) => o.state)], [0, was, []])
})
```

- [ ] **Step 1:** Write the tests; run `node --test 'monitor/web/*.test.mjs'`, see them fail
- [ ] **Step 2:** Write both classes, change who uses them; the monitor's tests pass
- [ ] **Step 3:** Phase's check: all tests, `check`, `same`; commit `monitor: a feed and the socket hub can be stopped`

### Task 19: One `Monitor`
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D8, D13, D16, D20, D21, D22

**Files:**
- Modify: `monitor/monitor.mjs` `serve.mjs` `cli.mjs`
- Create: `monitor/web/server.mjs` — `Server`; `web/files.mjs` — a page's file and its type; `web/reload.mjs` — `BOOT`, `/dev/changes`, `/dev/approval`
- Test: `monitor/monitor.test.mjs`, `monitor/web/server.test.mjs` (new)

**Interfaces:**
- Produces: `Monitor` — made with `{ path, configDir, port, dev, kept, temp, alive, say, onUp }`; `start` → a promise, over when it listens; `stop` → a promise; `pass` — the time → `{ read, fleets, changes, ms }`; `url`, `store`. `Server` — made with `{ port, dev, owners, feeds, hub, transcripts }`: `start` `stop` `url`

**Behaviour:**
- a start and a stop, in this order (D8, D20, D21):

```
made:   new Store(path), which throws as open did; owners, readers, feeds, hub, server; nothing runs
start:  projects.machine            first, for ids are made in this order
        dashboards.ensureFirst({ kept, start: GRIDS[0].layout })
        hub.start()
        await server.start()        reads the list of views, then listens
        if (stopped) return
        reading = (async () => {
          await onUp(url); if (stopped) return
          write `off` if last_pass is over 90000 ms ago
          firstTimer = setTimeout(first, 50)
        })()
first:  if (stopped) return
        pass(now); say what was read, as now
        set the 15000 ms timer; transcripts.start, sessions.start, records.start
stop:   if (stopped) return the same promise; stopped = true
        clear firstTimer, the pass's two timers
        records, sessions, transcripts .stop(); await server.stop(), which waits for a start under way; hub.stop(); store.close()
```

- `Server`: both loopback addresses and nothing else; with port 0 the second takes the port the first was given; errors are let go by as now. `stop` ends both with their connections, the pages listening for a saved file, the watching of `app/` and its wait, and the sample's store (D21, F10)
- the sample is made when asked for, again after 180 s, over its own owners, without transcripts; `BOOT` is the newest `.mjs` under all of `monitor/` (D8, D21)
- answers and what is printed are as now: `serve.mjs` prints through `say`, shows the banner in `onUp`, ends 0 on SIGINT or SIGTERM once stopped, and keeps the one line naming `mockups` (D8, F11)
- `cli.mjs scan` makes a `Monitor` and asks for one `pass`, without starting it or naming the machine first (D8)
- build-time risk, F14: git or a calculation may be under way when the store closes; nothing is thrown or printed then, and the first test waits for it (D22)
- `KNOWN` is empty (D16)

**Tests:**
- `server.test` asks for `/`, `/catalog`, `/d/abc`, `/nothing`, `/data/x`, a PUT, a POST to the sample and `/dev/changes` without `--dev`, and holds each status to what today's monitor gives (D8, D21, D22, F10, F14); `busy` is `process.getActiveResourcesInfo()` less `TTYWrap` and `PipeWrap`, sorted; `quiet` waits up to 5 s for it to be as it was, and fails if not; `m.options` is `{ path, configDir, port: 0, temp: [], say: () => {} }` of a `machine()`

```js
test('a monitor started and stopped, and another after it, leave nothing running', async () => {
  const m = machine(), was = busy(), wrong = [], heard = (e) => wrong.push(e)
  process.on('unhandledRejection', heard)
  for (let i = 0; i < 2; i++) {
    const one = new Monitor(m.options)
    await one.start()
    await until(() => one.store.meta('last_pass'))
    for (const p of ['/api/kpis', '/api/kpis/focus', '/sample/api/kpis']) assert.equal((await fetch(one.url + p.slice(1))).status, 200)
    await new Promise((r) => (new WebSocket(one.url.replace('http', 'ws') + 'api/live').onopen = r))
    fetch(one.url + 'api/kpis').catch(() => {}) // still being worked out as it stops
    await Promise.all([one.stop(), one.stop()])
    await quiet(was)
  }
  process.off('unhandledRejection', heard)
  assert.deepEqual(wrong, [])
})
test('one stopped while it is still starting never makes its first pass', async () => {
  const m = machine(), one = new Monitor(m.options), up = one.start()
  await one.stop()
  await up
  await new Promise((r) => setTimeout(r, 200))
  const s = new Store(m.options.path)
  assert.deepEqual([s.meta('last_pass'), s.get('select count(*) n from agent').n], [null, 0])
  s.close()
})
```

- [ ] **Step 1:** Write the tests, empty `KNOWN`; run `node --test monitor/monitor.test.mjs monitor/web/server.test.mjs`, see them fail. Ask today's monitor the statuses first
- [ ] **Step 2:** Move files, reload and the sample into `web/`; write `Server`, then `Monitor`; cut `serve.mjs` down; port the tests of `pass`; see them pass
- [ ] **Step 3:** With `CLAUDE_CONFIG_DIR` a new folder under `.builder/`: `node monitor/serve.mjs 4599`, `curl -sf localhost:4599/api/projects`, then `--stop`; with `--dev` a file saved under `app/` is told at `/dev/changes`
- [ ] **Step 4:** `same`, `check`; commit `monitor: one Monitor starts and stops all of it`

### Task 20: No breach is left, and how it is laid out
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D7, D8, D15, D16, D24

**Files:**
- Modify: `app/README.md`; comments the classes made untrue
- Test: `monitor/structure.test.mjs`

**Interfaces:**
- nothing new

**Behaviour:**
- no file under `monitor/` is over 800 lines (F5)
- `app/README.md` has a section "The monitor's backend": a table of the eight folders, what each is and writes, in the order of imports; the eight rules; where a KPI, a route, a feed and a reader are added (D24)
- no changeset is added (D15)

**Tests:**
- what the names say (D16, D24, F5)

```js
test('the monitor keeps to its order', () => assert.deepEqual(breaches(FILES), []))
test('no file of the monitor is over 800 lines', () => {
  for (const [f, text] of Object.entries(FILES)) assert.ok(text.split('\n').length <= 801, f)
})
test('the folders described are those there are', () => {
  const said = readFileSync(join(ROOT, 'app', 'README.md'), 'utf8').split("## The monitor's backend")[1].split('\n## ')[0]
  assert.deepEqual([...said.matchAll(/^\| `(\w+)\/` \|/gm)].map((m) => m[1]), FOLDERS)
})
```

- [ ] **Step 1:** Write the tests; run `node --test monitor/structure.test.mjs`, watch the last fail
- [ ] **Step 2:** Write the section; read each header comment in `monitor/` against its file; see it pass
- [ ] **Step 3:** Phase's check: all tests, `npm --prefix dev test`, `check`, `same`, `mounts`, `together`, `bars`, `times`: no difference, nothing over a tenth slower; the times go in the report (D7, D8); commit `monitor: its order is held without exception`
