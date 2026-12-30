# The catalog as a workshop

Status: approved 2026-12-30 — part one (the catalog) built, part two (the player) to do

## Idea

`/catalog` shows one view, at one size. Approving a view means editing `mockups/lib/scenes.js`; what a view is for, which
options it takes and what data it needs are found by reading its code. Three views have a hand-made bar of examples and
the others have none. There are three players, and three views work around theirs by reaching into its buttons.

After this, the catalog is where a view is tried, read about, seen at the sizes it will be used at, and approved. It is
for whoever builds a view and whoever puts one on a dashboard. It is not part of the dashboard a person watches.

In the owner's words:
- "ability to approve viz from catalog" (D1, D2)
- "view docs on usage with code examples" (D3) · "schema requirements" (D4)
- "improve example navigation at the top" (D5)
- "centralized player component for controls for any viz that shows real-time data" (D6, D7)
- "show FPS" (D8)
- "a grid view for each viz that shows how it looks at different sizes" (D9)
- "reusable component structure for the catalog layout and UI" (D10)
- "the list of the left should also have a grid view so I can see larger previews", "resizable by dragging the edge" (D11)
- earlier: "only approved viz can be used on the real monitoring dashboards" (built; D2 keeps to it)

### How it fits today

- `mockups/catalog.html` holds its styles, list, filters and one iframe, `view.html?m=<id>&embed`, in one file.
- `lib/scenes.js` is the list of views: `approved`, `options` (what a panel can set), `fit` (the shapes a view suits,
  width over height). The monitor started for development reads it again when it is saved.
- Views are drawn by `lib/kit.js` (Three.js), `lib/flat.js` (SVG and canvas), or a page of their own. The first two each
  have a player. `scenes/18-timeline.js` has a third, with skips, task steps, speeds and Live.
- `10-radar`, `17-tunnel` and `20-trends` keep a Live state beside flat's player and press its buttons from code.
- On a dashboard every view reads one clock, `lib/store.js`.
- Views get records from `lib/api.js`. The shapes are written down nowhere.

## Apps and contract

One app: the pages under `mockups/` and the monitor that serves them. Four things other code will rely on:

### 1. The clock — `lib/player/clock.js` (new)

```js
clock({ end, start, rate, loop, speeds, speedNames, speed, label, ms, live })
  .t                 // the moment on show, in the view's own unit; read every frame
  .step()            // → { t, dt } since the caller last asked, dt negative after a seek back
  .playing .pace .live
  .play() .pause() .toggle() .seek(t) .restart() .setPace(i) .goLive()
  .on('change', fn)  // playing, pace, live or a seek; never each frame
```

- `time` in `kit.js` and `flat.js` keeps its settings, so a view's `time: {…}` does not change. `live: () => t` is new: the
  view can follow the wall clock. Such a clock opens live; a seek, a pause, a restart or a speed leaves live, and catching
  up with the present returns to it.
- `t` is worked out from the wall clock and an anchor, not added up frame by frame, so frames that share a clock agree.
- `storeClock(store, time)` gives the same interface over `lib/store.js`. On a dashboard that is the clock.
- A page can hand its frames one clock: `frame.host.clock(time)`. The first view to ask makes it, in the holder's page, and
  the rest join it. That is how the sizes in the catalog's Grid stay on one moment.

### 2. The player — `lib/player/player.js` (new)

`player(clock, { skip, steps, compact }) → { el, destroy }`. It draws and does only what its clock can do:

