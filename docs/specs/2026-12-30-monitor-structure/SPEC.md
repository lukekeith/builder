# monitor-structure — spec
> lg · no ticket

## Idea

**Why.** The monitor works, but every new view or setting costs more than the last. An audit on 2026-12-30 found one
view defined in four places and checked in none, MobX used for a small part of the state, no component library,
views held in iframes that talk to the page through nine loose properties, and no automated check of any of it. This
gives the monitor the structure its owner uses elsewhere: observable stores, a component library that is only handed
what it draws, and one checked schema for views, panels, KPIs, presets and dashboards.

**What success looks like.** A person using the monitor notices nothing, except that it is no slower. Someone adding a
view writes one definition and one drawing in one folder, and gets its settings form, checks, docs and title bar from it.

**In your words.**
- "The patterns I like are mobx observable patterns with a component library" → D3, D4, D7
- "avoid duplicating code across the monitor" → D9
- "establish a solid schema for the way these panels and KPIs are configured and work" → D5, D6
- "without breaking anything or regressing. These should all be under the hood changes" → D1, D2, D13
- "ultimately I don't want iframes" → D3
- "only approved viz can be used on the real monitoring dashboards" → D11

**The concept.** Pages are thin. They make the stores and mount components. A panel mounts its view straight into the
page and hands it one `panel` object. Everything a view knows comes from that object, and everything it holds is
released when it is removed.

```mermaid
flowchart LR
  schema[schema: options · views · panels · KPIs] --> server[monitor: checks what is saved]
  schema --> stores
  server -- socket and API --> domain[domain stores]
  subgraph stores[root store]
    session[session: clock · timelines · selection]
    domain
    uistores[ui: dashboard · settings · catalog]
  end
  stores --> panel[the panel object] --> view[a view]
  ui[ui: component library] --> view
  ui --> pages[dashboard · catalog]
  uistores --> pages
```

**How it fits today.** The server in `monitor/` collects records into SQLite and serves JSON and a socket. The pages in
`mockups/` are plain modules. `lib/gridview.js` lays a dashboard out and puts each panel in an iframe of `view.html`,
which loads `scenes/<id>.js`; that script reads its settings from its own address and reaches the shared clock and
records through `window.parent`. `lib/scenes.js` lists the views and their options, `lib/panelform.js` makes a form of
them, and the pure rules (`timelines`, `ties`, `buckets`, `kpi` and others) are separate and tested. Those rules, the
collectors, the migrations and the feed descriptions are sound and stay as they are.

**Approaches considered.** *Chosen:* move piece by piece behind a comparison of the old pages with the new ones.
*Rejected:* a rewrite beside the old pages, since two versions would drift while both are in use; a framework with a
build step, since nothing found needs one and running with nothing to install is worth keeping; tidying the iframes
instead of removing them, since shared state is what they make hard.

## Apps

| App | In scope | What changes | Section |
|---|---|---|---|
| builder | ✅ | the monitor's pages, the shared schema, and the server's routes and queries; no skill, agent, command or plugin script | §builder |

**Sequencing:** the order in §builder · Phases. Each phase leaves everything working and passes the comparison in D1.

**Backward compatibility:** saved dashboards, panels and presets open unchanged. These addresses keep working: `/`,
`/d/<id>`, `/d/new`, `?design`, `?run=`, `/catalog#…` in every form it takes today, `/view.html?m=<id>` with its options,
`&embed`, `&widget` and `&sample`, and `/grid.html?g=<id>`. Browser-kept keys (`builder.*`, `builder-viz-grid:*`) keep their names.

