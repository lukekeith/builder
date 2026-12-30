# KPI panels: a catalog of measures, a tile that shows one, and a dashboard period

Status: draft for review, 2026-12-29 · size lg (my estimate) · no plan yet

## Why

The monitor's dashboards show work as it happens — a fleet run climbing, a session's timeline, the
steps a run took. None of them answers "how did the last seven days go?" in a number. An overview
dashboard needs figures: how much was done, what it cost, how well it went, where the attention
went — each with how it changed against the period before.

Later the same figures are meant to be compared between developers. That is not built here, but it
decides how the figures are defined now.

## Goals

- A **KPI catalog**: every measure defined once — what it is, its unit, which way is good.
- A **KPI viz** (`25-kpis`) that shows a chosen list of them as tiles, laid out as a grid, a row or
  a stack, with some tiles made more important than others and some calling for attention.
- **Settings** in which KPIs are added, removed, swapped and reordered from the catalog.
- A **period** for a whole dashboard — last 7 days, 30 days, 90 days — that every period-aware
  panel follows.
- A **focus** view (`26-focus`): which projects and features took the time, as a treemap.
- **Lasting code** in place of a developer score: one plain measure, never a black box.
- Figures that would **compare fairly between developers**, computed in a form that could be
  shared without sharing anything about the work itself.

## Not in this spec

- Any sharing, accounts, leaderboards or a server other than the local monitor.
- Pull-request figures (nothing about pull requests is collected).
- A stream-over-time focus chart; the treemap and a ranked list come first.

## The catalog

One module, `monitor/kpis.mjs`, holds every KPI as an entry:

```js
{ id: 'first-pass-rate', v: 1, group: 'quality', title: 'First-pass rate', short: 'First pass',
  about: 'Tasks that landed with no fix round, out of all tasks landed.',
  unit: 'percent',            // count · hours · money · percent · ratio · duration · text
  good: 'up',                 // up · down · none — which way is better; decides the colour of a change
  comparable: true,           // a rate or a ratio: fair between developers
  spark: true,                // has a line over the period (see below for how fine), or false
  value(db, { a, b, project }) → number | null }
```

`v` is the definition's version: a formula that changes gets a new number, so figures worked out
under the old one are not mixed with the new.

The mockups read the catalog from the API (`GET /api/kpis`); nothing about a KPI is written twice.

### First cut

| Group | KPIs |
|---|---|
| Usage | active time · sessions · agent runs · fleet runs · tool calls · spend · active days and streak · peak concurrency · busiest hour |
| Output | commits · files changed · lines added and removed · features landed · tasks completed · test runs |
| Quality | first-pass rate · fix rounds per task · failed-step rate · lasting code |
| Flow | time waiting on a human · open waits now · lead time (queued to merged) · forecast accuracy · cost per landed feature · cost per commit |
| Focus | top project · top feature · projects touched · focus concentration · context switches a day · kind-of-work mix |
| Comparable | tasks landed per active hour · cost per landed task · response time · leverage · autonomy · parallelism · consistency |

Every one of these reads tables the monitor already has (`agent`, `stretch`, `call`, `step`,
`run`, `dispatch`, `stop`, `progress`, `spend`, `feature`, `fleet_run`). What is missing is under
*New data*.

### Comparable figures

A total does not compare between two people: one works twice the hours, on a larger codebase, with
a dearer model. The comparable KPIs are rates and ratios, where the size of the effort cancels:

- **Tasks landed per active hour**, **cost per landed task** — throughput and cost, per unit.
- **First-pass rate**, **fix rounds per task**, **failed-step rate** — quality.
- **Lead time**, **response time** (how long work waited on the person) — medians.
- **Leverage** — agent hours for each hour of the person's own session time.
- **Autonomy** — tasks finished with no human stop, out of all tasks.
- **Parallelism** — agents working at once, on average, while anything is working.
- **Consistency** — active days out of the days in the period.

Lines of code are shown but are never part of a comparison or a score beyond a small, capped
weight: they are easy to inflate and depend on the language.

