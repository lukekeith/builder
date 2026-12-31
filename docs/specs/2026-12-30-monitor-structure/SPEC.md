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
`/d/<id>`, `/d/new`, `?design`, `?run=`, `/catalog#…` in every form it takes today, and `/view.html?m=<id>` with its
options.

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
| D1 | How a regression is caught | A comparison tool (`monitor/dev/parity/`) runs the code at a pinned commit and the code being changed on the same machine, over the same invented records and frozen time, and compares pictures and behavior (§Testing). The pin is the `main` commit the build starts from and never moves. Rejected: pictures stored in git — they differ by machine and are easy to refresh without looking. | owner's rule; method auto (recommended) 2026-12-30 |
| D2 | What to do with a difference | A difference fails the phase. The only ones allowed are listed with a reason in `monitor/dev/parity/allowed.json`, and each must be one of D13's. A bug found in the old code is kept as it is and added to §Findings, unless D13 names it. Rejected: fixing bugs along the way — it hides regressions among fixes. | owner's rule; method auto (recommended) 2026-12-30 |
| D3 | Iframes | At the end no file under `app/` creates an iframe: panels, catalog, thumbnails and previews all mount views in the page. Until phase 6 a panel may be either kind, side by side. `/view.html?m=<id>` stays, as a page that mounts one view. Rejected: keeping them for isolation, since same-origin frames give little of it (D8) and split the state. | owner 2026-12-30 |
| D4 | Stores | One root store per page, `makeAutoObservable` classes joined by composition, children under `session`, `domain` and `ui`. Derived values are computed getters, changes are actions, async work ends in an action. Only `domain` stores fetch or use the socket. Components and views are handed stores or values and never import the root. Rejected: decorators and a base class — decorators need a build step, and the owner's newer code has dropped both. | owner's pattern; form auto (recommended) 2026-12-30 |
| D5 | Where the schema lives | `app/schema/`, plain ES modules with JSDoc types, imported by the pages and the server alike. Rejected: a validation library — a runtime dependency for nine option types. | auto (recommended) 2026-12-30 |
| D6 | Settings that do not fit | Reading: a missing or bad value becomes the option's default and nothing is written back. Writing: the server first reports a misfit in its log, and from phase 7 answers 400 with `{ error, fields: [{ key, why }] }`. Keys already saved on a panel that the view does not know are kept and ignored, never deleted. Rejected: repairing saved panels at start — it changes someone's dashboard unasked. | auto (recommended) 2026-12-30 |
| D7 | Component library | `app/ui/`, one folder per component with its `.js` and `.css`. Each exports a function taking an element and props and returning `{ el, set(props), dispose() }`. It imports only from `app/ui/`, `app/lib/` and `app/schema/`. CSS class names start with the component's name; variants are declared as a list and mapped to classes. Rejected: custom elements with shadow roots, which would cut views and components off from shared styles. | owner's pattern; form auto (recommended) 2026-12-30 |
| D8 | An error in a view | Caught at mount, in reactions, in the frame loop and in event handlers added through `panel.on`. That panel shows the error text it shows today and is disposed; every other panel carries on. Rejected: letting it reach the page, which would lose what an iframe gives today. | auto (recommended) 2026-12-30 |
| D9 | Copied helpers | One definition each for escaping, dates, times, durations, sums, clamping, periods, kinds, bands and colors, in `app/lib/` and `app/ui/tokens.css`. Where today's copies print different things, each distinct output is kept under a name that says what it is. Escaping always covers `& < > "` and `'`. Rejected: one format everywhere, which would change what is on screen. | auto (recommended) 2026-12-30 |
| D10 | Names | `mockups/` becomes `app/`, `scenes/` becomes `views/`, and code says "view". Saved view ids such as `28-tokens`, option keys, the `viz` column and API paths keep their names. Rejected: renaming what is saved — it risks dashboards for no gain. | auto (recommended) 2026-12-30 |
| D11 | Approval | `app/views/approved.js` holds the ids of the approved views and nothing else holds approval. The 17 approved today are carried over exactly. The server still refuses an unapproved view on a panel, and the catalog's Approve writes this file. Rejected: a flag inside each view's definition — it makes the tool edit code. | owner's rule; form auto (recommended) 2026-12-30 |
| D12 | The ten unapproved views | `26-focus` (Treemap) is converted like the approved ones and stays unapproved. The other nine (`01-orbit`, `04-constellation`, `05-skyline`, `08-sphere`, `09-tree`, `12-program`, `13-strata`, `14-blocks`, `15-lines`) are deleted with `lib/data.js`, `lib/kit.js`, their docs and the vendored Three.js, in one commit that can be reverted alone. They draw invented data and cannot be put on a dashboard. Rejected: converting them — nine views of work nobody uses. | auto (recommended) 2026-12-30 |
| D13 | Differences a user may see | Exactly these: the nine deleted views leave the catalog; the catalog gains a Components tab; a panel changes in place where it used to reload, so the loading ring may show for less time; timelines take in new records while open; the server's 400 on a bad setting. Nothing else. | auto (recommended) 2026-12-30 |
| D14 | Development tools | ESLint, Prettier (width 120), TypeScript as a checker only, and Playwright, in `monitor/dev/package.json` with a lockfile. Nothing outside `monitor/dev/` imports them, and running the monitor needs no install. Rejected: a root install, since the root says it has none. | auto (recommended) 2026-12-30 |
| D15 | Speed | On the parity dashboard of ten panels, time until every panel has drawn and memory after five minutes are each no more than 10% above the pinned commit at every phase, and no higher than it at the end. Median of five runs. | auto (recommended) 2026-12-30 |

## Contract

No contract between apps: one app. These are the internal interfaces every task codes against; they are settled in
phases 1 to 3 and changed after that only through a revision of this spec.

| Contract | Producer | Consumers | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| `schema/options.js` `read(options, raw, ctx)` · `check(options, raw, ctx)` | schema | views, panel settings, presets, server | — | an option list and stored or address values | typed values with every key · `[{ key, why }]` | never throws |
| `schema/view.js` `defineView(def)` | schema | every view, catalog, server | — | a view definition | the definition, frozen | throws at load on a malformed definition |
| the `panel` object | panel host | every view | — | — | below | D8 |
| `PATCH /api/panels/:id`, `POST` and `PATCH /api/presets` | server | dashboard, catalog | own page | as today | as today | as today, plus D6 |

**Option:** `{ key, title, type, default, section?, hint?, when?, names?, icons?, aliases? }` with `type` one of
`choice` · `flag` · `number` · `amount` · `span` · `color` · `side` · `text` · `timelines` · `tiles`, and `note` for a line
of text that holds no value. `flag` reads and writes `on` and `off`. Values are saved in today's form.

**View definition:** `{ id, title, question, scope, fit, bar, time, live, provides, feeds, options, addressing, memory, mount }`.
`addressing` lists what a view reads from its address that is not a setting: `ids`, `kind`, `at`, `fleet`, `project`,
`s`, `work`, `repeat`, `ahead`, `p` and `set`, each only where it is read today. `memory` is `{ version, read }`; data
with no version is version 0 and `read` accepts it.

**The panel object:**

```js
{ id, view, title, preview,         // preview: draw, change nothing
  options, context, size,           // observable: typed settings · project, fleet run, runs · { w, h }
  clock, timelines,                 // the session stores
  data,                             // the declared feeds: each { value, loading, error }
  memory,                           // { value, save(next) }
  bar,                              // set({ controls, actions, tools, figures, scope }) — data, never elements
  el,                               // where the view draws
  on(target, type, fn, options), react(fn), frame(fn), after(ms, fn), cleanup(fn) } // each undone when the panel goes
