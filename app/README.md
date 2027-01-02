# The monitor's pages

The dashboard, the catalog and the views they show, in plain JavaScript modules. There is no build step and nothing to
install: `monitor/serve.mjs` serves these files as they are. MobX is the one library, kept in `vendor/`.

| Folder | What is in it |
|---|---|
| `schema/` | What there is and what can be set on it: options, views, KPIs, tiles, units. No page needed, so the monitor reads it too |
| `lib/` | Rules worked out from values — layout, time, colors, text — and what puts a view in a panel (`panel.js`, `cell.js`, `seat.js`) |
| `stores/` | What changes and is observed. `domain/` is what the monitor has, and the only place that asks it. `session/` is what the panels of one page share: the clock, the timelines, what is picked. `ui/` is what a page itself holds |
| `ui/` | Components, each a `.js` and a `.css` by one name: `primitive/`, `layout/`, `chart/`. `tokens.css` has every color |
| `views/` | One folder a view, `index.js` which lists them, and `approved.js`, the ones a dashboard may use |
| `pages/` | The dashboard, the catalog, the grid and the settings form: components and stores put together |

Data goes one way: the monitor → `stores/domain/` → a view, which draws again when what it read has changed. A view is
given a `panel` (`lib/panel.js`) and reaches for nothing else.

## Adding a view

1. Make `views/<name>/` with
   - `view.js`: what it is, `export default defineView({ … })`. Its `id` is a new UUID (`crypto.randomUUID()`): panels and
     presets are saved by it, so it never changes, while the folder and `name` can. `schema/view.js` says what each part means. It is read
     without a page, so it draws nothing.
   - `draw.js`: `export function mount(panel) { … }`. It draws in `panel.el`, asks for records with `panel.data`, listens
     with `panel.on`, runs frames with `panel.frame`, waits with `panel.after` and `panel.every`, and is told of what
     changed by `panel.react`. All of that is undone for it when the panel goes.
     It takes other settings as it is with `panel.changes((to, was) => …)`: a change made in the settings shows at once,
     with nothing drawn from the start. Without it, or where it gives `false`, the view is drawn again.
   - `view.css`: one rule, `:where(.v-<name>) { … }`, holding all the others.
   - `docs.js`: what the catalog says about it: when to use it, its data, a few examples, and
     `amount`, where any number of what it shows can be made up: the catalog has a slider for it.
   - `thumb.jpg`: its picture, for choosing a view: `node dev/thumbs.mjs <name>` makes it from the sample records.
2. Add it to `views/index.js`, and to `schema/metrics.js`: the kind of chart it is, and the metrics it shows. That is how a person finds it.
3. Look at it in the catalog, at every size. It can be put on a dashboard once the owner approves it there.

An option's title and the words for its choices are saved with a panel. `schema/names.json` and `dev/parity/bars.json`
hold them to what they are: add the new view's, and never reword one that is there.

## Adding a component

1. Make `ui/<primitive|layout|chart>/<name>/<name>.js` with `export function <name>(into, props)`, which gives back
   `{ el, set(props), dispose() }`. A look it can have is an entry in its `LOOKS`, never a class given from outside.
2. Put its styles in `<name>.css`, every rule starting with `.<name>`, in colors from `ui/tokens.css`.
3. Link that stylesheet in the `<head>` of each page that can draw it. A test says which.
4. Add its states to `ui/showcase.js`. That is what the catalog's Components tab shows.

A component is told everything: it imports no store, view or page.

## Adding a KPI

1. Add it to `KPIS` in `schema/kpi.js`: what it is called, what it counts, which way is better, and its `source`.
2. Give it its figure at that source: a definition in the file of its group in `monitor/reports/kpis/` (`{ id, reads,
   make }`, with the rows it reads in `rows.mjs`) and its id in `ORDER` there, or `monitor/agents/pace.mjs` for one that
   moves by the second.
3. Give it a made-up one in `lib/kpi-sample.js`, for the catalog.

It is then offered in both KPI panels. A test fails while a KPI has no figure.