### Lasting code

In place of a developer score: how much of the code a person writes is still there 14 days later,
0 to 100%. It comes from git alone, so it needs nothing of builder's and is the same measure for
anyone. Each commit counts the same, so more or bigger commits do not raise it; hours, spend and
tokens are not in it.

- Counted: the person's own commits on a repository's main branch that write 20 lines of code or
  more, on the day their 14 days are up. Moved, renamed or indented lines were not rewritten.
- Left out: files that are not code, and generated or vendored ones (`monitor/lasting.mjs`).
- Under five commits in the period it is marked provisional; with none there is no figure.
- It is not a measure of ability: a change of mind counts like a mistake, so exploring lowers it,
  and a bug nobody fixes does not show.

Looked at and left out: a weighted score of output, quality and flow (it rewards volume and speed);
a handicap against one's own past (everybody drifts to 100); fix rounds and walk results (only
builder records them); reuse of the design system, graded by an agent (more than a simple score
should need).

### Where the figures come from, as built

Every KPI is real. The figures are worked out from the raw tables in about a tenth of a second, so
`kpi_day` (below) is not built.

- `monitor/kpis.mjs` has what each one counts and leaves out, at the top.
- What counts steps (files, lines, tests, failures, switches) reads `tally`, `touched` and `asked`:
  ten-minute sums for every transcript (`monitor/collect/tally.mjs`). Transcripts from before are
  counted a few each pass; until all are, those tiles say so and show no figure.
- **One way in, one way out.** New lines of a transcript go into the database, every figure is worked
  out from the database, and the monitor sends a figure to the pages over the socket when it changes.
  Pages do not ask for figures.
  - In (`monitor/collect/transcripts.mjs`): a session going now is followed. Only what was added to its
    file is read, each line is parsed once, and only the rows it changes are written.
  - Out (`monitor/states.mjs`, `monitor/live.mjs`): a page subscribes to `kpis`, `kpis:now`,
    `kpis:focus` or `waits`. It gets the whole of it, then what has moved. A state nobody hears is not
    worked out. Each is also at a path of the API, for a page with no socket.
- **Real-time** (`monitor/pace.mjs`): the last minutes of each transcript are in the `live_` tables,
  which give a value every two seconds. A reply's tokens are recorded once, when it is finished, so
  tokens a second is the last minute's finished replies over 60. The chart runs six seconds behind, so
  that its next point is known when it slides in; the figure is the latest.
- **Forecast accuracy**: no estimate is kept, so one is made again for each feature from what had
  landed before it was picked up.
- **Cost per feature and per task** are the fleet's spend over the fleet's features and tasks.

## Daily summaries

`GET /api/view/kpis?ids=…&period=7d&project=…` could work each value out from the raw tables on
every call. It does not: a new table holds one row for each KPI, day, project and developer.

```sql
create table kpi_day (
  developer text not null, project_id text not null, day text not null,   -- day: local, YYYY-MM-DD
  kpi text not null, v integer not null,                                  -- the definition's version
  num real, den real,                                                     -- a rate keeps both; a count keeps num
  primary key (developer, project_id, day, kpi)
)
```

- A rate is stored as numerator and denominator, so seven days of first-pass rate is the sum of
  one over the sum of the other — not an average of averages.
- A median (lead time, response time) cannot be summed. Those keep their samples in a second small
  table, `kpi_sample (developer, project_id, day, kpi, value)`, and the median is taken over the
  period asked for.
- The collector writes the rows for a day whenever that day's records change, and always for today.
- A period's value and its value in the period before come from this table.
- The sparkline is finer than a day wherever the period is short enough to show it: an hour a step
  for today, two hours for 7 days, six for 30, half a day for 90. Those steps come from a second
  table of the same shape by the hour, `kpi_hour (developer, project_id, hour, kpi, num, den)`,
  kept for the last 90 days; a day's row is the sum of its hours.
- This table is also the whole of what a comparison between developers would ever need: numbers by
  day. No transcript, file name, project name or feature name is in it — `project_id` is the
  monitor's own id, and a shared copy would drop the column.