```

`mount(panel)` returns nothing. It may be called again on a fresh element after a dispose, and two panels may show the
same view at once.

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
  pages/     dashboard · catalog · view
monitor/     serve · routes · live · repo/ (queries) · feeds/ (one per feed) · collect/ · migrations/ · dev/ (tools, never shipped code)
```

### Rules, each checked in CI once its phase is done

- `ui/` imports nothing from `stores/`, `views/` or `pages/`. A view imports nothing from another view, except Run, which mounts Fleet run and Session run.
- `fetch` and `WebSocket` appear only in `stores/domain/`. `location` appears only in `pages/` and `stores/ui/`.
- A view has no module-level `let` and no top-level `await`, and listens only through `panel.on`.
- A view's CSS selectors all start with its own class. Element ids inside a view are unique per panel.
- Colors are written only in `ui/tokens.css`, `lib/palette.js` and the stored values themselves.
- No file is over 500 lines and no line over 120 characters, except vendored code, text data and SQL.

### Phases

0. **Safety net.** `monitor/dev/` with the tools of D14 and the comparison of D1, shown to catch a planted change of one color, one label and one drag. CI runs the `mockups` tests, lint and the behavior half. Type errors are reported, not failed.
1. **Shared pieces.** `schema/units.js`, helpers and tokens (D9). Views stop importing `lib/kit.js` for its colors.
2. **Schema.** Options, view definitions, panels, dashboards and presets. Every view reads its settings through `read()`. Settings that appear in no list today are declared as options or addressing. The server reports misfits. Starters and every docs example pass `check()` in a test.
3. **Panel object.** Built by the panel host and, for now, by `view.html` inside an iframe. Title bars are told by data; the `MutationObserver` that copies buttons goes. No view reads `frameElement`.
4. **Stores.** Today's `lib/store.js` and `lib/api.js` become the session and domain stores. Views react to new records and to a change of project. No view calls `location.reload()`; the day changing at midnight is a reaction too.
5. **Component library.** The parts in use today move into `ui/`, then buttons, fields, menus, dialogs, tabs and chart parts (canvas sizing, axes, tags, legends, sparklines). The dashboard page, panel settings, designer, KPI editor and catalog are rebuilt from them, one commit each. The catalog gains its Components tab, with every component in every state.
6. **Views into the page.** In this order: Run detail, Work list, Needs-you radar, Token heatmap, KPIs, KPI chart, Token monitor, Treemap, Pipeline, Trends, Spend ridges, Agent timeline, Master timeline, Agent activity, Session run, Fleet run, Run, Time tunnel. Then thumbnails, previews and the catalog. The nine views of D12 go. Then the iframe path is deleted.
7. **KPIs and server.** One KPI registry with id, title, unit, polarity, description and source; a test fails when a KPI marked real has no figure. KPI tiles become an option type and share target, polarity and color settings with the two charts. Routes become a table, and queries move to `repo/` and `feeds/`. Misfits are refused (D6).
8. **Names and rules.** Folders are renamed (D10) and code is formatted, each in a commit that changes nothing else. All rules above and the type-check now fail CI. `CLAUDE.md`, `.claude/builder.md`, `CONTRIBUTING.md` and `monitor/` comments name the new paths, and `app/README.md` says how to add a view, a component and a KPI.

