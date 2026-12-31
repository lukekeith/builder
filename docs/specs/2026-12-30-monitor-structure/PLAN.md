# monitor-structure — implementation plan

> Built in one session on `feature/structure` (`build: here`), one task at a time, one or more commits each.
> Phases here are numbered from 1; the spec's are numbered from 0.

**Goal:** give the monitor observable stores, a component library and one checked schema, with no iframes and nothing a user would notice.

**Architecture:** the old code is compared with the new after every change, on invented records. Pieces move behind the interfaces of SPEC §Contract, old and new side by side, and the old path is deleted once nothing uses it.

**Tech Stack:** plain ES modules, MobX (vendored), SQLite through Node 22, `node --test`; Playwright, ESLint, Prettier and TypeScript in `dev/` only.

**Spec:** `docs/specs/2026-12-30-monitor-structure/SPEC.md`, with `docs/specs/2026-12-30-monitor-structure/CAPABILITIES.md`. The audit's code maps are in the workspace (`audit-views.md`, `audit-schema.md`, `audit-pages.md`).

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
- Each phase closes only when pictures, behavior and speed match the pin.

## Phases

| Phase | App | Tasks | Goal |
|---|---|---|---|
| 1 | builder | 1–4 | The comparison exists and is shown to catch mistakes |
| 2 | builder | 5–6 | One copy of each helper; the nine views are gone |
| 3 | builder | 7–9 | Settings, views and approval have one checked schema |
| 4 | builder | 10–12 | Every view mounts from a panel object, still in its frame |
| 5 | builder | 13–14 | Records and session live in stores |
| 6 | builder | 15–18 | Pages are built from a component library |
| 7 | builder | 19–21 | No iframes |
| 8 | builder | 22–23 | One KPI registry; the server checks what it saves |
| 9 | builder | 24–26 | Final names; every rule in CI |

---

### Task 1: Development tools and the isolated server
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D1, D14

**Files:**
- Create: `dev/package.json`, `dev/package-lock.json` — Playwright, ESLint, Prettier, TypeScript
- Create: `dev/parity/trees.mjs` — copies the pin and the working tree into `.builder/parity/`
- Create: `dev/parity/preload.mjs` — fixes time, ids, names and blocks processes
- Create: `dev/parity/serve.mjs` — seeds once and starts one side
- Test: `dev/parity/serve.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `trees` — takes a side, returns its folder; `start` — takes a side and options, returns `{ url, tick, stop }`; `env` — returns the environment a side gets, built from nothing

**Behaviour:**
- a side reads and writes only inside `.builder/parity/`; anything else is refused by Node itself (D1)
- port 4517 is refused and a busy port is an error (D1)
- `start` throws unless `/api/projects` holds only the invented projects (D1)
- the seed is made once by the pin and copied to each side (D1)

**Tests:**
- `a side shows only the invented records` — the isolation check itself

```js
assert.deepEqual(names(await get(side, '/api/projects')).sort(), ['billing', 'blog', 'docs', 'mobile', 'shop'])
```

- `a side cannot read outside its folder` — Node refuses, whatever the code asks for

```js
assert.equal(await probe(side, `readFileSync(${JSON.stringify(outside)})`), 'ERR_ACCESS_DENIED')
```

- `two seeds are the same` — time and ids are fixed

```js
assert.equal(hash(await seed()), hash(await seed()))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 2: Pictures compared
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D1, D2

**Files:**
- Create: `dev/parity/page.mjs` — a browser page with its clock, randomness and animations set
- Create: `dev/parity/diff.mjs` — two pictures, tile by tile
- Create: `dev/parity/pictures.mjs` — every picture the spec lists
- Create: `dev/parity/allowed.json` — the differences of D13
- Test: `dev/parity/diff.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `diff` — takes two pictures, returns the worst tile and its count; `shots` — returns the list of pictures, each `{ name, path, size }`

**Behaviour:**
- a pixel differs when its brightness is off by more than 8 of 255; a tile fails over 40 (D1)
- the pin compared with itself passes every picture (D1)
- a difference is allowed only when its picture is in `allowed.json` with a D13 reason (D2)

**Tests:**
- `a changed label is found` — small and local

```js
assert.ok(diff(plain, withOneWordChanged).worst > 40)
```

- `faint noise is not a difference` — levels under 8

```js
assert.equal(diff(plain, nudgedBy(5)).worst, 0)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 3: Behavior compared
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D1, D2, D16