`developer` is new. Today every record is implicitly one person's; this spec adds one row to a
`developer` table (an id made on first run, a display name) and stamps summaries with it. Nothing
else changes until there is a second developer.

## New data

| Needed for | Missing today | What is added |
|---|---|---|
| Cost that compares across models | only dollars are kept | token counts per agent, in and out, from the transcripts' usage lines |
| Tasks that compare in size | a task is whatever the plan says | each landed task's size: its steps and the files it touched |
| Test pass rate | a test run is counted, pass or fail is not always known | the result, where the transcript's tool result says; the KPI is left out of the first cut if coverage is poor |
| Leverage | a session's time is not split from its agents' cleanly | active time by kind (session, agent run, agent), which `stretch` nearly gives |

Lines changed by shell commands are often absent from transcripts; line counts run low and the
catalog entry says so in its `about`.

## The viz

`25-kpis`, registered in `mockups/lib/scenes.js`, scope machine (a pinned project narrows it).

### A tile

- **Label**, **value**, optional **subtitle** (the KPI's own second figure — cost per hour under
  spend — or its description).
- **Change** against the period before: the amount, the percent, and an arrow. Its colour comes
  from the KPI's `good` direction: spend going up is not green.
- **Sparkline**: one value for each bucket of the period (*Buckets*, below), a flat line with the area under it at low
  opacity; today's point is open, not filled, since the day is not over.
- **Status**: good, neutral, warning or bad. From the change by default; from a threshold if the
  panel sets one.

Flat, as every view here: solid colour and transparency, no glow, nothing pulsing.

### Buckets

A chart breaks its period down by the clock and the calendar (`mockups/lib/buckets.js`, used by the
monitor and the pages alike): a day by the hour, 7 and 30 days by the day, 90 days by the week, from
Monday. A point is what happened in its bucket, not a pace. The last bucket is not over: it is drawn
fainter, and a usual value leaves it out of what is counted. A rate by the hour is over the 24 hours
up to then, since an hour holds too little for one. The tooltip gives the time its point covers
("3 PM – 4 PM", a whole day, "Mon – Sun", or those 24 hours). Real-time KPIs have their own points,
seconds apart. The figure is over the same buckets, so the bars of what is counted add up to it, and the period
before is as many buckets up to the same point of the last. A target on a KPI that adds up is so much
**a day**, whatever the period: its line is drawn at what that comes to in an hour, a day or a week.

### The Customize tab

A row for each setting: its name and what it does on the left, its choices on the right. A palette or a
target opens under the choices it belongs to. A chart style is picked by its picture, drawn from the
KPI's own figures in the tile's colour.

### Polarity

Each KPI says whether it has a good direction: higher is better (first-pass rate), lower is better
(lead time, spend), or none. What one simply does more or less of — active time, agent and fleet runs,
active days, commits, features landed, tasks completed, parallelism — has none: a quiet week is not a
failing, so it is grey, never green or red. A tile can be given another polarity in its settings. With
none it is not offered the colours that need one (by change, by baseline).

### Colours

A chart is coloured by the KPI's change, by the side of its baseline it is on, **Neutral** (grey) or
**Custom**. The change beside the figure keeps its own colour, since that one has a meaning. An accent —
the line along the top and the label — is Neutral (none) or Custom. Custom is a colour of the palette
(`mockups/lib/palette.js`): one of the theme's own, which the charts and the fleet's states are drawn
in, or of 18 families in 11 steps, 50 to 950, as Tailwind has them. It is kept by name
in the panel's line of text: `spend:t-blue-500:a-rose-300`.

### Importance, and attention

Two separate things:

- **Importance** is a size: *hero* (larger value, sparkline, spans two cells of a grid),
  *standard* (value and change), *compact* (one line: label, value, arrow).
- **Attention** is a state: a tile over its threshold is drawn with an edge in its status colour
  and is moved to the front of its row if the panel says so. "Open waits now" above zero is the
  case this is for.