Paths in phases 0 to 7 are the same tree under `mockups/`.

### Things an iframe does today that must not be lost

- **Keys.** Arrow keys and space act on a panel only while it has focus. Typing in a field never moves the clock.
- **Styles.** Page-wide rules in `kit.css`, such as the grab cursor on every canvas, are held inside the panels that rely on them.
- **Size.** `innerWidth`, `innerHeight` and media queries become the panel's own size and container queries.
- **Tooltips and menus** still extend past a panel's edge, above other panels, and stay on screen.
- **Drags** that leave the panel or the window end cleanly.
- **Background tabs.** Work held back while hidden catches up on return.
- **Development.** Saving a file in a view's folder replaces only the panels showing that view, keeping the clock and selection. The development server gives each save a new path prefix (`/views@<n>/…`) so its own modules are fetched again and shared ones are not.

## Testing

**Existing tests.** All 205 keep passing. A test may move with its module, but its expectations do not change unless D13 names the change.

**Pictures.** Every view that stays, with each of its docs examples and its default, at 1200×700, 480×320 and 1600×120 or
its own `fit` where that is narrower. Also the starters as whole dashboards, the settings dialog's two screens, the
KPI editor, the designer, a draft dashboard and the catalog's three modes. Time is frozen in the page and the server;
motion is stepped to fixed moments. At most 0.1% of pixels may differ, after which the picture is looked at.

**Behavior.** The same script runs on old and new and compares what is on screen, the address and what was saved:

- clock: play, pause, skip, speeds, scrub, Live, reset; each timeline's click, drag, zoom, window drag, stretch and handle cursor
- selection: pick a fleet run, a session, several; open a `?run=` link; a new fleet starting takes the dashboard to it
- records: a run starts, progresses and lands while the page is open; the socket drops and returns; an hour passes; midnight passes; the project changes and changes back
- dashboards: make, abandon and keep a draft; rename, reorder, duplicate, delete; resize lines and tied lines; edit in two tabs at once
- panels: every option of every view set and cleared; presets made, edited, applied and deleted; pin; title bar top, bottom and none
- KPIs: add, move, edit, cancel, target, polarity, colors; Open waits, opened and ignored
- catalog: filter, arrow through presets, player, sizes, approve and unapprove against a copy of the file

**New tests.** Every option type; every view's definition; mount, dispose and mount again for every view, leaving no
listener, timer, reaction or frame callback behind; a view that throws in each of D8's places; stores without a page.

**Speed.** D15, run at the end of every phase.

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
| F1 | A dashboard left open once lost its project ("all projects") and the 12-hour window on its 30-day timeline. The cause is unknown and it was not reproduced. | The walk's hour with arriving records looks for it. If it is found, it is fixed with a test. If not, it stays open and is reported as such, never as fixed. |
| F2 | The fix that lets timelines take in new records is in the working tree, not yet on `main`. | It must be on `main` before the pin of D1 is taken. |
| F3 | Views share the page's memory and styles once they are mounted in it, so a leak or a loose selector reaches further than before. | The dispose test, the CSS rule and D15. |
| F4 | Several SVG views use fixed element ids for gradients and the playhead. Two in one page would clash. | The unique-id rule, checked with every view mounted twice. |
| F5 | The approval tool edits the list of views as text. | Phase 2 moves approval to its own file (D11) before the list changes shape. |
| F6 | The owner's running monitor watches the main checkout and applies migrations at once. | All work is in a separate worktree, on its own port and `CLAUDE_CONFIG_DIR`; no migration is added. |
| F7 | Formatting rewrites most lines and would clash with other open work. | It comes last, in a commit of its own, listed in `.git-blame-ignore-revs`. |
