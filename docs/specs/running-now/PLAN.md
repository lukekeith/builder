# Running now — implementation plan

> **For agentic workers:** this plan is executed by `/builder:build`, one task at a time, with a
> fresh implementer per task, tested and reviewed as the go-ahead's test plan sets. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** With nothing picked, a Run panel shows every feature, session and agent at work in all projects on one even timeline, and which of them is stopped on the owner.

**Architecture:** Page-free rules in `app/lib/`, two modules of them moved out of the Work list and Fleet run; a canvas view, `running-now`, which Run shows while nothing is picked, once approved.

**Tech Stack:** plain JavaScript modules, MobX (vendored), canvas 2D, `node --test`; Playwright for the browser checks under `dev/`.

**Spec:** `docs/specs/running-now/SPEC.md`; its look is `docs/specs/running-now/mockup.html?v=1&n=9`.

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
| 1 | builder | 1–3 | The feed says which session asks; the grouping of work and a feature's climb are shared |
| 2 | builder | 4–6 | Running now is in the catalog, complete and within its budget |
| 3 | builder | 7–9 | Run shows it when nothing is picked, once approved; the dashboard and the Work list follow |

---

### Task 1: The feed says which session has stopped to ask
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D9

**Files:**
- Modify: `monitor/feeds/sessions.mjs:30-53`
- Modify: `app/lib/feeds.js:231-236`
- Test: `monitor/feeds/sessions.test.mjs`

**Interfaces:**
- Produces: `GET /api/sessions` (topic `sessions:now`), from `openSessions`: each session `{ busy, since, asks? }`, `asks` only ever `true`

**Behaviour:**
- `asks: true` where Claude Code's status is `waiting`, else no key (D9)
- `busy` stays true for `waiting`; nothing of `waitingFor` is taken; `writeSessions` and the schema are untouched (D9)
- `app/lib/feeds.js`: `sessions{}.asks`, a flag, `opt`, "it has stopped to ask you something" (D9)

**Tests:**
- `a session that waits for an answer says so` (D9)

```js
test('a session that waits for an answer says so', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-sessions-'))
  t.after(() => rmSync(dir, { recursive: true }))
  mkdirSync(join(dir, 'sessions'))
  for (const status of ['waiting', 'busy', 'idle', 'shell'])
    writeFileSync(join(dir, 'sessions', `${status}.json`),
      JSON.stringify({ pid: 1, sessionId: status, status, statusUpdatedAt: 5, waitingFor: 'a question' }))
  assert.deepEqual(openSessions(dir, { isAlive: () => true }).sessions, {
    waiting: { busy: true, since: 5, asks: true },
    busy: { busy: true, since: 5 },
    idle: { busy: false, since: 5 },
    shell: { busy: false, since: 5 },
  })
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test monitor/feeds/sessions.test.mjs`, watch it fail** — `asks` is missing
- [ ] **Step 3: Add the field, and its line in both comments and `app/lib/feeds.js`**
- [ ] **Step 4: Run `node --test monitor/feeds/sessions.test.mjs 'app/schema/*.test.mjs' monitor/api.test.mjs`**, passing
- [ ] **Step 5: Commit** — `monitor: the open sessions say which has stopped to ask`

### Task 2: One grouping of work, and one way to pick it
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D8, D16, D18, D22

**Files:**
- Create: `app/lib/items.js`
- Modify: `app/views/worklist/draw.js:93-172,385-452` — uses it, unchanged in what it draws and picks
- Test: `app/lib/items.test.mjs`

**Interfaces:**
- Produces:
  - `words` — takes a slug, returns it as words
  - `itemsOf` — takes the `work` feed, returns its items newest first, with the fields `take` gives them today: `k` (`fleet` · `run` · `session`), `key`, `p`, `a`, `b`, `title`, `feats`…, and `id`/`open` or `ids`/`n`
  - `asRun` — takes an item, returns what is picked: `{ kind: 'fleet', id }` or `{ kind, ids, at }`
  - `itemOf` — takes the items and a picked run, returns its item or undefined: moved as it is
  - `marked` — takes the items and the list of picked runs, returns `{ key, more }`: the key of the first or null, and the others' keys
  - `middleOf` — takes an item and `{ now, live, span }` (ms; `span` may be null), returns `{ at, end }`
  - `turnTo` — takes an item and `{ items, now, live, span }`, returns null where the clock can stay, else what `middleOf` gives

**Behaviour:**
- `itemsOf` is the Work list's `take` from the making of `fleets` to the sort, moved as it is (D18)
- `middleOf` is the arithmetic of the last branch of the Work list's `go`, moved: the middle of the run up to `now`, and the window's end, null within a minute of `live` (D22)
- `turnTo` is null but for a fleet item that is not the last of its project begun by `now` (D22)

**Tests:**
- `stretches close together are one item` (D18)