**Blast radius:** everyone who runs the monitor. The plugin's skills and fleets do not read any of this code.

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
| D1 | How a regression is caught | A comparison tool (`dev/parity/`) runs the pinned commit and the code being changed on one machine, over the same invented records and frozen time, and compares pictures and behavior (§Testing). The pin is `185c05c` and never moves. Both run from throwaway copies of their trees, isolated as §Testing · Isolation says, and the tool refuses to open a page until the server has answered with the invented projects only. Rejected: pictures stored in git — they differ by machine and are easy to refresh without looking. | owner's rule; method auto (recommended) 2026-12-30 |
| D2 | What to do with a difference | A difference fails the phase. The only ones allowed are listed with a reason in `dev/parity/allowed.json`, and each must be one of D13's. A bug found in the old code is kept as it is and added to §Findings, unless D13 names it. Rejected: fixing bugs along the way — it hides regressions among fixes. | owner's rule; method auto (recommended) 2026-12-30 |
| D3 | Iframes | At the end no file under `app/` creates an iframe: panels, catalog, thumbnails and previews all mount views in the page. Until phase 6 a panel may be either kind, side by side. `/view.html` and `/grid.html` stay, as pages that mount views. Rejected: keeping them for isolation — same-origin frames give little of it (D8) and split the state. | owner 2026-12-30 |
| D4 | Stores | `makeAutoObservable` classes joined by composition, children under `session`, `domain` and `ui`. `domain` is one per page and record source (`mine` or `sample`), and what is kept from it, KPI figures included, is kept per source. `session` is one per host: a dashboard, a grid page, or a single view outside a dashboard (full page, thumbnail or catalog size), so those never play or pause each other. A dashboard's previews read its session and never write it. Derived values are getters, changes are actions, async work ends in an action. Components and views are handed stores or values and never import the root. Rejected: decorators and a base class — decorators need a build step, and the owner's newer code has dropped both. | owner's pattern; form auto (recommended) 2026-12-30 |
| D5 | Where the schema lives | `app/schema/`, plain ES modules with JSDoc types, imported by the pages and the server alike. Everything the server imports from the pages (`schema/`, `views/index.js`, each `view.js` and `docs.js`, `approved.js`, pure `lib/`) loads in Node with no DOM; a test imports it all. Rejected: a validation library — a runtime dependency for ten option types. | auto (recommended) 2026-12-30 |
| D6 | Settings that do not fit | Reading: a missing or bad value becomes what the view uses for it today, and nothing is written back. Writing: the server first reports a misfit in its log. From phase 7, `PATCH` and `POST /api/panels/:id` and the preset routes answer 400 with `{ error, fields: [{ key, why }] }`, only for a key whose value differs, compared as text, from the stored one and does not fit the view the panel will have. Never refused: unknown keys, a value whose `when` does not hold, `picks`, `memory`, `tags`, a view the server does not know, and anything on the dashboard routes, which only log. Unknown keys are kept. Rejected: checking the whole config on each save — one old value would then block a title change. | auto (recommended) 2026-12-30 |
| D7 | Component library | `app/ui/`, one folder per component with its `.js` and `.css`. Each exports a function taking an element and props and returning `{ el, set(props), dispose() }`. It imports only from `app/ui/`, `app/lib/` and `app/schema/`. CSS class names start with the component's name; variants are declared as a list and mapped to classes. Rejected: custom elements with shadow roots, which would cut views and components off from shared styles. | owner's pattern; form auto (recommended) 2026-12-30 |
| D8 | An error in a view | As today. An error while a view mounts shows its text in that panel, ends its loading ring and disposes it. An error in its frame loop stops that loop and is logged; one in a handler, reaction or record listener is logged. Every other panel carries on. `nothing on record` is a typed result, not an error text to match. Rejected: disposing on every error — that would blank a panel that keeps working today. | auto (recommended) 2026-12-30 |
| D9 | Copied helpers | One definition each for escaping, dates, times, durations, sums, clamping, periods, kinds, bands and colors, in `app/lib/` and `app/ui/tokens.css`. Where today's copies print different things, each distinct output is kept under a name that says what it is. Escaping always covers `& < > "` and `'`. Rejected: one format everywhere, which would change what is on screen. | auto (recommended) 2026-12-30 |
| D10 | Names | `mockups/` becomes `app/`, `scenes/` becomes `views/`, and code says "view". Saved view ids such as `28-tokens`, option keys, the `viz` column and API paths keep their names. Rejected: renaming what is saved — it risks dashboards for no gain. | auto (recommended) 2026-12-30 |
| D11 | Approval | `app/views/approved.js` holds the ids of the approved views and nothing else holds approval. The 17 approved today are carried over exactly. The server still refuses an unapproved view on a panel; Approve writes this file, and approving still reloads open pages in development. The server reads the file afresh, never through another module's cached import. Rejected: a flag inside each view's definition — it makes the tool edit code. | owner's rule; form auto (recommended) 2026-12-30 |
| D12 | The ten unapproved views | `26-focus` (Treemap) is converted like the approved ones and stays unapproved. The other nine (`01-orbit`, `04-constellation`, `05-skyline`, `08-sphere`, `09-tree`, `12-program`, `13-strata`, `14-blocks`, `15-lines`) are deleted with `lib/data.js`, `lib/kit.js`, their docs and the vendored Three.js, in one commit that can be reverted alone. They draw invented data and cannot be put on a dashboard. Rejected: converting them — nine views of work nobody uses. | auto (recommended) 2026-12-30 |
| D13 | Differences a user may see | Exactly these: the nine deleted views leave the catalog, and an address with no view, or a deleted one, opens `02-river`; the catalog gains a Components tab; loading rings may show for less time; the server's 400 (D6); file names printed in the catalog's code panel. Nothing else. Each has a changeset. | auto (recommended) 2026-12-30 |
| D14 | Development tools | ESLint, Prettier (width 120), TypeScript as a checker only, and Playwright, in `dev/package.json` with a lockfile. `dev/` is outside `monitor/`, whose every file the development server watches. Nothing outside `dev/` imports them, and running the monitor needs no install. Rejected: a root install — the root says it has none. | auto (recommended) 2026-12-30 |
| D15 | Speed | On the parity dashboard of ten panels (Master timeline, KPIs, Fleet run, Session run, Pipeline, Trends, Spend ridges, Token monitor, Work list, Agent timeline): time until no panel has `aria-busy`, over at least 15 alternating pairs after a warm-up, fails when the median ratio is over 1.10 and its 95% bootstrap interval is above 1. Memory is `JSHeapUsedSize` after a forced collection and five minutes open: at most 10% over the pin at each phase (one pair) and no higher at the end (five pairs). Rejected: a median of five loads — identical code differed by 13% that way. | auto (recommended) 2026-12-30 |
| D16 | Choices made in a title bar | They stay in the panel's `picks`, keyed by the control's name with the option's text as the value, put back on each mount, and they win over the option. Control names and option texts are therefore saved data and do not change; a test lists them all. Rejected: moving them into the config — it rewrites saved panels. | auto (recommended) 2026-12-30 |
| D17 | KPI tiles | They stay in the panel's `memory.kpis` in today's text form, with today's order: memory, then `?kpis`, then `?set`. `tiles` is a reader and writer of that text used by `memory` and `addressing`, not an option in the form. Rejected: an option — it moves saved tiles. | auto (recommended) 2026-12-30 |
| D18 | Remounting | Where a view reloads itself today (project, selection, a picked run, the clock settling in another fleet run, midnight, a changed picture shape) it is disposed and mounted again through `panel.restart()`, so scroll and zoom reset as they do now. New records of the same selection update in place. The dashboard page's own reloads (409, another tab's edit, a deleted panel, a typed size) stay reloads. Rejected: updating everything in place — it changes what a person sees kept or lost. | auto (recommended) 2026-12-30 |

## Contract

No contract between apps: one app. These are the internal interfaces every task codes against; they are settled in
phases 1 to 3 and changed after that only through a revision of this spec.

| Contract | Producer | Consumers | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| `schema/options.js` `read(options, raw, ctx)` · `check(options, raw, ctx)` | schema | views, panel settings, presets, server | — | an option list and stored or address values | typed values with every key · `[{ key, why }]` | never throws |
| `schema/view.js` `defineView(def)` | schema | every view, catalog, server | — | a view definition | the definition, frozen | throws at load on a malformed definition |
| the `panel` object | panel host | every view | — | — | below | D8 |
| `check(view, raw)` and `read(view, raw, ctx)` over both lists | schema | panel host, server | — | a view definition and values | as above | never throws |
| `PATCH` and `POST /api/panels/:id` | server | dashboard | none, as today | as today | as today | as today, plus D6 |
| `POST` and `PATCH /api/presets` | server | dashboard, catalog | own page | as today | as today | as today, plus D6 |

**Option:** `{ key, title, type, default, values?, of?, says?, min?, also?, section?, hint?, when?, names?, icons? }` with `type`
one of `choice` · `flag` · `number` · `amount` · `span` · `color` · `side` · `text` · `timelines` · `tiles`, and `note` for a
line of text that holds no value. `flag` reads and writes `on` and `off`. `also` accepts values the form does not offer
but addresses may hold today. `span` is `{ words, units, pattern, fallback }`, one per grammar in use. Values are saved in
today's form. `when` hides a setting in the form and never changes what is read.

**View definition** (`view.js`, no DOM): `{ id, n, title, question, scope, bare, latest, fit, bar, time, live, provides, feeds,
options, addressing, upgrade, memory, load }`. `load` is `() => import('./draw.js')`, whose `mount(panel)` draws. `upgrade(raw)`
turns old keys into new ones (the timeline's `overview`). `memory` is `{ read, write }`; today's shapes are kept, and a
version is written only when a shape changes.

**Addressing** is a typed list like the options and never shown in the form: `ahead` (06), `p` (10), `s` (11, 16), `ids` `kind`
`at` (22), `kind` (23, with those of 16 and 22), `ids` `fleet` `kind` `repeat` (24), `set` `kpis` (25), `overview` (18). `read` and `check`
cover both lists; any other key is `unknown`, which is not a misfit. The page's own flags are `m`, `embed`, `widget` and `sample`.

**The panel object:**

```js
{ id, view, title, preview,         // preview: draw, change nothing
  form,                             // 'page' (own header, player, links) · 'embed' (no links) · 'widget' (the view alone)
  options,                          // typed settings, frozen
  context, pinned, size,            // observable: project, fleet run, runs · held to one project · { w, h }, never scaled
  clock, timelines, selection,      // the session's; clock.shared is false outside a dashboard; selection.set(work)
  data,                             // open(feed, params, { while }) → { value, loading, error, dispose }; own copies; named writes
  memory,                           // { value, kept, save(next) }: kept is false where there is nowhere to keep it
  bar,                              // present, live; set({ controls, actions, tools, figures, scope, sample }) — data, never elements
  loading,                          // start() · done()
  el, layer,                        // where the view draws · where what may pass its edge is drawn
  draw(view),                       // another view drawn in this one's place, in the same panel (Run)
  settings, openSettings(),         // is there a settings button to press · press it
  restart(why), choose(key, value), // choose: a setting changed in the view, there after a restart; on its own page, in the address
  style(css), uid(name),            // its styles, once a page and held to its class · an element id of this panel's own
  point(event, of), focus(),        // the pointer in the view's own unscaled pixels · take the keyboard
  on(target, type, fn, options), keys(fn), react(fn), react(get, fn), frame(fn), next(fn), observe(el, fn), after(ms, fn), every(ms, fn),
  cleanup(fn), still(promise), gone } // all undone when the panel goes; still: a promise a view that has gone never hears