### Layouts

The same tiles, arranged three ways, chosen in settings:

- **Grid** — columns to fit the panel's width (or a set number); a hero spans two.
- **Row** — one line, each tile its natural width, scrolling sideways if it must.
- **Stack** — one tile to a line, label left and value right; the layout for a narrow panel.

A panel too small for what it holds drops, in order: sparklines, subtitles, the change amount —
never the value.

### On a page of its own

In the catalog the view has example tabs, as Run detail has: Overview, Quality, Focus, and one
showing every importance and status side by side. It draws from the sample records by default.

## Settings

The panel's settings gain a new kind of field, built once in `mockups/lib/dashboard.js` for any
view to use: **a list of items from a catalog** (`type: 'list'`).

- **The list**: the KPIs on the panel, in order. Drag a row to move it; each row has remove and
  swap.
- **Add** opens the catalog: grouped, searchable, a line about each, a small tile of it drawn with
  real figures. What is already on the panel is marked.
- **Swap** is the same picker; the KPI chosen takes the other's place and keeps its importance.
- **Each KPI**: importance; whether the sparkline, the change amount, the change percent and the
  subtitle show; an attention threshold.
- **The panel**: layout; columns; the period, unless the dashboard sets one.
- **Presets**: Overview, Usage, Quality, Focus — an empty panel is one click from useful.

Every change is drawn as it is made, as the other panels' settings are. The list is kept in the
panel's `config` as `{ kpis: [{ id, importance, show, alert }], layout, columns }`.

## A dashboard's period

Today a dashboard has a clock (one moment, shared) and each panel sets any range of its own. A KPI
dashboard needs one period for all of it.

- `store.period` — `{ span: '7d' }`, or null — kept with the dashboard as its focus is.
- A control at the right of the dashboard's top bar: Today · 7 days · 30 days · 90 days.
- A panel that has a period follows the dashboard's unless its own setting says otherwise.
- The period ends at the dashboard's clock: live, it is the last seven days up to now; scrubbed
  back, the seven days before that moment.

Views that already take a range (Time tunnel, Agent timeline, Time trends, Work list) are not
changed by this spec; they can adopt `store.period` afterwards.

## Focus

`26-focus`: where the time went in the period.

- A **treemap**: a block for each project, sized by its share of active time, its features nested
  inside. Colour is the change against the period before — more attention than before, or less.
- **Sized by** active time (the default), spend, or commits.
- Narrow, it becomes a ranked list of bars with the same figures.
- Clicking a project pins the dashboard to it, as picking one elsewhere does.

It reads `GET /api/view/focus?period=…&by=…`, from the same daily summaries.

## Testing

- Each KPI's `value` against a small seeded database: counts, a rate's numerator and denominator,
  a median over samples, a period that spans a day with no records.
- A period's rate equals the summed numerators over the summed denominators.
- The sample database (`monitor/sample.mjs`) gains summaries, so the catalog draws every KPI.
- The tile's arithmetic — change, percent, status from direction and threshold — as pure functions
  in `mockups/lib/kpi.js` with their own tests.
- In the browser: the three layouts at several widths; add, remove, swap and reorder in settings;
  the period control changing every tile.

## Order of work

1. The catalog, `kpi_day` and `kpi_sample`, the collector writing them, the two API routes — the
   usage, output and quality KPIs that need no new data.
2. The tile and the three layouts, on sample records, in the catalog.
3. The list setting, and the KPI panel's settings.
4. The dashboard period.
5. Focus.
6. New data (tokens, task sizes, time by kind), then the comparable KPIs
   that depend on them.

## Open

- **First cut.** Everything in the table, or the usage, output and quality groups first with the
  rest following? This spec assumes the order above, which lands them in that sequence.
- **Period.** One for the dashboard with a per-panel override (as written), or per panel only?
- **Score weights.** Half, three tenths and two tenths are a starting point, not a finding.
- **A day.** Summaries are by local day. A comparison across time zones would want that decided
  once; local is assumed.