```js
const M = 60000, B = 1e12, at = (m) => B + m * M
const unit = (id, a, b, o = {}) => ({ id, p: 0, k: 'session', title: 'Fix', feature: null, a: at(a), b: at(b), n: 5, ...o })
const work = {
  projects: ['shop'], ids: ['p1'],
  units: [unit('s1', 0, 10), unit('s1/agent-1', 2, 8, { k: 'agent' }), unit('s1', 15, 30), unit('s1', 60, 70),
    unit('r1', 100, 110, { k: 'run', feature: 'cart-totals' }), unit('r2', 120, 130, { k: 'run', feature: 'cart-totals' }),
    unit('r3', 205, 215, { k: 'run', feature: 'login' })],
  fleets: [{ id: 'f1', p: 0, a: at(200), b: at(240), feats: ['login'], open: true }],
}
test('stretches close together are one item', () => {
  assert.deepEqual(itemsOf(work).map((i) => [i.k, i.title, i.ids ?? i.id, i.n ?? null, i.a, i.b]), [
    ['fleet', null, 'f1', null, at(200), at(240)],
    ['run', 'Cart totals', ['r1', 'r2'], 2, at(100), at(130)],
    ['session', 'Fix', ['s1'], 1, at(60), at(70)],
    ['session', 'Fix', ['s1'], 2, at(0), at(30)],
  ])
})
// D16, D18
test('what is picked is found again', () => {
  const items = itemsOf(work)
  for (const it of items) assert.equal(itemOf(items, asRun(it)), it)
  assert.equal(itemOf(items, { kind: 'run', ids: ['r2'], at: 1 }), items[1]) // begun elsewhere, and the same run
  assert.deepEqual(marked(items, [asRun(items[3]), asRun(items[0])]), { key: items[3].key, more: ['fleet:f1'] })
  assert.deepEqual(marked(items, []), { key: null, more: [] })
})
// D22
test('the clock moves only to a fleet run not drawn', () => {
  const H = 60, fleet = (id, a, b, p = 0) => ({ k: 'fleet', id, p, a: at(a), b: at(b) }),
    [old, last, other] = [fleet('old', 0, 4 * H), fleet('last', 50 * H, 52 * H), fleet('other', 60 * H, 61 * H, 1)],
    when = { items: [old, last, other], now: at(100 * H), live: at(100 * H), span: null }
  assert.equal(turnTo(last, when), null)
  assert.deepEqual(turnTo(old, when), { at: at(2 * H), end: at(4.5 * H) })
  assert.equal(turnTo(old, { ...when, now: at(3 * H) }), null) // the clock is there already
  assert.equal(middleOf(fleet('x', 98 * H, 100 * H), when).end, null)
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test app/lib/items.test.mjs`, watch them fail**
- [ ] **Step 3: Move the code, and have the Work list import it**
- [ ] **Step 4: Run `node --test app/lib/items.test.mjs app/imports.test.mjs 'dev/*.test.mjs'` and `npm --prefix dev run mounts -- --only worklist`, `bars`, `lint`, `format`, `types`**, passing
- [ ] **Step 5: Commit** — `monitor: what is one row of work is worked out in one place`

### Task 3: A feature's climb and its past, shared with Fleet run
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D19

**Files:**
- Create: `app/lib/climb.js`
- Modify: `app/views/fleet-run/draw.js:55-245` — uses it, drawing as before
- Modify: `docs/specs/running-now/MANIFEST.md` — the contract freeze
- Test: `app/lib/climb.test.mjs`

**Interfaces:**
- Produces:
  - `WT` — each stage's share of the climb, as now
  - `climb` — takes a labelled feature with its times in ms and `{ A, end, off }` (ms the minutes count from; a minute later than any on show; the stretches the monitor was not running, [] if not given); changes it in place: times in minutes from `A`, an open run three minutes longer, an open feature's `b` at `end`, and `segs` as Fleet run has them
  - `levelAt` — takes a climbed feature and a minute, returns 0 to 1
  - `pastOf` — takes one project's features as the feed has them (ms) and one of them, returns the landed ones its estimates are from

**Behaviour:**
- `climb` and `levelAt` are Fleet run's code from `WT` to `lev` moved as it is, with `place`, the three minutes and the open feature's `b` before it (D19)
- `pastOf`: by `a`, one group while the next begins within 20 minutes of the group's latest `b`; the landed ones with `b` no later than the start of the feature's own group; with fewer than 5, all landed ones outside it (D19)
- Fleet run passes its own `A`, `END * 20` and `DATA.off`, and takes its `HIST` from `pastOf` (D19)

**Tests:**
- `a landed feature climbs by what its runs did` (D19)