| Control | Shown when |
|---|---|
| Play or pause, restart, the time | always |
| The bar | unless the holder draws one of its own (Master timeline's strip) |
| Back and forward by `skip` minutes | the clock has real time (`ms`) |
| Previous and next task | the holder gives `steps` |
| Speeds | the clock has `speeds` |
| Live | the clock has `live`, and no title bar over the view carries one |

Keys: space plays or pauses, R restarts, as now. They do nothing while typing in a field.
The look is Master timeline's row of controls, which is the fullest of the three.

### 3. Feeds — `lib/feeds.js` (new)

Each feed the monitor serves, described once, as plain data that both a page and Node can load:

```js
export const FEEDS = {
  work: { path: '/api/view/work', about: '…', fields: [
    { at: 'units[].a', type: 'time', required: true, about: 'when the stretch of work began' }, … ] },
}
export function check(feed, data, only)  // → [{ at, state: 'met' | 'missing' | 'wrong' | 'none', … }]
```

- Feeds: `work`, `fleet`, `activity`, `spend`, `projects`, `sessions`, `session`, `detail`, `kpis`, `waits`.
- Types: `text`, `number`, `flag`, `time` (epoch ms), `list`, `map`, `one of`. `null` is allowed only where it says so.
- `none`: the list the field sits in is empty, so nothing can be said. It is not a failure.
- `check` never throws, whatever it is given.

### 4. Development routes, in `monitor/serve.mjs`

| Route | Does |
|---|---|
| `GET /dev/approval?id=<id>` | `{ approved, panels, dashboards }`: how many panels have the view, on how many dashboards |
| `POST /dev/approval` `{ id, approved }` | writes the mark in `lib/scenes.js` → `{ id, approved }` |

Both exist only under `--dev`; elsewhere they answer 404 and the button says approval needs the development monitor. The
POST takes only a request from a page of this monitor (`ownPage`), as Open waits does. An unknown id is a 404.

The write changes only that view's `approved: true,`. The new text is loaded and compared with the old before it replaces
the file: if anything but that one mark differs, nothing is written and the answer is 409. It is written to a file beside
it and renamed, so a reader never sees half of one.

## The catalog

### Layout and components — `mockups/lib/catalog/` (new)

`catalog.html` becomes a page that mounts a shell. Each part is a function returning `{ el, … }`, given what it needs, and
none reaches into another:

| File | Part |
|---|---|
| `state.js` | what is chosen: view, mode, docs open, options, list form and width, filters. In the address or the browser |
| `shell.js` | the list, the dragged edge, the top bar, the stage, the docs beside it, the player under it |
| `list.js` | tabs, filters, and the rows or cards |
| `topbar.js` | title, approval, the mode switch, Docs, FPS; below, examples and options |
| `stage.js` | one frame, or the frames of Grid |
| `sizes.js` | the sizes for a view (pure) |
| `docs.js` | the docs panel |
| `fps.js` | the meter |

They use `lib/select.js` and `lib/scrollview.js`, which exist. What two parts share in looks is one stylesheet,
`lib/catalog/catalog.css`.

The view, the mode, Docs, and the options are in the address, so a link opens the same thing and a reload keeps it. An
approval saves `scenes.js`, which reloads the page in development: it comes back as it was. Old links (`#25-kpis`) work.

### The left list

- **List / Grid**. Grid is cards with a large preview, as many columns as fit the width.
- The right edge is dragged to resize it: 240 px at least, half the window at most. A double-click puts it back to 340 px.
  Arrow keys move it when it has focus.
- Form and width are kept in the browser. Search, Approved and Not approved work the same in both.
- Previews load only in sight, as now.

### The top bar

- **Approve**, or **✓ Approved**. Taking it back asks first, in the page: "On 4 panels across 2 dashboards. They stay as
  they are; no new panel can use it." With no panels it asks nothing.
- **Full screen / Grid / Configure**, **Docs**, and the FPS figure.
- **Configure** is a view in a panel of its own, title bar and all, that is sized by any edge, with the settings on its left,
  the two in the middle of the stage; either is dragged away by its handle, and a double-click there puts them back. The form is `lib/panelform.js`, which a dashboard's panel settings are made of too: sections (an option's `section`), a grid two fields wide, icons
  (its `icons`), and hints under an "i".
- **The title bar** of a panel is at the `top`, at the `bottom` or `none` (`panel.bar`), always in a strip of its own (`seat`,
  `lib/titlebar.js`): the view gets the rest, and leaves no room for a bar itself.
- **Presets** (`lib/presets.js`, `monitor/presets.mjs`): a view's set-up under a name — its options, title bar, Live button and
  what the view itself keeps. The built-in ones are its docs' examples; the person's own are in the database (`preset`), at
  `/api/presets`, and never in a file. The catalog's Configure lists them down its left; a dashboard's panel settings are two
  screens, the views and then Presets and Configure as tabs. A panel takes a copy, so editing a preset changes no panel. The size and
  what is set are in the address.
- Below: **Example**, a list of the view's named examples, then a control for each of its `options`. Choosing one loads the
  view with it. Changing an option after an example shows the example as changed. **Reset** goes back to defaults.
- A view may add an action of its own to the bar (`frame.host.actions([...])`): KPIs' **Edit KPIs** is the one there is.
- When there is no room, the options fold into one **Options** button.

### Grid of sizes

`sizesFor(fit)` → six frames at their true pixel size, so a view lays itself out as it would in a panel:

| Frame | Shape | Size |
|---|---|---|
| Small, Medium, Large | the middle of `fit` | about 40, 160 and 480 thousand square pixels |
| Wide, Tall | the widest and narrowest of `fit` | medium |
| Outside | just past the nearer end of `fit` | medium, marked "outside what it suits" |

- Width is kept to 120–1600 px and height to 80–900 px. Two that come out the same are shown once.
- A view with no `fit` uses 0.5 to 4.
- Each frame is labelled with its name and size, and drawn as a panel: `&embed&widget`.
- All are on one clock, under one player. A press on a frame's label opens that size alone.

### Docs

`mockups/docs/<id>.js`, one for each view, plain data:

```js
export default { answers, use: [], avoid: [], examples: [{ name, about, params }], data: [{ feed, fields: [] }], notes: [] }
```