**Files:**
- Create: `dev/parity/adapters/pin.mjs`, `dev/parity/adapters/next.mjs`
- Create: `dev/parity/behavior/*.mjs` — one file per area of `CAPABILITIES.md`
- Modify: `docs/specs/2026-12-30-monitor-structure/CAPABILITIES.md` — the Check column

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `adapter` — `{ panel, view, bar, line, tab, dialog, overlay, text, saved }`; `steps` — a list of `{ name, run, read }`

**Behaviour:**
- each step reads the same facts on both sides: text on screen, address, what was saved with ids replaced by position (D1)
- every row of `CAPABILITIES.md` ends as script, test or walk (D2)
- a step waits for a state, never a time (D1)

**Tests:**
- `the pin behaves like itself` — no false alarm

```js
assert.deepEqual(await run('pin'), await run('pin'))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 4: Shown to catch mistakes, timed, and in CI
App: builder
Phase: 1
Recipe: test-driven-development
Decisions: D1, D14, D15

**Files:**
- Create: `dev/parity/planted.mjs` — a color, a label and a drag changed in a copy
- Create: `dev/parity/speed.mjs`
- Create: `dev/eslint.config.mjs`, `dev/tsconfig.json`
- Modify: `.github/workflows/test.yml` — the mockups tests, and a job for lint and behavior

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `npm run parity` in `dev/` — runs pictures, behavior and speed, and exits non-zero on a difference

**Behaviour:**
- each of the three planted changes fails the comparison, and by name (D1)
- load time is judged by paired ratio with its interval, memory after a forced collection (D15)
- type errors are printed and do not fail (D14)

**Tests:**
- `each planted change is caught` — a net with no hole where it matters

```js
for (const p of planted) assert.notEqual((await compare(p)).failed.length, 0, p.name)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 5: One copy of each helper
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D9