```

`mount` may return a promise, and the ring ends when it settles, or after 20 seconds as today. A host may `pause()` and
`resume()` a panel's frames. `mount` may be called again on a fresh element after a dispose, and two panels may show the same
view at once. A view with nothing on record to draw throws `Nothing` (`panel.js`); its text shows as any error's does.

## Schema & API changes

No schema change (established 2026-12-30). No migration is added; D6 and D10 keep what is saved as it is.

**Data plan:** nothing stored is rewritten. A copy of a database made by the pinned commit is opened by the final code
and by the pinned commit again afterwards, and both show the same dashboards.

## builder

### Layout at the end

```
app/
  schema/    options · view · panel · kpi · feeds · units
  lib/       the pure rules, as today, and one copy of each helper
  stores/    root · session/ (clock, timelines, selection) · domain/ (resource, feeds, dashboards, presets, kpis) · ui/ (dashboard, panel-settings, designer, catalog)
  ui/        tokens.css · primitive/ · layout/ · chart/
  views/     approved.js · index.js · <name>/ (view.js, draw.js, view.css, docs.js, view.test.mjs)
  pages/     dashboard · catalog · view · grid
monitor/     serve · routes · live · repo/ (queries) · feeds/ (one per feed) · collect/ · migrations/
dev/         tools and the comparison, never shipped code
```

### Rules, each checked in CI once its phase is done

- `ui/` imports nothing from `stores/`, `views/` or `pages/`. A view imports nothing from another view, except Run, which mounts Fleet run and Session run.
- `fetch`, `WebSocket`, `EventSource` and `sendBeacon` appear only in `stores/domain/`, and in the development-only `hot.js`. `location` appears only in `pages/` and `stores/ui/`.
- A view has no module-level `let` and no top-level `await`, and listens only through `panel.on`.
- A view's CSS selectors all start with its own class. Element ids inside a view are unique per panel.
- Colors are written only in `ui/tokens.css`, `lib/palette.js` and the stored values themselves.
- Once formatted, no line is over 120 characters and no file over 800 lines, except vendored code, text data and SQL.

### Phases

0. **Safety net.** `dev/` with the tools of D14 and the comparison of D1, shown to catch a planted change of one color, one label and one drag, and to find the pin equal to itself. CI runs the `mockups` tests, and in a job of its own lint and the behavior half; that job reads the whole history, which holds the pin. Type errors are reported, not failed.
1. **Shared pieces.** `schema/units.js`, helpers and tokens (D9), in views and libraries alike. Nothing kept imports `lib/kit.js`. The nine views of D12 go.
2. **Schema.** Options, addressing, view definitions, panels with `picks` and `memory`, dashboards and presets. Every view reads its settings through `read()`. Approval gets its own file. The server reports misfits. Starters and every docs example pass `check()` in a test.
3. **Panel object.** `flat.js` first, then every view becomes `mount(panel)`, run by a host inside `view.html`, still in its iframe. `panel.restart()` replaces every `location` navigation in a view. Title bars are told by data; the `MutationObserver` that copies buttons goes. View styles are scoped and ids made unique. No view reads `frameElement` or `window.parent`.
4. **Stores.** `lib/store.js` and `lib/api.js` become the session and domain stores; views react to new records.
5. **Component library.** The parts in use move into `ui/`, then buttons, fields, menus, dialogs, tabs and chart parts (canvas sizing, axes, tags, legends, sparklines). The dashboard page, panel settings, designer, KPI editor and catalog are rebuilt from them, one commit each. The catalog gains its Components tab, with every component in every state.
6. **Views into the page.** The panel host mounts views directly, one at a time: 29, 26, 27, 28, 24, 21, 02, 10, 19, 06, 20, 18, 22, 16, 23, 11, 25, 17. A view over the size rule is split when its turn comes. Then grid page, thumbnails, previews and the catalog. Then the iframe path is deleted.
7. **KPIs and server.** One KPI registry: id, group, title, unit, polarity, description, `source` (`kpis`, `now` or `waits`), topics and how it is compared; a test fails when one has no figure, with commits and lasting code supplied. The tiles editor and the two charts share parsers and form controls; no setting is added and both meanings of target stay. Routes become a table, and queries move to `repo/` and `feeds/`. Misfits are refused (D6).
8. **Names and rules.** Folders are renamed (D10), with `package.json`, imports in `monitor/`, `hot.js`, CI, tests and printed paths, and code is formatted, each in a commit that changes nothing else. All rules above and the type-check now fail CI. `.claude/builder.md` names the new paths, `mockups/data/dashboard.json` is still read once if present, and `app/README.md` says how to add a view, a component and a KPI.

Paths in phases 0 to 7 are the same tree under `mockups/`.

### Things an iframe does today that must not be lost

- **Keys.** Arrow keys and space act on a panel only while it has focus, and a key pressed in a panel never reaches the page. Typing in a field never moves the clock.
- **Styles.** The base text, colors and variables of `kit.css`, which differ from the dashboard page's, are set on each panel's element. Rules for shared names (`.side`, `.chart`, `.views`, `.flat`, `.tip`) stay inside the view that wrote them.
- **Stacking.** Each panel is its own stacking context, below its loading cover.
- **Scale.** In a scaled preview, thumbnail or size, pointers and measures are in unscaled pixels.
- **Focus and blur.** Menus and open lists that close when focus moves between frames still close.
- **Size.** `innerWidth`, `innerHeight` and media queries become the panel's own size and container queries.
- **Tooltips and menus** that extend past a panel's edge today still do, above other panels and on screen. Those of 26, 28 and 29 stay clamped to the panel.
- **Mounting ten views** does not hold the page up: each mounts in a turn of its own.
- **Drags** that leave the panel or the window end cleanly.
- **Background tabs.** Work held back while hidden catches up on return.
- **Development.** Saving a file in a view's folder replaces only the panels showing that view, keeping the clock and selection. The development server gives each save a new path prefix (`/views@<n>/…`) so its own modules are fetched again and shared ones are not.

## Testing

**Existing tests.** All 232 keep passing. A test may move with its module. Expectations change only in `approval.test.mjs`,
`docs.test.mjs` and `catalog/state.test.mjs`, for D11, D12 and `read()` replacing keys found in a view's text.

**Isolation.** A comparison run must never read the owner's records. Both trees are copied (`git archive` for the pin) into
an ignored work folder outside the system's temporary folders. The database is seeded once by the pin's `sampleDb` and
copied to each side. Each server starts from an environment built from nothing: its own `HOME` and `CLAUDE_CONFIG_DIR`, a fixed
time zone, no global or system git config, `GIT_CEILING_DIRECTORIES` at the work folder, and Node's `--permission` with
reading and writing allowed only there. A preload fixes `Date`, `randomUUID`, host and home names, and makes starting a
process fail except `git` in the records tests. Port 4517 is refused, a busy port is an error, and a server is stopped only
by its own handle. In the page, the clock, `performance.now`, `Math.random` (constant in a tab, different between tabs) and CSS
animations are set from outside.

**Pictures.** Every view that stays, with each of its docs examples and its default, at 1200×700, 480×320 and 1600×120 or
its own `fit` where that is narrower. Also the starters as whole dashboards and as `/grid.html`, the settings dialog's two
screens, the KPI editor, the designer, a draft dashboard and the catalog's three modes. A pixel differs when its brightness
is off by more than 8 of 255; a picture fails when any 64×64 tile has more than 40 such pixels, a number set by running the
pin against itself.

**Behavior.** One script runs on old and new through an adapter for each (`dev/parity/adapters/`: panel, view, bar, line, dialog,
overlay, text, saved) and compares what is on screen, the address and what was saved. Records tests write invented
transcripts and fleet files for the collectors to read. The full list of what must survive is in `CAPABILITIES.md` beside this
spec; every line of it is a step in the script, a test, or marked for the walk. In outline:

- clock: play, pause, skip, speeds, scrub, Live, reset; each timeline's click, drag, zoom, window drag, stretch and handle cursor
- selection: pick a fleet run, a session, several; open a `?run=` link; a new fleet starting takes the dashboard to it
- records: a run starts, progresses and lands while the page is open; the socket drops and returns; an hour passes; midnight passes; the project changes and changes back
- dashboards: make, abandon and keep a draft; rename, reorder, duplicate, delete; resize lines and tied lines; edit in two tabs at once
- panels: every option of every view set and cleared; presets made, edited, applied and deleted; pin; title bar top, bottom and none
- KPIs: add, move, edit, cancel, target, polarity, colors; Open waits, opened and ignored
- catalog: filter, arrow through presets, player, sizes, approve and unapprove against a copy of the file

**New tests.** Every option type; every view's definition; mount, dispose and mount again for every view, leaving no
listener, timer, reaction or frame callback behind; a view that throws in each of D8's places; stores without a page.

**Speed.** D15, at the end of every phase. At the end: load ×0.942 (0.887–0.971), 274 → 255 ms over 15 pairs; memory ×0.446–0.450, 19.9 → 8.9 MB in
each of five pairs.

**The end-to-end walk.** On a monitor of its own with invented records: open a starter, pick work, scrub, zoom, reset,
change a panel's view and settings, apply a preset, edit a KPI, open a second tab, then leave the page open for an hour
while records arrive. The project, timeline windows and newest runs are still right, and the console shows no errors.

**For a person to check.** Open your own dashboards: they look as they did. Leave one open overnight. Drag, zoom and
reset the timelines. Open the catalog, try a preset, and look through the Components tab.

## Out of scope

- New views, KPIs or settings, and any change of look.
- A framework, a build step or a runtime dependency.
- The collectors, the migrations and what is stored.
- The plugin: skills, agents, commands and `scripts/`.
- The catalog's shared player for every view, and a smaller fleet launch log. Both are separate requests.

## Findings & risks

| # | Finding | Resolution |
|---|---|---|
| F1 | A dashboard left open lost its project ("all projects") and the 12-hour window on its 30-day timeline. | Found, reproduced and fixed before the pin. When a fleet started, views 11 and 16 loaded again at a relative address, which the browser read from the dashboard's page: a whole dashboard opened in the panel and wrote its own project, picks and timelines to the page's store. Views now name their own page in full, and only a view shares the store of the page around it (`lib/address.js`). Two scenarios in `dev/parity/behavior/records.mjs` watch for it; with no iframes the cause is gone altogether. Outcome: a real hour open with 120 fleets started one after another (`dev/parity/hour.mjs`) — on the project at work, its timeline's window kept, the last run in the list, no error the old page did not have; 24.5 MB before, 11.4 MB now. |
| F2 | The fix that lets timelines take in new records had to be on `main` before the pin. | Done: `8ea0c13`, which the pin has. |
| F3 | Views share the page's memory and styles once they are mounted in it, so a leak or a loose selector reaches further than before. | The dispose test, the CSS rule and D15. |
| F4 | Several SVG views use fixed element ids for gradients and the playhead. Two in one page would clash. | The unique-id rule, checked with every view mounted twice. |
| F5 | The approval tool edits the list of views as text, and the development server re-reads one file while its imports stay cached. | Phase 2 moves approval to its own file (D11) before the list changes shape, and reads each changed definition afresh. |
| F6 | The owner's running monitor watches the main checkout and applies migrations at once. | All work is in a separate worktree, on its own port and `CLAUDE_CONFIG_DIR`; no migration is added. |
| F7 | Formatting rewrites most lines and would clash with other open work. | Each view is formatted in a commit of its own when its turn comes in phase 6, the rest in phase 8, all listed in `.git-blame-ignore-revs`. |
| F8 | Existing bug, kept: duplicating a dashboard gives its panels new ids while a timeline's hidden windows keep the old ones, so they show again in the copy. | Not fixed here; reported to the owner. |
| F9 | CSS animation timing, socket timing and text drawing differ between runs or machines. | Both sides always run on one machine, and the script waits for a state, never a time. |
| F10 | Commit and lasting-code figures are empty without git. | Compared through `&sample`, which has invented ones. |
| F11 | A view on a page of its own puts the run chosen in its dropdown in the address in place of the last, where it used to add a step to the browser's history. | Kept: one page keeps one address. Reported to the owner. |
| F12 | A tooltip that broke in the move off iframes showed that no comparison rested the pointer on a view. | A scenario now rests it in three places on every approved view. |
| F13 | The view definition was to hold `feeds`, `time` and `memory` as well. Nothing would have read them: a view's docs name its feeds, and are tested; `latest` and `live` say how it keeps time; each view reads its own memory. | Left out. |
| F14 | A line of 120 characters cannot hold some markup, paths and sentences written as one string. | Lint lets strings, templates and regular expressions run over; everything else is held to it. |
| F15 | The words a title bar offers are made as a view is drawn, so no list in the code has them. | `dev/parity/bars.mjs` draws every view in each of its settings and holds what it offers to `bars.json` (D16). |

## Plan

The plan, task by task: `docs/specs/2026-12-30-monitor-structure/PLAN.md`. Its phases are numbered from 1.

- Phase 1 · Task 1 · Development tools and the isolated server
- Phase 1 · Task 2 · Pictures compared
- Phase 1 · Task 3 · Behavior compared
- Phase 1 · Task 4 · Shown to catch mistakes, timed, and in CI
- Phase 2 · Task 5 · One copy of each helper
- Phase 2 · Task 6 · Tokens, and the nine views gone
- Phase 3 · Task 7 · Options and addressing
- Phase 3 · Task 8 · Definitions, panels and approval
- Phase 3 · Task 9 · Views and the server use the schema
- Phase 4 · Task 10 · The panel object and its host
- Phase 4 · Task 11 · flat.js and the ten views on it
- Phase 4 · Task 12 · The other eight views
- Phase 5 · Task 13 · Domain stores
- Phase 5 · Task 14 · Session and page stores
- Phase 6 · Task 15 · Primitive components
- Phase 6 · Task 16 · Layout and chart components
- Phase 6 · Task 17 · Dashboard page rebuilt
- Phase 6 · Task 18 · Catalog rebuilt, with its Components tab
- Phase 7 · Task 19 · The page hosts views directly
- Phase 7 · Task 20 · Eighteen views moved, one commit each
- Phase 7 · Task 21 · Grid page, previews and catalog; iframes gone
- Phase 8 · Task 22 · One KPI registry
- Phase 8 · Task 23 · Routes, queries, and misfits refused
- Phase 9 · Task 24 · Folders renamed
- Phase 9 · Task 25 · Rules enforced, and how to add things
- Phase 9 · Task 26 · The end-to-end hour