The panel shows, in order: what it answers · when to use it, and when not · examples, each one press to load · options, from
`scenes.js` · **Code** · **Data**.

- **Code** is made from what is on screen, so it is never out of date, with a Copy button on each: the view as a panel in a
  ready-made dashboard (`{ m, params }`), the view in a frame (`<iframe src=…>`), and reading its feed (`data.work()`).
- **Data** lists the fields the view needs, with type, required or not, and meaning. Each is checked against the records now
  on show (sample or this machine's) and marked met, missing, wrong type, or nothing to check.
- A view on sample data of its own (the nine in Three.js) says so instead of listing fields.

### FPS

Frames a second of the frame on show, averaged over one second: amber under 50, red under 30. It says "idle" when the view
has stopped drawing. In Grid it is for all the frames together. Never on a dashboard.

## What the views change

- `kit.js` and `flat.js` lose their players and use the clock and the shared player.
- `10-radar`, `17-tunnel`, `20-trends`: their Live, replay and speed presses become calls to the clock. What they do does
  not change: Time tunnel's replay still holds the tunnel still over its stretch, and a range still picks its speed.
- `18-timeline`: its controls become the shared player, with its own strip as the bar. `?controls=above`, `?skip=`, the task
  steps and the settings button stay.
- `24-detail`, `25-kpis`, `27-chart`: their example bars go. What a bar could set is a parameter in the address.
- Nothing else about how a view looks changes.

## Decisions

| # | Decision | Ruling | Who / date |
|---|---|---|---|
| D1 | What Approve writes | `approved` in `scenes.js`, through the development monitor; it ships like any change. Not a table in the database: approval belongs to Builder, not to one machine | owner 2026-12-30 |
| D2 | Taking approval back | warns with the number of panels; they stay. Not blocked while in use | owner 2026-12-30 |
| D3 | Where docs live | a file for each view; code examples are made, not written. Not one long document, which drifts | (assumed at brainstorm) |
| D4 | Schema | described once for each feed and checked, by the tests and on screen. Not only described; not guessed from live data | owner 2026-12-30 |
| D5 | Options in the bar | from `scenes.js`, the list a panel's settings use | (assumed at brainstorm) |
| D6 | Reach of the player | everywhere: catalog, single views, Master timeline. Not the catalog alone, which leaves four | owner 2026-12-30 |
| D7 | One clock for the sizes | handed to the frames by the page. Not `store.js`: with a shared store, views leave out their Live and act as panels of a dashboard | (assumed at spec) 2026-12-30 |
| D8 | FPS | the catalog only | (assumed at brainstorm) |
| D9 | Sizes | shaped by `fit`, with one outside it. Not one fixed set, senseless for a strip | owner 2026-12-30 |
| D10 | Components | plain modules, no framework, as the rest is | (assumed at brainstorm) |
| D11 | Left list | List / Grid, dragged edge, both kept in the browser | owner 2026-12-30 |
| D12 | Which views have a player | every view `kit.js` or `flat.js` draws, but Agent timeline, which has nothing of its own to play; Run has the one of the view inside it. KPIs, KPI chart, Focus, Work list and Run detail have none | (assumed at brainstorm) |
| D13 | The Three.js views | included: `kit.js` changes once for all nine | (assumed at brainstorm) |
| D14 | Player on a dashboard | only in Master timeline; panels keep none, as now | (assumed at spec) 2026-12-30 |

## Testing

- `clock.test.mjs`: play, pause, seek, loop, speeds, the end, leaving and rejoining live, `dt` after a seek, two readers of one
  clock agree, and the same cases through `storeClock`. Wall time is passed in.
- `sizes.test.mjs`: a strip, a tall list, a square, no `fit`; limits kept; no two the same.
- `feeds.test.mjs`: every feed's real answer, from the monitor's sample database, has no field missing or wrong; `check` on
  empty, null and wrong input.
- `docs.test.mjs`: every view has docs; each example's parameters are ones the view takes; each field named is in its feed.
- `approval.test.mjs`, on a copy of `scenes.js`: on, off, twice the same, an unknown id, a request from elsewhere refused,
  nothing changed but the mark.
- In the browser, before it is done: every view with a player, on its own page, in the catalog and in Grid; the three with
  Live, through live → seek → replay → live; Master timeline on a throwaway dashboard. No console errors.

## Risks

- **The player swap** touches nineteen views at once. It goes last, one view at a time, after the clock has its tests.
- **Many live frames**: Grid is six at once and cards run beside it. Cards run only in sight. A Three.js view in Grid is six
  WebGL contexts of the browser's sixteen or so: while Grid shows one, the cards of the other Three.js views hold no frame.
- **Previews lower the FPS figure**, as they share the page's time. The figure's tip says so.

## Out of scope

Editing docs in the catalog · approving from a dashboard · changing how a view looks · new options for views · the look of
the dashboard · phones.