**Files:**
- Create: `mockups/schema/units.js` — periods, kinds, bands, seconds in each
- Create: `mockups/lib/text.js` — escaping, dates, clocks, durations
- Create: `mockups/lib/num.js` — sums, clamping, steps
- Modify: every view and library that keeps a copy
- Test: `mockups/lib/text.test.mjs`, `mockups/lib/num.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `esc`; one named function for each distinct output of `clock`, `date` and `dur` in use today

**Behaviour:**
- every distinct output in use is kept under its own name (D9)
- `esc` covers & < > double and single quotes (D9)
- no view defines a helper that `lib/` has (D9)

**Tests:**
- `esc covers both quotes` — the four variants became one

```js
assert.equal(esc(`<a b="c" d='e'>&`), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;')
```

- `each format prints what its view printed` — a table of value, name and today's output

```js
for (const [fn, value, was] of KEPT) assert.equal(text[fn](value), was)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 6: Tokens, and the nine views gone
App: builder
Phase: 2
Recipe: test-driven-development
Decisions: D9, D12, D13

**Files:**
- Create: `mockups/ui/tokens.css`, `mockups/lib/colors.js`
- Delete: the nine views of D12, their docs, `mockups/lib/kit.js`, `mockups/lib/data.js`, `mockups/vendor/three.module.js`, `mockups/vendor/addons/`, `mockups/vendor/LICENSE`
- Modify: `mockups/view.html`, `mockups/lib/catalog/state.js` — what opens by default
- Test: `mockups/lib/catalog/state.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `C` — the shared colors, from `mockups/lib/colors.js`

**Behaviour:**
- the deletion is one commit that can be reverted alone (D12)
- an address with no view, or a deleted one, opens `02-river` (D13)

**Tests:**
- `a deleted view opens the default` — old links land somewhere real

```js
assert.equal(read('#01-orbit').id, '02-river')
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 7: Options and addressing
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D5, D6, D16, D17

**Files:**
- Create: `mockups/schema/options.js`
- Test: `mockups/schema/options.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `read` — takes a view, raw values and context, returns typed values; `check` — returns a list of `{ key, why }`; `text` — a typed value back to today's form

**Behaviour:**
- a bad or missing value becomes what the view uses today (D6)
- an unknown key is reported as unknown and is not a misfit (D6)
- each span grammar accepts exactly what its view accepts today (D6)
- `tiles` reads and writes today's text (D17)

**Tests:**
- `every value read today reads the same` — a table made from the old parsers before they go

```js
for (const { view, key, raw, was } of OLD) assert.deepEqual(read(VIEWS[view], { [key]: raw })[key], was)
```

- `read never throws` — anything can be in an address

```js
for (const raw of NONSENSE) assert.doesNotThrow(() => read(view, raw))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 8: Definitions, panels and approval
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D5, D11, D16

**Files:**
- Create: `mockups/schema/view.js`, `mockups/schema/panel.js`, `mockups/scenes/<id>/view.js` for each view, `mockups/scenes/index.js`, `mockups/scenes/approved.js`
- Modify: `mockups/lib/scenes.js` — built from the definitions until phase 9
- Modify: `monitor/approval.mjs`, `monitor/serve.mjs`
- Test: `mockups/schema/view.test.mjs`, `monitor/approval.test.mjs`, `monitor/docs.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `defineView`; `VIEWS` — by id; `approved` — a list of ids

**Behaviour:**
- all of it loads in Node with no DOM (D5)
- the 17 approved ids are exactly today's (D11)
- control names and option texts are listed and do not change (D16)

**Tests:**
- `every definition loads in Node` — the server imports them

```js
assert.equal(Object.keys((await import('../scenes/index.js')).VIEWS).length, 18)
```

- `approval is carried over exactly` — the owner's alone to change

```js
assert.deepEqual([...approved].sort(), SEVENTEEN)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 9: Views and the server use the schema
App: builder
Phase: 3
Recipe: test-driven-development
Decisions: D6

**Files:**
- Modify: every view — settings come from `read()`
- Modify: `monitor/api.mjs`, `monitor/dashboards.mjs`, `monitor/presets.mjs` — a misfit is logged
- Test: `mockups/schema/shipped.test.mjs`, `monitor/api.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- starters and docs examples all pass `check()` (D6)
- a misfit is logged and saved as before (D6)

**Tests:**
- `everything shipped fits` — examples become presets

```js
for (const { view, config } of SHIPPED) assert.deepEqual(check(view, config), [])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 10: The panel object and its host
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D3, D8, D16, D18

**Files:**
- Create: `mockups/lib/panel.js` — makes the object and undoes it
- Modify: `mockups/view.html` — a host for one panel
- Test: `mockups/lib/panel.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `makePanel` — takes a view, a host and values, returns `{ panel, mount, dispose }`

**Behaviour:**
- everything added through the panel is undone by `dispose` (D3)
- `restart` disposes and mounts again on a fresh element (D18)
- a mount error shows its text and ends the ring; later errors are logged (D8)

**Tests:**
- `dispose leaves nothing behind` — listeners, timers, reactions, frames and observers are counted

```js
const before = counts(); const p = makePanel(view, host); await p.mount(); p.dispose(); assert.deepEqual(counts(), before)
```

- `one view failing leaves the others` — what an iframe gave

```js
await Promise.all([bad.mount(), good.mount()]); assert.ok(good.panel.el.children.length)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 11: flat.js and the ten views on it
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D3, D16, D18

**Files:**
- Modify: `mockups/lib/flat.js`, `mockups/lib/titlebar.js`
- Modify: views 02, 06, 10, 11, 16, 17, 18, 19, 20, 22 — `mount(panel)`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `page` — takes a panel and options, returns the drawing helpers it returns today

**Behaviour:**
- no `location` navigation, `frameElement`, `window.parent`, module-level `let` or top-level `await` in these views (D3)
- styles start with the view's own class, and ids are unique per panel (D3)
- the title bar is told its controls as data (D16)

**Tests:**
- `two of the same view share a page` — ids, styles and state

```js
for (const v of FLAT) assert.deepEqual(await twice(v), await once(v))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 12: The other eight views
App: builder
Phase: 4
Recipe: test-driven-development
Decisions: D3, D17, D18

**Files:**
- Modify: views 21, 23, 24, 25, 26, 27, 28, 29; `mockups/lib/kpiedit.js`, `mockups/lib/waits.js`, `mockups/lib/layer.js`, `mockups/lib/hovertip.js`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- Run mounts Fleet run or Session run as a child and falls back on the typed `nothing on record` (D8)
- KPI tiles keep their order: memory, `?kpis`, `?set` (D17)

**Tests:**
- `every view mounts, goes and mounts again` — no view holds on

```js
for (const v of ALL) await mountTwice(v)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 13: Domain stores
App: builder
Phase: 5
Recipe: test-driven-development
Decisions: D4

**Files:**
- Create: `mockups/stores/domain/` — resource, feeds, dashboards, presets, kpis, waits
- Modify: `mockups/lib/api.js` — hands over to them
- Test: `mockups/stores/domain/*.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `Resource` — `{ value, loading, error, load, stale }`; `Feeds` — `open(feed, params, { while })`

**Behaviour:**
- kept per record source (D4)
- one request however many panels ask for the same thing (D4)
- only these files use `fetch`, `WebSocket`, `EventSource` or `sendBeacon` (D4)

**Tests:**
- `two askers, one request` — shared, with copies of their own

```js
const [a, b] = [feeds.open('work'), feeds.open('work')]; await settled(); assert.equal(asked.length, 1); assert.notEqual(a.value, b.value)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 14: Session and page stores
App: builder
Phase: 5
Recipe: test-driven-development
Decisions: D4, D18

**Files:**
- Create: `mockups/stores/session/` — clock, timelines, selection; `mockups/stores/ui/`; `mockups/stores/root.js`
- Modify: `mockups/lib/store.js`
- Test: `mockups/stores/session/*.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `Session` — `{ clock, timelines, selection, shared }`; `root` — takes a page and record source, returns `{ session, domain, ui }`

**Behaviour:**
- one session per host (D4)
- the project changing remounts a view as today; new records do not (D18)

**Tests:**
- `two hosts do not share a clock` — thumbnails play alone

```js
one.clock.play(); assert.equal(two.clock.playing, false)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 15: Primitive components
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D7, D9

**Files:**
- Create: `mockups/ui/primitive/` — button, field, menu, select, swatch, side, tabs, tip, badge, each with its `.js` and `.css`
- Test: `mockups/ui/primitive/*.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: each a function of an element and props, returning `{ el, set, dispose }`

**Behaviour:**
- imports only `ui/`, `lib/` and `schema/` (D7)
- variants are a list mapped to classes (D7)

**Tests:**
- `a component imports nothing above it` — the layers hold

```js
assert.deepEqual(importsOutside('ui', ['ui', 'lib', 'schema']), [])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 16: Layout and chart components
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D7

**Files:**
- Create: `mockups/ui/layout/` — dialog, title bar, scroll view, panel frame, split; `mockups/ui/chart/` — canvas, axis, tag, legend, sparkline
- Modify: the views that carry their own copies

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `canvas` — sizes to its box in device pixels and says when it changed

**Behaviour:**
- a view with its own copy of one of these uses the shared one (D9)

**Tests:**
- `the canvas follows its box` — one place for the ratio

```js
box.resize(300, 100); assert.deepEqual([c.width, c.height], [600, 200])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 17: Dashboard page rebuilt
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D7, D13

**Files:**
- Modify: `mockups/lib/dashboard.js` into `mockups/pages/dashboard/`, one commit each for the bar, tabs, panel settings, presets, designer and KPI editor

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- every row C1 to C16, C19 and C20 of `CAPABILITIES.md` still passes (D13)

**Tests:**
- `the dashboard behaves as it did` — the behavior half, per commit

```js
assert.deepEqual(await run('next', 'dashboard'), await run('pin', 'dashboard'))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 18: Catalog rebuilt, with its Components tab
App: builder
Phase: 6
Recipe: test-driven-development
Decisions: D7, D13

**Files:**
- Modify: `mockups/lib/catalog/` into `mockups/pages/catalog/`
- Create: `mockups/ui/showcase.js` — every component in every state

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `SHOWCASE` — component name to its list of states

**Behaviour:**
- every component has an entry (D7)
- rows C21 to C24 still pass (D13)

**Tests:**
- `no component is missing from the tab` — the list cannot fall behind

```js
assert.deepEqual(Object.keys(SHOWCASE).sort(), componentFolders().sort())
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 19: The page hosts views directly
App: builder
Phase: 7
Recipe: test-driven-development
Decisions: D3, D8, D18

**Files:**
- Modify: `mockups/lib/gridview.js` — a panel is a frame or a mount, by a list
- Modify: `mockups/lib/hot.js` — a saved view is mounted again in place
- Test: `mockups/lib/panel.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `IN_PAGE` — the ids mounted directly, empty at first

**Behaviour:**
- keys, focus, stacking and base styles are the panel's own (D3)
- ten panels mount in turns of their own (D15)

**Tests:**
- `a key in a panel stays there` — arrows do not also change the page

```js
press(panel.el, 'ArrowDown'); assert.equal(heardByPage.length, 0)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 20: Eighteen views moved, one commit each
App: builder
Phase: 7
Recipe: test-driven-development
Decisions: D3, D15

**Files:**
- Modify: `IN_PAGE`, then each view in the order of SPEC §Phases 6, split and formatted when its turn comes
- Modify: `.git-blame-ignore-revs` — each formatting commit

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- after each view its pictures and behavior match (D2)
- every pair of views and all components share a page without changing each other (D3)

**Tests:**
- `all views at once` — names and styles do not leak

```js
assert.deepEqual(await together(ALL), await apart(ALL))
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 21: Grid page, previews and catalog; iframes gone
App: builder
Phase: 7
Recipe: test-driven-development
Decisions: D3

**Files:**
- Modify: `mockups/grid.html`, `mockups/lib/preview.js`, `mockups/pages/catalog/`
- Delete: the frame path in `mockups/lib/gridview.js`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- no file creates an iframe (D3)

**Tests:**
- `no iframe is left` — the rule, checked

```js
assert.deepEqual(filesWith(/iframe|frameElement|contentWindow/), [])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 22: One KPI registry
App: builder
Phase: 8
Recipe: test-driven-development
Decisions: D17

**Files:**
- Create: `mockups/schema/kpi.js`
- Modify: `mockups/lib/kpi-sample.js`, `mockups/lib/kpi-real.js`, `monitor/kpis.mjs`
- Test: `monitor/kpis.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `KPIS` — by id, with the fields of SPEC §Phases 7

**Behaviour:**
- every KPI has a figure from its source (D17)
- no setting is added and both meanings of target stay (D13)

**Tests:**
- `every KPI has a figure` — commits and lasting code supplied

```js
for (const k of KPIS) assert.notEqual(figures[k.id], undefined, k.id)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 23: Routes, queries, and misfits refused
App: builder
Phase: 8
Recipe: test-driven-development
Decisions: D5, D6

**Files:**
- Create: `monitor/routes.mjs`, `monitor/repo/`, `monitor/feeds/`
- Modify: `monitor/api.mjs`, `monitor/dashboards.mjs`, `monitor/presets.mjs`
- Test: `monitor/api.test.mjs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: `ROUTES` — a list of `{ method, path, own, run }`

**Behaviour:**
- every answer is what the pin answers (D2)
- only a changed value that does not fit is refused (D6)

**Tests:**
- `an old bad value does not block a title` — the dialog sends everything

```js
assert.equal((await patch(id, { title: 'New', config: storedWithOneBadValue })).status, 200)
```

- `a new bad value is refused with its field` — the reason is said

```js
assert.deepEqual((await patch(id, { config: { ...ok, span: 'nonsense' } })).body.fields.map((f) => f.key), ['span'])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 24: Folders renamed
App: builder
Phase: 9
Recipe: test-driven-development
Decisions: D10

**Files:**
- Rename: `mockups/` to `app/`, `scenes/` to `views/`
- Modify: every import, CI, `.claude/builder.md`, printed paths

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- saved ids, option keys, columns and API paths keep their names (D10)
- the commit changes nothing else (D10)

**Tests:**
- `nothing names the old folder` — apart from the one kept file

```js
assert.deepEqual(filesNaming('mockups/'), ['monitor/serve.mjs'])
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 25: Rules enforced, and how to add things
App: builder
Phase: 9
Recipe: test-driven-development
Decisions: D10, D14

**Files:**
- Create: `dev/rules.test.mjs`, `app/README.md`
- Modify: `.github/workflows/test.yml`, `.git-blame-ignore-revs`

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- every rule in SPEC §Rules fails CI when broken (D14)
- type errors fail CI (D14)

**Tests:**
- `each rule catches a planted break` — a rule that never fails is no rule

```js
for (const r of RULES) assert.notEqual(r.check(r.broken).length, 0, r.name)
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**

### Task 26: The end-to-end hour
App: builder
Phase: 9
Recipe: test-driven-development
Decisions: D13, D15

**Files:**
- Modify: `docs/specs/2026-12-30-monitor-structure/SPEC.md` — F1's outcome and the final speed figures

**Interfaces:**
- Consumes: what earlier tasks produce, and SPEC §Contract
- Produces: nothing new

**Behaviour:**
- the page stays right for an hour while records arrive (D13)
- load and memory are no higher than the pin (D15)

**Tests:**
- `an hour later` — project, windows and newest runs

```js
assert.deepEqual(await after('1h'), { project: 'docs', windows: before.windows, newest: written.at(-1) })
```

- [ ] **Step 1: Write the listed tests and watch them fail**
- [ ] **Step 2: Implement to the Behaviour, and watch them pass**
- [ ] **Step 3: Run the comparison for what changed**
- [ ] **Step 4: Commit**