```js
const M = 60000, B = 1e12, at = (m) => B + m * M
const run = (lane, a, b, disp = [], o = {}) => ({ lane, a: at(a), b: at(b), disp, ...o })
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} is not ${y}`)
test('a landed feature climbs by what its runs did', () => {
  const f = { id: 'p/x', a: at(0), b: at(80), size: { tasks: 1 },
    runs: [run('build', 0, 10), run('build', 10, 70, [{ k: 'implement', t: 1, ms: 60 * M }]), run('walk', 70, 80)] }
  label(f)
  climb(f, { A: at(0), end: 1e5 })
  for (const [m, l] of [[40, 0.41 / 0.86], [70, 0.72 / 0.86], [80, 1]]) near(levelAt(f, m), l)
})
// D19
test('one in flight is as full as the fleet said', () => {
  const f = { id: 'p/y', open: true, a: at(0), b: at(50), progress: { pct: 40, label: 'build 2/5' },
    readings: [[at(20), 25], [at(30), 40]], runs: [run('build', 0, 50, [], { open: true })] }
  label(f)
  climb(f, { A: at(0), end: 1e5 })
  near(levelAt(f, 25), 0.25)
  near(levelAt(f, 35), 0.4)
})
// D19
test('the past is what landed before its own fleet run, or all but that', () => {
  const f = (id, a, b, o = {}) => ({ id, a: at(a), b: at(b), runs: [], ...o }),
    old = [1, 2, 3, 4, 5].map((i) => f(`o${i}`, i * 100, i * 100 + 50)),
    with1 = f('with', 1000, 1030), it = f('it', 1040, 1100, { open: true }), later = f('later', 2000, 2050)
  const past = (...l) => pastOf([...l, with1, it, later], it).map((x) => x.id).join(' ')
  assert.deepEqual([past(...old), past(...old.slice(1))], ['o1 o2 o3 o4 o5', 'o2 o3 o4 o5 later'])
})
```

- [ ] **Step 1: Keep what Fleet run draws now** — `npm --prefix dev run pictures -- --only fleet-run --keep-going`; its output and `.builder/parity/out/` copied aside under `.builder/`
- [ ] **Step 2: Write the tests**
- [ ] **Step 3: Run `node --test app/lib/climb.test.mjs`, watch them fail**
- [ ] **Step 4: Move the code, and have Fleet run use it**
- [ ] **Step 5: Run `node --test app/lib/climb.test.mjs app/lib/forecast.test.mjs app/imports.test.mjs 'dev/*.test.mjs'`**, passing
- [ ] **Step 6: Run the pictures of step 1 again** — the same as were kept; `lint`, `format`, `types`
- [ ] **Step 7: Record the freeze** — the manifest's `contract: open` becomes `contract: frozen <YYYY-MM-DD>`, today
- [ ] **Step 8: Commit** — `monitor: how full a feature is, is worked out in one place`

### Task 4: What has a row, and where it goes
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D1, D4, D9, D10, D11, D12, D13, D14, D18, D23, D24

**Files:**
- Create: `app/lib/running-now.js`
- Test: `app/lib/running-now.test.mjs`

**Interfaces:**
- Consumes: `itemsOf` from `app/lib/items.js` (`k`, `key`, `ids`, `p`, `a`, `b`, `title`); `mark`, `isRunning`, `QUIET` from `app/lib/running.js`
- Produces:
  - `rowsAt` — takes records, `T` and `now` (ms), returns the rows in order. Records: `{ work, items, features, waits, sessions, only }` — the `work` feed, its `itemsOf`, the features of the `fleet` feed, `waits.open`, the `sessions` feed or null, a project id or null. A row: `{ key, kind, name, project, a, till, state, mark, near, feature, item, fleet }` — `kind` `feature` · `session` · `run`; `project` an id; `till` where its drawing ends; `state` `going` · `asks` · `over`; `mark` `merged` · `done` · null; `feature` and `item` the record or null; `fleet` the fleet run a click picks
  - `steady` — takes rows and the keys as last drawn, returns the rows in the order to draw: the last one while the set of keys is the same, else the new
  - `heights` — takes rows and the room in px, returns `{ each, over }`: px a row, and px out of sight
  - `outside` — takes rows, `each`, the scroll and the room, returns `{ above, below }`, each `{ n, asks }`; `moreOf` — takes one of them and `'above'` or `'below'`, returns its words
  - `lastEnded` — takes records and `T`, returns `{ name, at }` or null
  - `SPAN` — 3 hours; `scaleOf` — takes the width, `T` and the span (ms left of now), returns `{ x, per }`: a moment's px, and px per ms; `zoomed` — takes a span and `deltaY`, returns a span; `marksOf` — takes from, to (ms) and `per`, returns the moments to write

**Behaviour:**
- the rows are worked out so:

```
present = now - T <= 60 s
features (matched by id, `<project id>/<name>`; the row's name is the id after the project):
  present: in waits.open → asks, till = the wait's `at` (D9)
           else a run is open → going
           else open, not parked or failed, and a fleet of its project is open with it in `feats` → going
           else landed, T - b < 10 min → over, merged
           a wait with no feature in the feed → asks: feature null, a = till = `at` (now if null), near 0 (D24)
  earlier: a <= T < end → going; landed, 0 <= T - end < 10 min → over, merged (D11, D23)
           end = b of a landed one, else its last run's b
sessions and runs: the items that are not fleets, of each id only the newest begun by T; `now` = its last id;
  agents = work units of kind agent whose id begins `<one of its ids>/`; last = the latest b of it and its agents
  present: mark() then — live.asks → asks, till = live.since
           isRunning() → going
           else over, done while T - last < 10 min, or 20 where live says nothing (D23)
  earlier: a stretch (own or agent's unit) with a <= T <= b → going; the latest to end before T within 10 min → over, done
till = T for one going, `b` or `last` for one over
near (features): over 1 · present: progress.pct / 100, or 0 · earlier: the last reading by T / 100, or for a landed
  one (T - a) / (end - a), or 0
fleet = of work.fleets with that project and the name in `feats`, the last begun by T; null where none
order: features by near, the highest first, then the earliest a; then the rest by the earliest a (D12)
```

- `only`: the rows of that project (D1)
- `heights`: a share is room ÷ (1.7 × features + the rest), at most 74 px, and a feature gets 1.7. Under 44 a share, the rest get 44 and the features what is left, at least 64 each (D13)
- a row is out of sight when its middle is (D13)
- now is at 70% of the width; a zoom is by `exp(deltaY × 0.0018)`, held between 20 minutes and 24 hours (D4)
- `marksOf`: the smallest step of 1, 2, 5, 10, 15, 30, 60, 120, 240 or 480 minutes of 70 px or more, on round local times (D4)
- `lastEnded`: the latest to end by `T` of landed features and items, agents included (D14)

**Tests:**
- `a row` (D1, D9, D18)

```js
const M = 60000, NOW = new Date(2027, 0, 1, 12).getTime(), ago = (m) => NOW - m * M
const run = (a, b, o = {}) => ({ id: `r${a}`, lane: 'build', stage: 'build', a: ago(a), b: ago(b), disp: [], ...o })
const feature = (name, o = {}) => ({ id: `p1/${name}`, name, project: 'p1', open: true, status: 'building', a: ago(90),
  b: NOW, progress: { pct: 60, label: 'build' }, readings: [], runs: [run(90, 0, { open: true })], ...o })
const merged = (name, a, b) => feature(name, { open: undefined, a: ago(a), b: ago(b), runs: [run(a, b)] })
const unit = (id, a, b, o = {}) => ({ id, p: 0, k: 'session', title: id, feature: null, a: ago(a), b: ago(b), n: 9, ...o })
const fleet = (feats, o = {}) => ({ id: 'f1', p: 0, a: ago(90), b: NOW, open: true, feats, ...o })
const wait = (name, m, p = 'p1') => ({ id: `${p}/${name}`, project: 'shop', feature: name, status: 'parked', at: ago(m) })
const records = ({ units = [], fleets = [], ...o } = {}) => {
  const work = { projects: ['shop', 'blog'], ids: ['p1', 'p2'], units, fleets }
  return { work, items: itemsOf(work), features: [], waits: [], sessions: null, only: null, ...o }
}
const said = (r, T = NOW) => rowsAt(r, T, NOW).map((x) => [x.name, x.state, x.mark])
const still = (name, pct, status) => feature(name, { status, progress: { pct }, b: ago(5), runs: [run(90, 5)] })

test('a feature going, between runs or stopped, and a session at work', () => {
  const r = records({ features: [still('stuck', 40, 'parked'), still('between', 50, 'held'), feature('going')],
    fleets: [fleet(['going', 'between', 'stuck'])], waits: [wait('stuck', 5)], units: [unit('s1', 200, 150), unit('s1', 60, 0.5), unit('h', 30, 0, { k: 'run', feature: 'going' })] })
  assert.deepEqual(said(r), [['going', 'going', null], ['between', 'going', null], ['stuck', 'asks', null], ['s1', 'going', null]])
  const [going, , stuck] = rowsAt(r, NOW, NOW)
  assert.deepEqual([going.project, going.fleet, going.kind, stuck.till], ['p1', 'f1', 'feature', ago(5)])
  assert.deepEqual(said({ ...r, only: 'p2' }), [])
})
// D1
test('no row: an idle session, a wait put aside, a feature whose fleet is over', () => {
  const sessions = { sessions: { s1: { busy: false, since: ago(30) } } }
  const x = (status, open) => records({ features: [still('x', 40, status)], fleets: [fleet(['x'], { open })] })
  for (const r of [records({ units: [unit('s1', 60, 30)], sessions }), x('parked', true), x('held')]) assert.deepEqual(said(r), [])
})
// D9, D11
test('a session that asks says so at the present alone', () => {
  const units = [unit('s1', 60, 3)], on = (o) => ({ sessions: { s1: { busy: true, since: ago(3), ...o } } })
  const [row] = rowsAt(records({ units, sessions: on({ asks: true }) }), NOW, NOW)
  assert.deepEqual([row.state, row.till], ['asks', ago(3)])
  assert.deepEqual(said(records({ units, sessions: on({ asks: true }) }), ago(4)), [['s1', 'going', null]])
})
// D10, D23
test('one that ends stays ten minutes', () => {
  const closed = { sessions: {} }, one = (id, b, o) => said(records({ units: [unit(id, 60, b, o)], sessions: closed }))
  assert.deepEqual(said(records({ features: [merged('m', 90, 9), merged('n', 90, 11)] })), [['m', 'over', 'merged']])
  assert.deepEqual([one('s', 9), one('s', 11)], [[['s', 'over', 'done']], []])
  const run = { k: 'run' }
  assert.deepEqual([one('h', 9, run), one('h', 11, run), one('h', 21, run)], [[['h', 'going', null]], [['h', 'over', 'done']], []])
  const [row] = rowsAt(records({ units: [unit('s', 60, 15), unit('s/a', 20, 4, { k: 'agent' })], sessions: closed }), NOW, NOW)
  assert.deepEqual([row.state, row.till], ['over', ago(4)])
})
// D24
test('names alike are told apart, and one with no run still asks', () => {
  const features = [['p1', 'shop'], ['p2', 'blog']].map(([project, p]) => feature('', { id: `${project}/login`, project, name: `login · ${p}` }))
  const rows = rowsAt(records({ features, waits: [wait('login', 2, 'p2')] }), NOW, NOW)
  assert.deepEqual(rows.map((r) => [r.name, r.project, r.state]).sort(), [['login', 'p1', 'going'], ['login', 'p2', 'asks']])
  const [lost] = rowsAt(records({ waits: [wait('lost', 20)] }), NOW, NOW)
  assert.deepEqual([lost.name, lost.state, lost.a, lost.fleet], ['lost', 'asks', ago(20), null])
})
// D11, D23
test('at an earlier moment the rows are what ran then', () => {
  const r = records({ features: [merged('a', 150, 100), merged('m', 200, 125), feature('later')], waits: [wait('a', 1)],
    units: [unit('long', 200, 118), unit('short', 150, 125), unit('gone', 180, 135)] })
  assert.deepEqual(said(r, ago(120)), [['m', 'over', 'merged'], ['a', 'going', null], ['long', 'going', null], ['short', 'over', 'done']])
  const open = records({ features: [feature('o', { runs: [run(90, 60)] })] })
  assert.deepEqual([said(open, ago(70)).length, said(open, ago(45)).length], [1, 0])
})
// D12
test('rows keep their places until one joins or leaves', () => {
  const at = (pcts) => rowsAt(records({ features: Object.entries(pcts).map(([n, pct]) => feature(n, { progress: { pct } })) }), NOW, NOW)
  const was = at({ x: 50, y: 40 }).map((r) => r.key), names = (pcts) => steady(at(pcts), was).map((r) => r.name)
  assert.deepEqual([names({ x: 50, y: 60 }), names({ x: 50, y: 60, z: 55 })], [['x', 'y'], ['y', 'z', 'x']])
})
// D13
test('rows share the height down to their least', () => {
  const rows = (f, s) => [...Array(f).fill({ kind: 'feature', state: 'going' }), ...Array(s).fill({ kind: 'session', state: 'asks' })]
  const round = ({ each, over }) => [each.map((h) => +h.toFixed(1)), over]
  for (const [room, each, over] of [[9000, [125.8, 74, 74], 0], [185, [85, 50, 50], 0], [160, [72, 44, 44], 0], [120, [64, 44, 44], 32]])
    assert.deepEqual(round(heights(rows(1, 2), room)), [each, over])
  assert.deepEqual(outside(rows(1, 2), [64, 44, 44], 0, 120), { above: { n: 0, asks: 0 }, below: { n: 1, asks: 1 } })
  assert.deepEqual([moreOf({ n: 9, asks: 1 }, 'below'), moreOf({ n: 3, asks: 2 }, 'above')], ['9 more below · 1 needs you', '3 more above · 2 need you'])
})
// D4, D14
test('time is even on both sides of now', () => {
  const H = 60 * M, { x, per } = scaleOf(1000, NOW, SPAN)
  for (const [t, px] of [[NOW, 700], [NOW - 3 * H, 0], [NOW - 1.5 * H, 350], [NOW + 1.5 * H, 1050]]) assert.ok(Math.abs(x(t) - px) < 1e-6)
  assert.deepEqual([zoomed(SPAN, 1e5), zoomed(SPAN, -1e5)], [24 * H, 20 * M])
  assert.deepEqual(marksOf(NOW - H, NOW + H, per).map((t) => (t - NOW) / M), [-60, -30, 0, 30, 60])
})
test('with nothing running, what ended last is known', () => {
  const r = records({ features: [merged('m', 300, 200)], units: [unit('s', 200, 100)] })
  assert.deepEqual([lastEnded(r, NOW), lastEnded(records(), NOW)], [{ name: 's', at: ago(100) }, null])
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test app/lib/running-now.test.mjs`, watch them fail**
- [ ] **Step 3: Implement the Behaviour**
- [ ] **Step 4: Run `node --test app/lib/running-now.test.mjs app/imports.test.mjs`**, passing; `lint`, `format`, `types`
- [ ] **Step 5: Commit** — `monitor: what is running at a moment is told as rows on one clock`

### Task 5: Running now, drawn
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D1, D4, D5, D6, D7, D10, D13, D14, D17, D19, D24

**Files:**
- Create: `app/views/running-now/view.js`, `draw.js` (records and frames), `paint.js` (what is drawn), `view.css`, `docs.js`, `thumb.jpg`
- Create: `app/lib/forecast-path.js` and `app/lib/forecast-path.test.mjs`
- Create: `.changeset/running-now.md`
- Modify: `app/views/index.js`, `app/schema/metrics.js:31` (`chartOf`), `app/schema/datasets.js:128` (`CHARTS`), `app/schema/names.json`, `dev/parity/bars.json`, `app/lib/hot.js:24` (Run draws it too)

**Interfaces:**
- Consumes: `app/lib/running-now.js` (`rowsAt`, `steady`, `heights`, `outside`, `moreOf`, `lastEnded`, `scaleOf`, `marksOf`, `SPAN`), `items.js` (`itemsOf`), `climb.js` (`climb`, `levelAt`, `pastOf`, `WT`), `forecast.js`, `stages.js`, `lanes.js`; `projectColors`; `canvas`
- Produces:
  - the view `running-now`: id `b8d23427-6bb4-4d66-8b37-cdeb2df4b185`, title "Running now", question "What is running now, in every project, and which of it needs me?", scope `machine`, `fit: [1.3, 4]`, `provides: ['run']`, one option `names` — title "Names", a choice of `above` and `below`, default `above`
  - `pathOf` — takes what `predict` gave, the level it starts from and `WT`, returns `[{ t, level }]`: the corners of the path, in the forecast's own unit, the last at its `end` and level 1

**Behaviour:**
- records: `work`, `fleet` with `project: '*'` and `waits` by `panel.data.open`, `sessions` by `panel.data.watch`; never `panel.data.fleet`, which follows the picked project (D1). A panel held to a project (`panel.data.pinned`) asks for that one, and gives it as `only`
- `session` is read by `ids` for the rows on show only, and again when its own units in `work` changed (D1)
- T is `panel.clock.now()`, now `panel.clock.live()` (D4)
- a feature: `climb` from its own start, a line in the color of each stretch over an area in its project's color at 0.2, a 3 px strip of stages at its foot; then `predict` at T with `estimates(pastOf(its project's features, it), 60000)`, kept until the `fleet` records change (D19)
- the forecast is `pathOf`, faint, with a green whisker of ± `sd` at the top and an open green ring at the merge. `pathOf` rises by each stage's `WT` share of what is left, as `app/views/fleet-run/draw.js:668-684` draws it: a step a task where their number is known, else a slope. A merge off the right edge is "2h to go" there, in minutes under an hour (D5)
- a session or run: a band of its work by kind (`ACTS` colors at 0.3), a tick for each step at the foot, its agents as lines of 3 px at most over it, on `lanes`; nothing past T (D1)
- a dot at now on each feature and its percentage beside it (D5). One that asks: level from `till` to now in `INK.redHot`, and a red `needs you` tag at now; with no feature on record, a level line at 0% from `a` (D24)
- one that is over is drawn at 0.4, with its `mark` as a word (D10)
- the chart is as wide as the panel; an 8 px color square and the name are at the left in the 22 px gap above the row, or below it; no column, no dividing lines. `panel.changes` takes `names` (D6, D7)
- clock times from `marksOf` along the bottom, with faint rules, and a white line at now, "now" under it (D4)
- `moreOf` of what is below is a tag bottom right, and of what is above top right, red where one of them asks (D13)
- no rows: "Nothing is running", and under it what `lastEnded` gives: "Cart totals ended 2h ago" (D14)
- it fills its container, looks like form 1 of the mockup, flat, and draws again only on a change or when T moved half a px; ticks on one px are drawn once (D6)
- in the lists: `chartOf` `timeline`, `CHARTS` `{ shows: ['agents-now'] }`, an empty entry in `bars.json`; `approved.js` is the owner's (D17)
- `docs.js`: for a glance at everything, not for one in full; an example for each of `names` (D17)
- the changeset (`minor added running-now`): "- The monitor has a new view, Running now: every feature, session and agent at work in all projects, on one even timeline, and which of them needs you."

**Pattern:**
- `app/views/run-density/draw.js:60-130` — a canvas view
- `docs/specs/running-now/mockup.html` `timeline()` — sizes and strengths

**Tests:**
- `a step for each task still to build, and the merge at the end` (D5, D19)

```js
test('a step for each task still to build, and the merge at the end', () => {
  const WT = { build: 0.6, walk: 0.15, ship: 0.05 }
  const segs = [{ label: 'build', a: 0, b: 20, tasks: 2 }, { label: 'walk', a: 25, b: 35 }, { label: 'ship', a: 40, b: 41 }]
  const path = pathOf({ segs, end: 41 }, 0.2, WT), near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} ${y}`)
  const want = [[0, 0.2], [10, 0.2], [10, 0.5], [20, 0.5], [20, 0.8], [25, 0.8], [35, 0.95], [40, 0.95], [41, 1]]
  want.forEach(([t, level], i) => (near(path[i].t, t), near(path[i].level, level)))
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test app/lib/forecast-path.test.mjs`, watch them fail**
- [ ] **Step 3: Implement `pathOf`, then the view and its lists, to the Behaviour**; the tests pass
- [ ] **Step 4: Look at it beside the mockup** — `CLAUDE_CONFIG_DIR="$PWD/.builder/rn" node monitor/serve.mjs 4631` (then `--stop`), Playwright pictures from the catalog at 1240×640, 700×300 and 2400×900; put right what differs
- [ ] **Step 5: Make the picture and the changeset** — `node dev/thumbs.mjs running-now`; `node scripts/changeset.mjs add minor added running-now`
- [ ] **Step 6: Run `node --test 'app/**/*.test.mjs' 'dev/*.test.mjs'`, then `npm --prefix dev run mounts -- --only running-now`, `together -- --only running-now`, `bars`, `lint`, `format`, `types`**
- [ ] **Step 7: Commit** — `monitor: Running now, everything at work on one timeline`

### Task 6: Reading, zooming and picking in it, and how light it is
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D1, D4, D5, D8, D13, D20, D22, D24, D26

**Files:**
- Create: `app/views/running-now/pointer.js`, and `card.js`, what the card says
- Create: `dev/parity/light.mjs`; Modify: `dev/package.json` — its script, `light`
- Modify: `app/views/running-now/draw.js`, `view.css`, `docs.js`
- Modify: `app/lib/items.js` and `app/lib/items.test.mjs` — `pickOf`
- Modify, only if step 5 is over: `monitor/routes.mjs`, `app/stores/domain/feeds.js`, `monitor/api.test.mjs`

**Interfaces:**
- Consumes: `zoomed`, `SPAN` from `app/lib/running-now.js`; `asRun`, `turnTo`, `itemsOf` from `app/lib/items.js`; `doing`; `card` from `app/lib/fleet.js`
- Produces:
  - `pickOf` in `app/lib/items.js` — takes a row (`fleet`, `item`, `project`, `kind`), the items and `{ now, live, span, fleetRun }`, returns null or `{ what, turn }`: `what` for `panel.selection.set`, `{ project, fleetRun, run, took }`; `turn` from `turnTo`

**Behaviour:**
- the wheel zooms about now with `zoomed`; a double click goes back to `SPAN`, except with no title bar (`panel.settings`), where it opens the settings (D4, D26)
- a drag up or down moves the list between 0 and `over`; 4 px or more is a drag and never a click (D13)
- hover marks the row faintly and shows a card inside the panel: project, kind, how long so far, what it is doing, its task, the time to the merge or how long it has waited on you, and the agents out (D5)
- a click picks the row under it, on a dashboard only (`panel.clock.shared`), after 250 ms with no second click: a feature its fleet run, the rest `asRun(item)`, always with the row's own project (D8, D20). `fleetRun` is the feature's, or for the rest what it was
- where `turn` is given, the timelines look at `turn.end` and the clock goes to `turn.at`, and `took` is true (D22)
- a row with neither fleet run nor item picks nothing, and its card does not offer it (D24)
- with 20 rows, 12 of them sessions of 2,000 steps, and 300 landed features on record, the first drawing within 1 s and a frame within 8 ms (D1; build-time risks F2 and F7, settled by steps 4 and 5)

**Pattern:**
- `dev/parity/bars.mjs:22-60` — a page with a view; `page.route` answers the feeds with made-up records

**Tests:**
- `a click picks the thing, with its own project` (D8, D20, D22, D24)

```js
test('a click picks the thing, with its own project', () => {
  const items = itemsOf(work), when = { now: at(230), live: at(230), span: null, fleetRun: 'was' }
  assert.deepEqual(pickOf({ kind: 'feature', project: 'p1', fleet: 'f1', item: null }, items, when),
    { what: { project: 'p1', fleetRun: 'f1', run: { kind: 'fleet', id: 'f1' }, took: false }, turn: null })
  assert.deepEqual(pickOf({ kind: 'session', project: 'p9', fleet: null, item: items[3] }, items, when).what,
    { project: 'p9', fleetRun: 'was', run: asRun(items[3]), took: false })
  assert.equal(pickOf({ kind: 'feature', project: 'p1', fleet: null, item: null }, items, when), null)
  const later = [{ k: 'fleet', id: 'f2', p: 0, a: at(900), b: at(950) }, ...items]
  const old = pickOf({ kind: 'feature', project: 'p1', fleet: 'f1', item: null }, later, { ...when, now: at(5000), live: at(5000) })
  assert.deepEqual([old.what.took, old.turn.at], [true, at(220)])
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test app/lib/items.test.mjs`, watch it fail**
- [ ] **Step 3: Implement `pickOf`, the pointer and the card to the Behaviour**; the test passes
- [ ] **Step 4: Write `dev/parity/light.mjs`** — on records of that size, ms from mounting to the first drawing, and the 95th percentile of 200 frames of wheel zoom; exit 1 over 1,000 or 8
- [ ] **Step 5: Run `npm --prefix dev run light`** — both figures in the report. Over on reading sessions: the `session` feed takes `since=` (ms; `sessionView`) and leaves out the steps before it, with a test. Over on landed features: what is worked out for them is kept between reads
- [ ] **Step 6: Drive it** — the catalog in Playwright, on a monitor as in Task 5: wheel, double click and drag do as written, the card of a feature going, one stopped and a session say all that D5 leaves to it, no console errors
- [ ] **Step 7: Run `npm --prefix dev run mounts -- --only running-now`, `lint`, `format`, `types`, `node --test 'dev/*.test.mjs'`**
- [ ] **Step 8: Commit** — `monitor: a row of Running now is read, and picked, where it is`

### Task 7: What a dashboard looks at, and what it picks by itself
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D3, D15, D20, D21, D22, D25

**Files:**
- Modify: `app/lib/context.js`
- Modify: `app/stores/session/selection.js`
- Modify: `app/stores/ui/dashboard.js:187-201` — `keepFocus`
- Modify: `app/pages/dashboard/looking.js`, `app/pages/dashboard/index.js:89`
- Test: `app/lib/context.test.mjs`, `app/stores/session/session.test.mjs`, `app/stores/ui/dashboard.test.mjs`, `app/pages/dashboard/looking.test.mjs` (new)

**Interfaces:**
- Consumes: `itemsOf`, `asRun`, `turnTo` from `app/lib/items.js`; `LISTED` from `app/lib/views.js`
- Produces:
  - `contextOf` — takes the focus and `provided`, now the list of what can be picked (`[]` for nothing, null for no dashboard), returns what it does today
  - `Selection.pick` — as today; naming a `run` also sets `picked` (true where there is a run) and `took` (false), unless they are given
  - `looking` — also takes `everything`, a flag: `running-now` is approved

**Behaviour:**
- `contextOf` gives a project when one was picked and `provided` has `project`, or has `run` and a run is picked; else all projects, with the run and runs where anything can be picked (D20). `Selection.context` passes the list itself
- with `everything`: a fleet that starts sets `project`, `fleetRun` and `seen`, and leaves `run` as it is (D15). Without: as today, with `picked: false` (D3, D21)
- on opening, with `everything`, a kept fleet run whose id is `seen` and whose `picked` is not true is dropped, its `more` too; any other stays, with its `picked` (D15, D21)
- `keepFocus` writes `picked` (false where it is not set); `took` is not kept, as a dashboard opens live (D21, D22)
- a link (`?run=`, several) where the views provide `run` and not `project`: the items of the `work` feed whose `key` is a link's are picked, the first as the run and the rest as `more`, with the first's project and, for a fleet run, `fleetRun`; none on record, nothing (D25). With a Work list it is left to that. Where `turnTo` gives a moment the clock goes there and `took` is true (D22)

**Tests:**
- `where only a run can be picked` (D20)

```js
test('where only a run can be picked, all projects until one is', () => {
  const on = (focus, provided) => contextOf({ ...picked, ...focus }, provided).project
  assert.deepEqual([on({ run: null }, ['run']), on({}, []), on({}, ['run'])], [ALL, ALL, 'p1'])
})
// D21, D22
test('who picked a run is known, and if the clock was taken to it', () => {
  const { selection } = new Session(), run = { kind: 'fleet', id: 'r' }, of = () => [selection.now.picked, selection.now.took]
  selection.pick({ run, took: true })
  selection.pick({ project: 'docs' })
  assert.deepEqual(of(), [true, true])
  selection.pick({ run, picked: false })
  assert.deepEqual(of(), [false, false])
})
```

- `looking.test.mjs`: what a dashboard opens on and follows (D3, D15, D21), and a link (D22, D25)

```js
const FLEET = { kind: 'fleet', id: 'r1' }, NEW = { id: 'r2', project: 'p2' }
const open = async ({ focus = null, everything = true, provided = ['project', 'run'], search = '', work = null } = {}) => {
  globalThis.location = new URL(`http://x/d/1${search}`)
  globalThis.history = { replaceState: (_, __, u) => (globalThis.location = new URL(u)) }
  const heard = {}, now = {}, session = new Session()
  session.selection.provide(provided)
  const dashboards = {
    projects: async () => ({ ok: true, body: [{ id: 'p1' }, { id: 'p2' }] }),
    focus: async () => ({ ok: true, body: { project: 'p1', running: now.running } }),
  }
  const feeds = { on: (topic, fn) => ((heard[topic] = fn), () => {}), read: async () => work }
  await looking({ domain: { dashboards, feeds }, session, focus, everything })
  return { session, now: () => session.selection.now, start: async (r) => ((now.running = r), heard.work()) }
}
test('a fleet that starts is looked at, and picked only until Running now is approved', async () => {
  const d = await open(), old = await open({ everything: false })
  for (const x of [d, old]) await x.start(NEW)
  assert.deepEqual([d.now().project, d.now().fleetRun, d.now().seen, d.now().run], ['p2', 'r2', 'r2', null])
  assert.deepEqual([old.now().run, old.now().picked], [{ kind: 'fleet', id: 'r2' }, false])
})
test('only a run the dashboard picked by itself is dropped on opening', async () => {
  const run = async (focus) => (await open({ focus: { project: 'p1', fleetRun: 'r1', seen: 'r1', run: FLEET, ...focus } })).now()
  const mine = await run({ picked: true }), session = { kind: 'session', ids: ['s1'], at: 5 }
  assert.deepEqual([(await run({})).run, mine.run, mine.picked, (await run({ run: session })).run], [null, FLEET, true, session])
})
test('a link is picked where there is no work list to read it', async () => {
  const H = 3600000, t = Date.now() - 50 * H
  const work = { projects: ['shop', 'docs'], ids: ['p1', 'p2'],
    units: [{ id: 's1', p: 1, k: 'session', title: 'x', feature: null, a: t, b: t + H, n: 5 }],
    fleets: [{ id: 'r1', p: 0, a: t, b: t + 2 * H, feats: ['a'] }, { id: 'r3', p: 0, a: t + 20 * H, b: t + 21 * H, feats: ['b'] }] }
  const search = `?run=session:s1:${t}&run=fleet:r1`, session = { kind: 'session', ids: ['s1'], at: t }
  const one = await open({ search, work, provided: ['run'] })
  assert.deepEqual([one.now().run, one.now().more, one.now().project], [session, [FLEET], 'p2'])
  const old = await open({ search: '?run=fleet:r1', work, provided: ['run'] })
  assert.deepEqual([old.now().took, old.now().fleetRun, Math.round((old.session.clock.now() - t) / H)], [true, 'r1', 1])
  assert.equal((await open({ search, work })).now().run, null) // the work list takes it
})
```

- `keepFocus` keeps who picked it (D21) — in `app/stores/ui/dashboard.test.mjs`, after `keepFocus({ project: 'p', run, picked: true, took: true })` the body sent

```js
assert.deepEqual(body.focus, { project: 'p', fleetRun: null, run, more: [], seen: null, picked: true })
```

- [ ] **Step 1: Write the tests, and give those there are lists in place of true and false**
- [ ] **Step 2: Run `node --test` on those four files, watch the new ones fail**
- [ ] **Step 3: Implement the Behaviour, the files' header comments with it**
- [ ] **Step 4: Run the same again**, passing; then `node --test 'dev/*.test.mjs' app/imports.test.mjs`, `lint`, `format`, `types`
- [ ] **Step 5: Commit** — `monitor: a dashboard looks at everything until something is picked`

### Task 8: Run shows everything while nothing is picked
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D2, D3, D7, D8, D20, D22, D26

**Files:**
- Create: `app/views/run/which.js` and `which.test.mjs`
- Modify: `app/views/run/draw.js`, `view.js`, `docs.js`, `view.css`
- Modify: `app/lib/panel.js:251-280`
- Modify: `app/schema/names.json` (Run's `names`), `dev/parity/bars.mjs:72-75` and `bars.json`
- Modify: `.changeset/running-now.md`

**Interfaces:**
- Consumes: the view `running-now`, which reads `names`; `approved` from `app/views/approved.js`; `panel.selection.now.took`; `button`
- Produces:
  - `whichOf` — takes `{ shared, run, kind, all }`, returns `all`, `fleet` or `session`
  - `panel.draw` — also takes `{ bar }`, the `panel.bar` of the view inside; without it, the panel's own
  - `barWith` in `app/views/run/which.js` — takes a panel's `bar` and a tool, returns the same with a `set` that puts the tool first among those it is given

**Behaviour:**
- on a dashboard (`shared`): no run picked → `all`; a session or run with `ids` → `session`; anything else → `fleet`. On a page of its own by `?kind=`, `run` being `session`. `all` is `fleet` until `running-now` is approved (D2, D3)
- `fleet` with no fleet on record still falls to Session run, and another view is drawn by a restart, both as today (D3)
- Run's `view.js`: `names` as `running-now` has it, the same words; `kind` takes `all`, now its default; `provides` is `['run']` while `approved` lists `running-now`, else `[]` (D7, D20)
- on a dashboard, once approved and with a run picked: a button "All running" (title "back to everything that is running") in the title bar, through `barWith`, from the start; with no title bar (`panel.bar.present` false) in the panel's top right corner (D8, D26)
- it does `selection.set({ run: null })`, and only where `took` was true `panel.timelines.goLive()` (D8, D22)
- `docs.js` says so; its first examples are "Everything running" (`{}`) and "A fleet run" (`{ kind: 'fleet' }`) (D2)
- `bars.mjs` draws each view at each value of its addressing choices too, so that the list holds after approval too (D3)
- the changeset gets "- Once Running now is approved, a Run panel shows it while nothing is picked; a click opens one run in full, and All running goes back. A fleet that starts no longer takes the panel over."

**Tests:**
- `which view Run draws` (D2, D3)

```js
test('which view Run draws', () => {
  const on = (run, all = true) => whichOf({ shared: true, run, kind: 'all', all }), alone = (kind, all = true) => whichOf({ shared: false, run: null, kind, all })
  const fleet = { kind: 'fleet', id: 'r' }, run = { kind: 'run', ids: ['h'] }
  assert.deepEqual([on(null), on(fleet), on(run), on(null, false)], ['all', 'fleet', 'session', 'fleet'])
  assert.deepEqual(['all', 'fleet', 'session', 'run'].map((k) => alone(k)), ['all', 'fleet', 'session', 'session'])
  assert.equal(alone('all', false), 'fleet')
})
test('Run can pick only while Running now is approved', () => {
  assert.deepEqual(VIEWS.run.provides, approved.includes('running-now') ? ['run'] : [])
})
// D8
test('the button stays whatever the view inside says', () => {
  const told = [], all = { text: 'All running' }, other = { icon: 'x' }
  const bar = barWith({ set: (v) => told.push(v) }, all)
  bar.set({ stats: [], tools: [other] })
  bar.set({})
  assert.deepEqual(told, [{ stats: [], tools: [all, other] }, { tools: [all] }])
})
```

- [ ] **Step 1: Write the tests**
- [ ] **Step 2: Run `node --test app/views/run/which.test.mjs`, watch them fail**
- [ ] **Step 3: Implement the Behaviour**
- [ ] **Step 4: Run `node --test 'app/**/*.test.mjs' 'dev/*.test.mjs'`**, passing; then `npm --prefix dev run mounts -- --only run`, `bars` (`--write` only where all it names is new), `lint`, `format`, `types`
- [ ] **Step 5: See it as it is once approved** — in a copy of the tree under `.builder/` with `running-now` in its `approved.js`, on a monitor with its own `CLAUDE_CONFIG_DIR`: a click opens the run in Run, "All running" goes back, with a title bar and without; `bars` passes there. `approved.js` here is not touched
- [ ] **Step 6: Commit** — `monitor: Run shows everything running until something is picked`

### Task 9: The work list's mark follows what is picked
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D16, D25

**Files:**
- Modify: `app/views/worklist/draw.js`
- Create: `dev/parity/marks.mjs`; Modify: `dev/package.json` — its script, `marks`

**Interfaces:**
- Consumes: `marked` from `app/lib/items.js` — the items and the picked runs → `{ key, more }`

**Behaviour:**
- on a dashboard it reacts to `panel.context.runs`: the marks become what `marked` gives, none with no run picked (D16)
- not while a link it was opened on is still to be taken (`LINK`) (D25)
- a run picked elsewhere is marked and not gone to; records that arrive after one was cleared bring no mark back (D16)

**Pattern:**
- `dev/parity/bars.mjs:22-60` — a page with a view; here with a `Session` whose clock is set and which provides `['project', 'run']`

**Tests:**
- `the mark follows` (D16, D25) — in `dev/parity/marks.mjs`, in the page; `marks()` is the titles of `.wl-row.sel`, `settle()` two frames

```js
const [first, second] = itemsOf(await domain.feeds.read('work')).filter((i) => i.k === 'session')
session.selection.pick({ run: asRun(first) }); await settle()
check('picked elsewhere, it is marked', marks().join() === first.title)
session.selection.pick({ run: null }); await settle()
check('cleared, there is none', marks().length === 0)
const linked = await mountLinked([second.key]); await settle()
check('a link wins over an empty pick', linked.session.selection.context.run?.at === second.a)
```

- [ ] **Step 1: Write `dev/parity/marks.mjs`**, exit 1 where a check fails
- [ ] **Step 2: Run `npm --prefix dev run marks`, watch it fail** — the mark does not move
- [ ] **Step 3: React to what is picked in `app/views/worklist/draw.js`**
- [ ] **Step 4: Run `npm --prefix dev run marks`**, passing; then `mounts -- --only worklist`, `bars`, `node --test 'dev/*.test.mjs'`, `lint`, `format`, `types`
- [ ] **Step 5: Commit** — `monitor: the work list marks what is picked elsewhere`