## The monitor's backend

`monitor/` is in eight folders, one for each subject. Each may import those above it in this table, and none below.

| Folder | What it is | Writes |
|---|---|---|
| `core/` | The database, the change log, what has been read so far, problems | `meta` `change` `source_pos` |
| `projects/` | Projects and where they are on this machine | `project` `project_path` |
| `agents/` | Transcripts and open sessions: reading and keeping them, what an agent did, used and cost | `agent` `stretch` `call` `call_minute` `step` `asked` `tally` `touched` `spend` `tokens` `live_*` |
| `fleets/` | Fleet records, and what waits on a person | `feature` `fleet_run` `run` `dispatch` `progress` `stop` `ignored` |
| `testruns/` | Test runs, read from their files and never written | nothing |
| `dashboards/` | Dashboards, panels, presets, which settings fit, approval | `dashboard` `panel` `preset` |
| `reports/` | What is worked out from several subjects: the KPIs, hours, shares, the views' data | nothing |
| `web/` | Routes, the socket hub, what is sent as it changes, files, reload in development | nothing |

Above them all are `monitor.mjs` (the `Monitor`), `serve.mjs` and `cli.mjs` (the commands) and `banner.mjs`. Any file
may also import `schema/` and `lib/` from here, and builder's own `scripts/`; `dashboards/approval.mjs` reads `views/`
too. `sample.mjs`, `sample-tests.mjs` and `testing.mjs` make up records, so they may write any table: only tests, `dev/`
and, for the catalog's sample records, `web/` use them.

The rules:

1. Only the owner's folder writes its tables. Others ask the owner.
2. The owner keeps the cache of what it wrote, and clears it in the same step as the write.
3. Anyone may read any table. Reports write nothing.
4. Imports go down the list of folders only.
5. Only `web/` touches a connection; only the socket hub holds the sockets. The rest says what moved.
6. What runs has `start()` and `stop()`, called by `Monitor`. Starting is quick. Stopping ends its timers, watchers and
   child processes, and is safe twice or before a start.
7. A class is for state, a life, or several kinds.
8. `monitor/structure.test.mjs` holds rules 1, 3, 4 and 5 with no dependency, and is run with the monitor's tests. It
   reads the text of the files, so a table's name is written out in its SQL, not put together (but in `core/store.mjs`).

Where something new goes:

- **A KPI**: a definition in `monitor/reports/kpis/`, and its words in `schema/kpi.js`: see [Adding a KPI](#adding-a-kpi).
- **A route**: an entry in one of the lists in `monitor/web/routes.mjs`, `{ method, path, about, run(ask) }`. What it
  changes, it asks an owner to change.
- **A feed** (sent as it changes): an entry in `STATES` in `monitor/web/states.mjs`, `{ path, about, make }`. That gives
  it its route and its socket topic. Name it in `stores/domain/feeds.js` for the pages, and describe its fields in
  `lib/feeds.js`.
- **A reader** (of a source on disk): a class with `start()`, `stop()` and `read()` in the folder of its subject, given
  the owner it writes through. `monitor/monitor.mjs` makes it (`readersOf`), reads with it in `pass`, starts it and
  stops it.

## Before a commit

```
node --test 'app/**/*.test.mjs' 'monitor/**/*.test.mjs' 'dev/*.test.mjs'
npm --prefix dev ci               # once
npm --prefix dev run lint         # and: format · types
npm --prefix dev run mounts       # and: together · bars
```

`dev/rules.mjs` has the rules this code is held to, each with the reason for it. The last line draws every view in a real
browser (`dev/parity/`).

`npm --prefix dev run behavior`, `pictures` and `answers` compare the monitor with what it was before its restructure, at
one commit. They are for another change that must alter nothing, run by hand: what was changed on purpose since differs.

For a change to the backend alone, `npm --prefix dev run same` compares its answers and its tables with a later commit,
and `times` how long its readings and feeds take; `npm --prefix dev run check` is lint, format and types together.
