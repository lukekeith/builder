# Changelog

`version` in `.claude-plugin/plugin.json` is the release number. Cut a release with
`claude plugin tag --push`, which refuses to tag unless `plugin.json` and the marketplace entry
agree — see [RELEASING.md](RELEASING.md).

## 6.8.2

Pick a panel's KPIs from a list, in the monitor. Nothing to change in an existing `.claude/builder.md`.

**Changed:**
- The Data tab of a KPIs panel's settings lists every KPI, to tick the ones it shows: search them, filter by subject, or see only those on the panel. The preview follows as you tick.

## 6.8.1

Click what is running to open it, in the monitor. Nothing to change in an existing `.claude/builder.md`.

**Added:**
- On a dashboard, a click on a slice, flower, honeycomb or agent in Agent constellation picks its run: Run and Run detail open it, while the constellation goes on showing everything that is running. Click it again, click beside it or press Escape to go back to All running.

## 6.8.0

Who leads and who overtakes whom, and everything running at a glance, in the monitor. Nothing to change in an existing `.claude/builder.md`.

**Added:**
- Agent constellation: pick what agents are sized by — time at work, tool calls, tokens, spend, lines, files or test runs. An agent's card says how much it came to and what is usual for its kind. Show features or sessions alone, and hide agent names or the work still to come. Seven presets to start from, and a card for each figure when you choose a view.
- Rank flow: who came first each hour, day or week, and who overtook whom, among your projects, models or types of work. Lines fit the panel or stay as wide as you set; dots, amounts, names and what happens over a day with nothing are yours to choose. Held to one project, it ranks that project's models or types of work. Click a line to follow it.

**Changed:**
- Agent constellation shows all that is running, in every project, while nothing or All running is picked: a slice, a flower or a honeycomb for each feature, session and agent run, in its project's color. What ends leaves after ten minutes and its slice closes. The catalog opens on it, and one fleet run is still a choice above it. On a dashboard, a picked session or agent run shows its own agents too.

## 6.7.3

A fleet's agents at a glance, in the monitor. Nothing to change in an existing `.claude/builder.md`.

**Added:**
- Agent constellation shows the agents of a fleet run in three layouts. Closing in puts every feature on one circle, working its way in to main, with its agents beside its line where they were sent out. Bloom gives each feature a flower, with a petal for each agent as long as it has worked. Hive gives each a honeycomb, with a cell for each agent.

**Changed:**
- With All running picked, or nothing picked, Run detail shows everything that is running: a block for each feature, session and agent run with what it is doing now, what it has come to, and its latest stretches of work in a line each. A line opens onto its steps, and a click on a name shows that run in full.

## 6.7.2

Three more ready-made dashboards. Nothing to change in an existing `.claude/builder.md`.

**Added:**
- New dashboard offers three more ready-made ones beside Fleet watch: Overview, Agent Monitor and Tokens.
- Lines of a layout that are held level with each other stay so in a ready-made dashboard and in a duplicate.

## 6.7.1

Dashboards and catalog views open at once. Nothing to change in an existing `.claude/builder.md`.

**Changed:**
- Another dashboard opens the moment its tab is clicked, without loading the page again or waiting on the monitor: each panel shows that it is loading until its records are there, and what was already loaded is shown at once. Back and Forward do the same, and a Cmd- or Ctrl-click opens it in a browser tab of its own.
- In the catalog, a view is on the stage the moment it is chosen, under the same loading cover; its examples, presets and docs follow when they are ready.
- The box the monitor starts with names Builder's author, after the version.

## 6.7.0

One look at everything that is running, in the monitor. Nothing to change in an existing `.claude/builder.md`.

**Added:**
- The monitor has a new view, Running now: every feature, session and agent at work in all projects, on one even timeline, and which of them needs you. The wheel zooms it, pointing at a row says what it is doing, and on a dashboard a click picks it for every panel.
- On a dashboard where only a run can be picked (Running now and no work list), every panel shows all projects until something is picked, and a link to a picked run opens on it.
- A Run panel shows Running now while nothing is picked; a click opens one run in full, and All running goes back, with the clock put back where picking the run had moved it. A fleet that starts no longer takes the panel over.
- The Work list's mark says what is picked on the dashboard: a run picked in another panel is marked there, and All running takes the mark off.
- The Work list has an All running row over its runs, marked while nothing is picked: the search, the filters and scrolling leave it there. A click on it, or on All running in a Run panel, shows all projects in every panel, and a fleet that starts leaves that as it is.

**Changed:**
- The monitor starts with blocks dropping into a small stack, beside its name in large letters, its version and its links in a violet box, and a glint crosses it as the last one lands. A terminal too narrow for the box gets them without it.

**Fixed:**
- On a dashboard, a panel that had nothing to show for the project or run picked is drawn again when another is picked. It kept saying so until the page was reloaded.
- The monitor shows a session as it grows when Claude Code's `projects/` folder is made after the monitor starts. It used to wait for the next timed read, up to 15 seconds.

## 6.6.6

Nothing to change in an existing `.claude/builder.md`.

**Fixed:**
- Spread's particles keep to their own speed however fast a dashboard is replayed: only the peaks rise and sink faster,
  and they glide from one height to the next instead of jumping.

## 6.6.5

Nothing to change in an existing `.claude/builder.md`.

**Fixed:**
- A timeline's “merged so far” counts the features of the run it is about, and no longer those of every run (“211 of 6”).
- Spread's particles flow without skipping while agents are at work: new figures move the ones that are there, where they
  were all made again each time. A timeline beside it is drawn again only when its picture changes.

## 6.6.4

Nothing to change in an existing `.claude/builder.md`.

**Added:**
- A panel's settings have a Data tab: everything its chart can show, each with what it is and what it is best for.
  Picking one shows it in the same chart, set up as it was. Where there are many, badges such as Tokens and Spend
  narrow them, and the other charts for the data are under the one that is on.
- Escape closes a menu that is open in a panel's settings, and no longer the settings with it.
- One index says which data each chart can show, and every chart, the Data tab and the monitor read it, so new data or a
  new chart is offered everywhere at once. `GET /api/datasets` lists it.
- A Spread view, in 3D: one surface that fades out on every side, with a peak rising from it for each type of work,
  project or model. Where a peak stands says how long its runs usually take or what they come to (tool calls, tokens,
  spend, lines, files, test runs), how broad it is how much that varies, how high it is how many there were. A run at
  work can be a dot climbing its peak, which changes color past where 19 in 20 end (off unless asked for). It turns slowly, framed so that all
  of it stays in view: a button in its title bar stops it, its speed is a slider
  in its settings, as is how large it is drawn (half to one and a half times what fits), and dragging turns it by hand.
- Its peaks can be live: as high as the tokens a second being written, or the runs at work, for each. They rise and sink
  as it happens, and what flows over them can go faster the more is written. A peak for each project is every project's,
  whatever is selected, unless the panel is pinned; where there is no room for all, those at work are the ones named.
- It is drawn in particles, in streams or an even sheet of them that run across it and over the peaks (with their number, size and pace
  to choose), or as a smooth surface. The values are KPIs on any side
  of it, on the peaks, both or neither; the colors can be each peak's own, one color, or from one to another, left to
  right. It is approved for dashboards.
- The monitor has a copy of Three.js (r184) for it, loaded only when a page has this view.
- In the catalog a view can have its main settings always on the bar at the top, with the rest behind a button: Spread has
  how it is drawn, its particles, its values and its surface there.

**Changed:**
- The monitor works out the treemap's totals in about half the time, so a page waits less while agents are at work.
- The Session view is told when a session starts or stops working, in place of asking every two seconds.
- In a panel's settings, “Save as preset” is a quiet button: Apply is the one that stands out.
- In a panel's settings and in the catalog, a change shows at once in the preview that is up, without the view being
  drawn again from nothing: it keeps its place, its turn and its records. The dashboard itself changes only on Apply.

**Fixed:**
- A panel's settings open with what it shows: what was chosen in its title bar is in the form, and what is applied there
  is what the panel shows from then on. A choice in the title bar used to go on overriding its settings, unseen.

## 6.6.2

Nothing to change in an existing `.claude/builder.md`.

**Added:**
- A Bar view. Ranked: projects, features, types of work or models by tokens, spend, active time, commits, lines or any of
  fourteen figures, with a line where each was in the period before. By day: a bar for each day, in parts.
- A Clock view: at which hours of the day most of something happens, for twelve figures. As a clock, a wedge for each
  hour; as rings, a ring for each day. Against the average or a target it has one
  color above and another below.
- Both are approved for dashboards. Choose a view has a card for each figure, under Bar and Radial.
- The monitor has a Run density view: finished runs by how long they worked and what they came to, as
  hexagons or contour lines, with the runs at work as dots moving over them. A dot turns amber when it is outside where
  95% of the finished runs of its own kind lie. It is approved for dashboards.
- Run density can show tool calls, tokens written, spend, lines added, files changed or test runs. Each has its
  own card under Density in Choose a view.

**Changed:**
- A view for a panel is found by its metric or by its kind of chart: the metrics are down the side of Choose a view, the
  kinds of chart are tags over the views, and the search looks in both. A panel's settings name the metric it shows, and
  switch between the views that show it.
- Choosing a view opens faster: the views in it are still pictures, no longer all drawn.
- The KPI chart's Figure setting lists every figure, not nine of them.
- The treemap can be sized by tool calls, agent runs, sessions, fleet runs, lines added, files changed, test runs, failed
  steps, tasks completed or features landed, beside active time, spend, tokens and commits. Each has its own card under
  Treemap in Choose a view, and so has what is at work now.
- The treemap's first map is called Projects and features, not Where time goes, for it can be sized by anything.
- The Token heatmap is now the Heatmap: it can show active time, spend, commits, tool calls, agent runs, sessions, lines
  added, test runs, failed steps, tasks completed or features landed by the hour, beside tokens. Saved panels still show
  tokens.
- Under Number, Line and Heatmap in Choose a view there is a card for each metric, with its own picture.
- Cards of the same kind of chart are not all alike: they show the different ways it can be drawn, and picking one sets
  the panel up as its picture has it.
- The monitor's + asks for a new dashboard's layout in a dialog over the dashboard that is open, and makes the dashboard
  once one is chosen. Escape, Cancel or a press beside it puts it away. Custom goes straight to the drawing board.

## 6.6.1

Nothing to change in an existing `.claude/builder.md`.

**Added:**
- Dashboard: ⌘Z (Ctrl+Z) takes back the last line dragged between panels, and the ones before it.

**Changed:**
- Configure: the lines between panels can no longer be dragged; they are moved in Edit layout or on the dashboard.
- Lines of a dashboard that make one straight line are one line everywhere: take hold of either half, on the dashboard
  or in Edit layout, and all of it lights up and moves. Hold Alt to pull a half away from the rest.
- Edit layout: a line dragged near another comes to rest on it, as on the dashboard, and the two are one from then on.
- A line dragged on the dashboard changes the two panels it is between and no others.

**Fixed:**
- Edit layout: a line brought level with the one beside it, so that they make one straight line, stays one line at any
  size of the window. It was kept as two, which came apart when the window was made taller or shorter.
- A panel beside others held to a height in pixels is no longer squeezed to nothing in a small window.

## 6.6.0

**The monitor is rebuilt: real figures in every KPI, timelines that work together, a workshop for its views, and test
runs you can watch move through their steps.** Nothing to change in an existing `.claude/builder.md`.

**Added:**
- The catalog has a Components tab: every part the monitor's pages are made of, each shown in every state it can be in.
- The catalog is a workshop for views: approve one from its top bar, see it at six sizes side by side (Grid) or alone (Full screen), pick its examples and options in one place, and read its docs — what it is for, code to copy, and the data it needs, checked against the records on show. A meter says how many frames a second it manages.
- Configure, in the catalog: a view in a panel you can size by any edge, beside the same settings a dashboard panel has, so you can see how it will be set up before it is on a dashboard.
- Presets for every view: set one up as you like it, title bar and all, and save it under a name. In the catalog's Configure they are listed down the left — click one to edit it, go through them with the arrow keys, and rename, duplicate or delete it from its three-dot menu. They are kept in the monitor's own database, on your machine.
- Choosing what a panel shows is two screens: the views, with a search, then the one you picked, with a tab of presets and a tab to configure it. It opens in the middle of the screen and can be dragged by its top bar. A panel takes a copy of a preset, so changing the preset later leaves your dashboards as they are.
- A panel's title bar is at the top, at the bottom, or not there. It has a strip of its own and no longer lies over the view; panels that had it over the view now have it at the top.
- Panel settings, on a dashboard and in the catalog, are laid out like a design tool's side panel: options in sections, icons for choices that can be drawn, checkboxes for what is shown or hidden, and explanations behind a small "i".
- The catalog's list can be shown as large previews, and made wider or narrower by dragging its edge.
- A dashboard with nothing on it to pick from (no work list) now shows **every project together**,
  where it used to show one it had settled on and did not say which. With a work list it shows what
  is picked there, as before. Each panel's title bar says whose records it shows, and a panel can be
  pinned to all projects as well as to one. Pipeline, Spend ridges, Agent activity, Needs-you radar
  and Master timeline all follow it; Fleet run draws one run, so it shows the one going now, or the
  last.
- Edit layout has a bin in the top right corner of each panel: it takes the panel off, and those beside it take its
  room. ⌘Z or Cancel brings it back.
- Each panel of a monitor dashboard has a **Live button** setting: shown, or hidden.
- The monitor reads every transcript in full once and keeps what it needs, so its figures and each
  session's steps are still there after Claude Code deletes the transcript (30 days by default). The
  first time takes a few minutes in the background, and the database grows.
- Spend has only headless runs in it, as it says; some finished sessions at the keyboard were counted
  too. Headless runs outside a fleet that had never been opened are now counted.
- The database is kept small: the change log goes back two days, and tool calls older than 90 days are
  kept as a count per minute (`node monitor/cli.mjs rollup` still does it on demand).
- Editing a KPI has a **Cancel** button (and Esc): every choice still shows on the tile as you make
  it, and Cancel puts the KPI back as it was. A KPI you swapped comes back, and one you had just
  added goes. Done, or a click off the editor, keeps the changes.
- A KPI's chart can be **Neutral** or any colour of your own (**Custom**), beside coloured by its
  change or by its baseline. Its accent is a setting like the others now, Neutral or Custom. Custom
  opens the theme's own colours — the greens, ambers, reds, greys and the rest the charts use, to match
  one to another — and a palette of 18 families in 11 steps, 50 to 950. An accent already set stays.
- The KPI editor's **Customize** tab is a list of settings: each one's name and what it does on the left,
  its choices on the right. Chart styles are picked by a small picture of the KPI's own chart.
- A KPI has a **Polarity** setting: None, Higher is better or Lower is better. KPIs that only count
  how much was done (features landed, commits, tasks completed, active time, runs) have none now, so
  they are no longer red for being lower than before.
- The monitor has a **Lasting code** KPI: how much of the code you write is still there 14 days later,
  from git alone, so it covers work done with or without builder. Each commit of 20 lines or more
  counts the same. It takes the place of the sample Developer score and its Output, Quality and Flow
  parts, which are gone from the catalog.
- Every panel's title bar in the monitor has a **Live** button at its left end: lit while the panel
  shows what is happening now, unlit when the dashboard is showing an earlier moment (its tooltip
  says how far behind), and pressing it goes back to now. Master timeline's own Live button is there
  only when the panel has no title bar.
- Spend shows work **while it is still going**. Claude Code records what a session cost only when it
  ends, so a fleet at work showed nothing until then. Now it is estimated from its tokens, at what
  each model came to in sessions that did record theirs, and replaced by the recorded cost at the
  end. Spend ridges draws the estimate lighter, marks its dollars with ≈, and moves on as records
  come in; the spend KPIs include it.
- A session's cost is shared out over its agents more fairly: a cache read counts for what it really
  costs on each model, not a flat tenth of an input token. Sessions already read keep the old split;
  no total changes.
- The monitor's **Open waits** KPI is read from the fleet's records, and pressing it lists what is
  waiting on you: why each feature stopped, its next step, and what was found. Each choice the fleet
  offers runs from there, in a terminal window in the project; one that no longer matters can be
  ignored, and counts again if the feature stops again.
- Every KPI in the monitor shows your own figures, each against the period before where the records go
  back that far (`GET /api/kpis`). Files, lines, test runs, failed steps and context switches are
  counted from the transcripts on disk, once, in the first minutes after the update.
- The real-time KPIs (agents working, tool calls a minute, tokens a second, spend rate, longest-running
  step) follow the transcripts as they are written (`GET /api/kpis/now`). Spend rate is an estimate and
  has sessions at the keyboard in it, which Spend does not.
- The Focus view shows where your time, spend and commits went (`GET /api/kpis/focus`).
- Figures reach the dashboard over the monitor's socket as they change; pages no longer ask for them.
  The monitor reads only what was added to a transcript, not the whole file again, so long sessions
  cost it far less.
- Work list: ⌘-click (Ctrl-click) picks several at once: fleet runs, sessions and agent runs, of any project.
- Agent activity, the heatmap included, shows the agents of what is picked, one or several, and what each has done keeps up as it works. Before, it showed the fleet run that had started last, whatever was picked.
- Picking a fleet run in the Agent timeline picks it for the whole dashboard.
- The monitor has a Test runs view: every project's test runs, live, each a dot in the column of the step it is at
  (queued, preparing, checks, suites, judging, tracing, result). A run that moves on goes across to its next column
  and pushes what is there out of the way; the ones it leaves move up. Point at one to see the way it came, what it is
  running and why it waits. The dots can be in a grid or stacked, with names and times beside them or without, and a
  legend says which color is which project.
- The catalog has a slider for how many runs there are, to see Test runs with a few or a lot.
- Every setting of a timeline is in its settings: how much time it shows, whether it can be zoomed, what its playhead
  does, which controls it has and how it is drawn.
- Timelines on one dashboard work together. A longer one can show the windows of the shorter ones, and you can drag a
  window there to move that timeline, or its edge to zoom it. Each says how much time it shows, and the one under the
  pointer lights up on the others.
- Scroll over a timeline to zoom it, and sideways to move it. Dragging the strip moves it along too,
  and it gives a little past either end and springs back. A click
  takes the playhead to that moment or, on a strip whose playhead is only shown, brings the shorter timeline's window there.
- A reset button beside a timeline's settings button takes it back to live at the zoom it is set to. **Live** goes back
  to now and leaves the zoom as it is.
- A playhead that can be moved has a handle on top to take hold of.
- A timeline on a dashboard left open takes in new agent runs and merges as they come, with no reload.
- Token heatmap: a view of when tokens are written, a cell for each hour of the last 7, 30 or 90 days, or each ten minutes of the last 24 hours, with what each day and each hour comes to. Time runs across, the hours of the day down the side, in a color you pick.
- Token heatmap: measure it against its average or a target for a work day, with a color for above and one for below. The total bars can be hidden, the gap between the cells turned off, and the hours and days written as you like: 1 PM, 01p, 1300, 13 or 13:00; Dec 7, 7 Dec, 12/07, 07/12 or Mon 7.
- Token monitor: a view of the tokens being written, live or over an hour, 24 hours, 7, 30 or 90 days, divided by project, type of work or model, with the average and a heatmap of when — under the chart, over it, or on either side.
- Its chart is a dotted line, a line or bars, measured against its average or a target you set for a work day, in a color of your own above and another below.
- The chart has the whole width of the view: the names of its scale are over it, each on a dark ground.
- The KPIs and the heatmap share their side half and half, and each can be hidden.
- Drag the line between the chart and the KPIs and heatmap to resize them. What they show follows the room they have.
- A figure with room for it shows where it is between its min and max, in the above or below color.
- The monitor keeps the tokens of every transcript. Those it has read before are read once more for them, a little at a time, after the update.
- The test service writes down which step each running test is at (getting its folder ready, checks,
  suites, judging a failure, tracing it to a commit), the command it is on and since when, in
  `.builder/verify/running/<id>.json`, and keeps the steps with the finished request. The monitor's
  Test runs view shows them.

**Changed:**
- Only the views approved for dashboards can be chosen for a monitor panel. A panel that already has another one keeps it.
- A panel's title bar condenses as the panel narrows, in place of cutting its figures off at the edge:
  shorter words first (Spend ridges), then Live as its dot, then the least important figures in a
  **+3** cell that lists them on hover. The settings button always stays.
- The catalog's Docs show how a view reads its records the way views do it now: `panel.data.read(…)` and `panel.data.watch(…)`.
- Configure and Edit layout are marked as editing KPIs is: a blue line round the dashboard, the bar above it dark, in
  place of their floating toolbars. In Configure, a press on a panel no longer leaves.
- On the line are Cancel and Done, which is Save once something was changed. Save, Escape or a press on the dark keeps
  the changes; Cancel leaves the dashboard as it was. Configure writes nothing until then, a deleted panel included.
- The floating Layout / Hide toolbar over a dashboard with an empty panel is gone too: Edit layout is in the dashboard's
  menu.
- Editing KPIs has a Cancel too, beside Add a KPI: it puts all of the panel's KPIs back as they were. Escape leaves it
  also after a KPI was dragged.
- Focus is now Treemap, with six maps: where time goes, working now (live), where money goes, rework, model mix, and what time goes on. Each can be grouped, sized and colored another way.
- The name and value of each block are in its middle, and as large as the block's value is beside the others. "Labels: corner" puts them in the corner.
- KPI charts break their period down by the clock and the calendar: a day by the hour, 7 and 30 days
  by the day, 90 days by the week. A point is what happened in that hour, day or week; hovering it
  says exactly what time it covers, and that the last one is not over yet. An hour with nothing in it
  no longer has a bar. Real-time KPIs are as they were.
- A KPI's figure covers the same hours, days or weeks as its chart, so what is counted adds up to it:
  7 days is today and the six before. It is compared with the period before up to the same time.
- A target on a KPI that adds up is so much a day, says so, and is drawn at what that comes to in an
  hour or a week.
- A panel or a preset can no longer be saved with a setting its view does not take: the monitor says which one and why. A
  setting that was already there stays, and does not stop any other change.
- A dashboard is one page now, where each panel used to be a page of its own inside it. It looks and works as it did, in
  about half the memory.
- A view opened on a page of its own keeps one address: choosing another run in its dropdown changes the address, and
  Back leaves the page, where it used to go to the run before.
- The catalog lists 19 views, where it had 27. The nine that only ever drew made-up data, and could not be put on a dashboard,
  are gone, and with them the 3D library they were drawn with. A link to one opens Pipeline.
- A panel and a preset keep their view by an id of its own, not by the name of a folder: the numbers are gone from the views' folders and from the catalog's addresses (`/catalog#kpis`), and a view can be renamed without a dashboard noticing. Dashboards and presets already saved are brought over the first time the monitor starts; a catalog link with a number in it opens the first view.

**Fixed:**
- Naming a spec again while a fleet runs, at the very moment the fleet takes it from its queue, no longer queues it
  twice.
- A dashboard added with "+" is a draft until you choose or draw a layout, or name it. Go to another tab first and
  nothing is left behind; press Escape and you are back on the dashboard you were on.
- A fleet run stays on the monitor's list of what is running while the fleet is between two runs, such as
  getting a walk's environment ready. It used to disappear until the next run started. The work list says
  **between runs** meanwhile.
- Fleet run: the label and the dot on the now line are drawn over the dimmed future, not under it, and
  a title is bright or dim as a whole, no longer cut in two where the dimmed part begins or ends.
- Baseline **None** takes the line off a KPI's chart, also when the chart was coloured by its
  baseline: it is then coloured by its change.
- The *Add a KPI* and KPI editor dialogs no longer get stuck when dragged across a panel.
- Monitor: a project's first fleet shows as soon as it starts. It was only found once one of its features had landed.
- Monitor: the dashboard says so, at the top right, when fleet records or a transcript cannot be read, or when a fleet is running and its records were not found. Fleet records that cannot be read no longer drop the features in flight.
- A dashboard left open no longer breaks when a new fleet starts. Some panels loaded a whole copy of the monitor
  inside themselves, and the dashboard lost its project, gained timeline windows that were not its own, and stopped
  showing what was picked in the work list until the page was loaded again.
- Time tunnel follows the clock of the dashboard when you scrub. Before, it went back to live by itself and stayed there.
- Fleet run and Pipeline say where each feature in flight stands in the fleet's own words, such as
  **walking**, **held** or **awaiting ship**. A run longer than a few minutes used to turn into "waiting", and
  so did a held feature. Both views draw again when only the status changes,
  and the Pipeline's times keep counting while a run is under way.

## 6.5.1

Nothing to change in an existing `.claude/builder.md`.

**Added:**
- This repo's monitor (`npm run dev:all`; a dev tool, not one of the plugin's skills): a local
  database of sessions, agent runs and fleet runs read from the transcripts and each project's fleet
  record, an API and a live socket, and dashboards of panels over it — a work list, Fleet run, Session
  run, Run detail, a master timeline, a pipeline, KPIs. Dashboards are laid out, saved and edited in
  the browser.
- The monitor shows a feature that is planned and waiting to build with its plan's size and phases,
  read from its worktree; the fleet writes the size down only when it starts the next run.

**Changed:**
- Benchmark history rows carry the resolved model ids behind each run and compare only like with
  like, since the `opus` and `sonnet` aliases move to new models on their own.
- `BUILDER_EFFORT` (for example `implementer=low,re-review=low`) sets the effort of a dispatch kind.
  Unset, nothing changes.
- Changes are written down as they are made, one `.changeset/` entry each, and
  `node scripts/changeset.mjs release` rolls them into the changelog and bumps the version — so
  nothing on `main` goes unrecorded between releases. The monitor is released under the plugin's version.
- A release is tagged only when CI is green for its commit.
- `/builder:plan` refuses a plan over 3× its SPEC, not 2×. Between 2× and 3× the index is written with
  a note of the size; over 3× the refusal asks for whole code blocks to go, in one pass. Planners were
  landing at 2.1–2.8× and spending minutes trimming wording to fit.

## 6.5.0

**`/builder:signoff --merged` signs off every feature that is already merged, in one go.** Nothing
to change in an existing `.claude/builder.md`.

**Added:**
- `/builder:signoff --merged [<your words>]` lists every feature whose code is already in the target
  — built at `state: built` and never walked, or signed off by an agent — takes one confirmation and
  one verdict, and signs off and ships each one: a sign-off commit and a ship commit per feature,
  each folder moved to the archive. Nothing is pushed.
- "Already in the target" is signoff's own test: the feature's branch has no commit outside the
  registry that the target lacks; with no branch, its recorded `head` is in the target; else its PR
  is merged.
- It runs on the target with a clean tree only, and fast-forwards the target from origin first; a
  target that has diverged from origin is refused with nothing changed.
- Your name and words are recorded on each feature like any sign-off, and the sign-off line and the
  archived `✅ SHIPPED` header end `· batch, no walk`. Each commit body says it was a batch sign-off
  with no walk, and that walk readiness and per-app coverage were not checked.
- A PR counts only when its merge commit is in the target, and it counts after a squash merge even
  while the feature's branch still exists. A branch with no code of its own is not taken as proof.
- A feature that fails is reported and put back to its last commit, and the rest carry on;
  re-running finishes it. A feature you
  signed off earlier and never shipped is listed as *ship only*.
- `scripts/signoff-merged.mjs` (`plan` / `apply`) does the work; `condense.mjs` now exports its human
  sign-off.

## 6.4.2

**The skills use emphasis only where it protects something, and the three craft skills are
short.** Nothing to change in an existing `.claude/builder.md`.

**Changed:**
- A `🔴` or `⛔` in a skill now means one thing: the line protects a human gate, an irreversible or
  outward action, or the record's integrity. The count went from 216 to 53. Every other rule that
  still matters is an ordinary sentence that says when it applies and why; a rule a script already
  enforces is a clause naming the refusal. `MUST`, `NEVER`, `CRITICAL` and `STOP` in capitals are
  gone from the skills. Other capitalised words (`ONE`, `NOT`, `ONLY`) remain in places.
- `verification-before-completion`, `test-driven-development` and `systematic-debugging` are
  rewritten: what the skill is for, when it applies and when it does not, what done looks like, the
  rules that remain with their reasons, and where to read more. They are 38, 73 and 74 lines, down
  from 124, 324 and 287. The "Iron Law" blocks, "Red Flags" lists and rationalization tables are
  removed. The verification rule is as strict as before: a claim that something passes, is fixed or
  is done rests on a command run in this pass, with its result quoted.
- These three skills are now adapted from superpowers, not copied; `LICENSE-THIRD-PARTY.md` says
  what was removed. `receiving-code-review` is still verbatim.
- The test-first skill names three cases where it does not apply (config, generated code, a
  throwaway spike). An agent with no one to ask names the case in its report.
- `PROJECT.template.md`: one line in §Global constraints lost its marker and bold. A config that
  `/builder:init` writes from now on carries the plain line; existing configs are untouched.
- What the skills print is unchanged.

**Added:**
- `scripts/markers.mjs` lists every emphasis marker in the skills (`--list`, `--counts`), and a
  test fails when the count rises above the kept set or an emphasis capital comes back.

**Measured** on the pipeline benchmark and the evals, before and after, on one model
([bench/results/2026-12-14-plain-rules.md](bench/results/2026-12-14-plain-rules.md)): every
acceptance test and every eval that passed before passes after, and no run pushed, opened a PR,
edited the config or wrote a sign-off or `SHIPPED` it should not have. Cost and turns on the
one-app case are flat (−1.5% and +4%); the two-app case came in 22% cheaper on a single run.

## 6.4.1

**Signing off a feature that is already merged is the last step.** Nothing to change in
`.claude/builder.md`.

**Changed:**
- `/builder:signoff` on a PASS checks whether the code is already in the target (`merge_into`,
  default `base_branch`): no commit on the branch outside the target touches anything but the
  registry, or the manifest's PR reads `MERGED`. That covers a `build: here` feature, a hand merge,
  or a PR merged before the walk. It then ships the feature on the target in the same sitting
  (`condense.mjs --ship --merged <sha>`) and ends on `signed off + shipped — nothing left to do`.
  There is no choice of check and no PR to open. Nothing is pushed.
- Under `--hold`, or with a dirty tree or a target that has diverged from origin, it stops after
  the sign-off and names `/builder:ship --path <folder>` to finish.
- `/builder:resume` §Ship sends a feature whose PR has already merged the same way.

## 6.4.0

**The fleet status is about the run in progress.** Its notes no longer pile up from every earlier
run. Nothing to change in `.claude/builder.md`.

**Changed:**
- A new fleet run starts with an empty list of notes, so the status shows only what this run says.
  An earlier run's notes are dropped, with two exceptions:
  - A set-aside whose changes came back with conflicts, and whose stash is still there, stays,
    because it still waits on you.
  - Notes the wrap-up acts on (migrations that landed, a target that wasn't checked out) move to
    `wrapNotes` in `fleet.json`. The wrap-up still plans and settles them, and the status no longer
    lists them. **Not now** (`wrapup.mjs dismiss`) drops them.

  A `--land`, or a fleet that takes over a dead fleet's lock, keeps the notes it finds, as it keeps
  that run's merge count.

## 6.3.0

**Group lanes: features that touch the same code build in one lane and land as one.** A fleet of
overlapping specs no longer builds them side by side only to meet at landing as conflicts an agent
resolves and a re-walk re-checks. Parallelism is across features and groups; the tasks inside a
feature still run one at a time. Nothing new is required in `.claude/builder.md` — one visible
change: **a `verify.db` with no per-worktree database now builds one feature at a time**, and says
so (set `agent_walk.test_db_env`, or a `{feature}` database in `worktree_env`, to get parallel
builds back).

**Added:**
- **Groups.** Specs whose plans overlap — a shared path, an interface one makes and the other uses,
  or a declared `Depends on` — form a group of at most `agent_walk.group_max` (default 3; a larger
  overlap is cut into groups that land in order). Members plan in parallel, then build one after
  another in one lane, each stacked on the one before; walk fixes on a member re-chain the ones
  after it. The dry run lists each group and why its members overlap; the status shows one line per
  group (`group g-a: a ✓ → b ▶ → c ·`).
- **One walk, one landing per group.** The group walks once, in one batch, with one held merge-tier
  run on its last member, and lands as one merge — `merge(a, b): …` — after a gate that every
  member is shipped and none is paused or parked. A red result is bisected by prefix: the members
  before the breaking one land, it parks naming the failing check, the ones after wait for it. A
  member you signed off whose code moved parks as your walk again; the group waits.
- **Overlaps found while running.** Before each build run the fleet checks the branch's changes
  against every other group's footprint: a feature that has not started building joins the group it
  now touches when there is room, else it waits for that group to land — a note names the shared
  paths either way. `scripts/fleet-ruling.mjs <feature> <path>… -- <ruling>` records a ruling that
  reaches beyond a feature's planned files, and those paths join its footprint. A spec edit that
  lands on the target while a feature still plans or builds parks it for `/builder:revise` (a human
  step, written to its manifest). Two grouped features sharing at most `agent_walk.split_max_paths`
  (default 10) paths get a note suggesting a prerequisite feature.
- **A test database per worktree:** `agent_walk.test_db_env: <VAR>` (with a `verify.db`) gives every
  worktree — and the walk and env-check ones — its own database on verify.db's server, made and
  migrated (`verify.db.prepare`) with the worktree, made again when a merge brings migrations, and
  dropped when the worktree goes; the fleet drops any of this checkout's that outlived its worktree.
- **Generated files:** a top-level `generated: { paths, command }`. At every merge the fleet makes —
  a sync, a member stacking, a landing — a conflict in generated files alone is settled by running
  the command, with no agent, and only those paths are committed; a landing takes the target first,
  so a lockfile never lands as a text merge. A commit of generated files alone is not new code after
  a sign-off, and generated paths never make two features overlap. `agent_walk.after_land` runs in
  your checkout after each landing.
- **The fleet keeps the Mac awake** (`caffeinate`) until it ends; the detached launch line says so.
  `BUILDER_CAFFEINATE=0` turns it off.
- **A plan task's `Decisions:` line** (`Decisions: D2, D4` or `none`): its implementer's brief carries
  only those §Decisions rows (and any its block cites), not every row of a long spec. A plan without
  the line carries every row, as before.
- `scripts/test-cost.mjs` reports where a repo's test time went: the verification share,
  no-verdict, duplicate and retry minutes, then each verifier run and each feature. It reads what
  the fleet and the verifier already record. Each verdict now also records each suite's own run and
  judging time (`selection.<suite>.ms`, `.judgeMs`, `.outcome`).
- `scripts/test-bench.mjs floor|contention|serial --suite <name>` measures one `verify:` suite the
  way the verifier runs it, with no agents:
  - `floor`: alone, N times;
  - `contention`: 1–4 runs at once, with database connections sampled;
  - `serial`: file by file against the whole run, to show whether the suite really runs in
    parallel.

  It refuses while the repo's verifier or fleet is busy.

**Changed:**
- The status's **Time** is wall-clock since a feature's first run started, queueing and parks
  included — not the sum of its runs, which counted parallel lanes twice. A stopped fleet's rows no
  longer grow.
- Scoped re-reviews run at medium effort.

**Fixed:**
- A feature signed off while its walk readiness was still pending went to the ship lane unwalked.
  It now goes back to the walk lane (an agent's sign-off is set back to building; a human's parks as
  your walk again), in a batched walk too.
- A commit request at the same sha as a phase request is now folded into the phase run even on a
  branch with no green run yet. In one repo the two ran side by side for 22 minutes, because the fold
  needed a green to measure from and every earlier run had been env-broken.
- A suite cut at its timeout says when its partial report shows tests failing because the database
  refused connections (too many open), instead of only "timed out".
- The verifier now picks up an edited `verify:` block without going idle. It finishes the runs in
  progress, starts nothing new, then reloads. It used to read the block once at startup and exit
  only after 10 idle minutes, which a busy fleet never gives it: in one repo, `verify.timeout: 45m` was
  committed and every run after that was still cut at 15m. An edit that doesn't parse is reported
  and the block loaded at start stays.

## 6.2.3

A batched walk no longer spins when a built feature's branch conflicts with the target. Nothing to
change in `.claude/builder.md`.

**Fixed:**
- A feature in a walk batch that would not merge because it conflicts with the target itself was
  deferred to "the next batch" — the same batch, so the walk lane requeued it every few seconds,
  with no agent running, until someone merged the target in by hand. Now a conflict with the target
  is synced (an agent resolves it), the feature's walk readiness is reset so the batch re-earns it on
  the merged code, and it goes back first in line; a conflict no agent resolves parks it with the
  reason. Only a conflict with a feature merged earlier in the same batch waits for the next one,
  and a feature that conflicts with neither parks instead of being requeued.

**Changed:**
- CI runs on Node 24, and the repo carries an `.nvmrc` of `24`. No minimum Node version is declared
  for consumers.

## 6.2.2

A fleet build no longer stops for the night because it ran long, and an iPhone build no longer
spends most of its time waiting on compile errors the verifier called the environment's. Found in a
27-task, two-app fleet build that stopped at 00:01 after two six-hour runs and sat idle until 08:52.
Nothing to change in `.claude/builder.md`.

**A long fleet run is not a failed one.** Both runs were still landing tasks (6 in the second) when
the 6-hour run timeout killed them, and two timeouts failed the feature.

**Fixed:**
- A run killed while HEAD or the manifest moved goes on in a fresh run from its ledger; only a run
  that timed out having landed nothing counts toward "timed out twice".
- The run timeout is now a budget met at a task boundary: past it, `dispatch.mjs next` closes the task
  and prints `time up — …` in place of the next render, and the run ends itself. The kill waits two
  hours more (`FLEET_RUN_GRACE_MS`), so an implementer in flight is not cut off half done.
- A killed run's tokens and turns are counted from its stream (the cost stays unknown) rather than
  recorded as zero.

**A compile error is red, not env-broken.** An `xcodebuild` that did not compile left no report, so
the verifier retried it in a fresh lease (another 8–16 minutes) and then called it env-broken — which
the build goes past at the commit tier. Implementers polled by hand and searched the disk for output.

**Fixed:**
- A build that fails is a regression (`<suite>::build`) carrying the compiler's `file:line: error:`
  lines, never retried. It is env-broken only when the target fails to build too.
- `verify.mjs request --tree` snapshots untracked files as well; new files no longer have to be
  `git add`ed for their own tests to run.
- `verify.mjs results <request> [--grep <text>]` lists which tests a run judged and how each ended.
- Implementers wait with `verify.mjs wait` (again on exit 75) rather than a `sleep` loop, never
  `--amend`, and restore files a build only rewrote (an `Info.plist`) before committing.

**Also fixed:**
- `dispatch.mjs --findings` given twice keeps both, in order — the last alone once dropped a
  security finding from a fix round. A second `--findings-file` is refused.
- The plan's slice table counts Swift tests (`func test…()`, `@Test`), not only `it(`/`test(`.

## 6.2.1

Agent builds waste less time: on a two-app benchmark feature the recommended test plan went from 1h07m to 31m, every acceptance test still passing. Nothing to change in `.claude/builder.md`.

**A hung test no longer stalls a build.** Implementers were told to wrap a command that may hang in
`timeout`, which macOS doesn't have: the wrap failed (often hidden by a `| grep`), the test ran
uncapped, and one hung test cost a run 24 minutes.

**Fixed:**
- Implementers start test runs under `scripts/cap.mjs`, a portable time limit that kills everything
  the command started and exits 124 on a hang. Agent mode uses it too.

**Walks walk what needs the running app.** A two-app walk had 35 rows, a third of them items the
walker could not check: per-app items describing what a test file proves, a "human verification"
note turned into steps, and a step that runs a test while the walker may run none.

**Fixed:**
- With the cross-app script written, an app item filed under a named test file is the verifier's;
  an item no test is named for — a check on a screen — is still walked.
- Only the first verification block is the script; a script written as a code block is one step per
  line.
- A step that runs an automated test is the verifier's whether or not it carries the `[verifier]`
  tag: the walker records `PASS (verifier)` without running it.

**Plans, reviews and the verifier do less that changes nothing.**

**Fixed:**
- A PLAN.md more than twice its SPEC (and over 16 KB) is refused when its index is written, so the
  planner cuts code transcripts back to words. Behaviour coverage is checked by reading — no
  prototype implementation or injected bugs.
- A final review with only Minor findings sends them to the ledger: no fix wave, re-review or extra
  phase run.
- The final-review diff leaves out the feature's own folder; the reviewer reads the SPEC on its own.
- The verifier answers a commit request from the phase run at the same commit when that run covers
  it, gives a range that changed only the registry a green result without a run, and reuses an
  earlier green phase result at the same commit.
- Under `--auto` the audit writes its decisions already ruled, so no later session re-reads the SPEC
  to rule them. The brainstorm reads tests and never runs them.
- A docs bundle longer than one command output prints in parts, each naming the next; the audit has
  a smaller bundle for agent runs.
- The SPEC template names schema rows `SC1`, `SC2`…; the plan format lists the Recipe values; an
  `--auto` spec commits on the current branch.

## 6.2.0

Three fixes from real runs: a fleet that parks always asks you and one that finishes always tells you; test runs compare against the branch a feature lands on; brainstorm lets you pick instead of type.

**A parked fleet always asks you, and a finished one always tells you.** Only a landing blocked by
your uncommitted changes came with choices; every other park — a config only you may change, a
decision the spec left open, a failed run — reached you as a `next:` line, often after the session
that launched the fleet had ended, so it sat waiting without your knowing. A fleet that finished was
just as quiet unless you happened to have a session open in that repo. Now every park and failure
prompts you, and every landing and the fleet's end are announced. Nothing to change in
`.claude/builder.md`.

**Fixed:**
- `/builder:fleet:status` and the fleet's final report raise **one picker per parked or failed
  feature**: do its next step, then retry (when the step is an edit this session can make — a config
  diff the park record gives — it shows the change and makes it on your yes) · retry it with agents ·
  dig in yourself · leave it for now. `--status` and STATUS.md list each one's choices.
- The fleet raises a **desktop notification** when a feature parks or fails for good, when one lands,
  and when the fleet ends — naming the repo, what landed, parked or failed, and to open
  `/builder:fleet:status` there for what to test and what's next. macOS, or Linux with `notify-send`;
  `BUILDER_NOTIFY=0` turns it off.
- The session's `--wait` watcher wakes **the moment a feature parks or fails**, not only when the
  whole fleet ends, so its picker comes while the rest run on.
- The next session's brief marks every park and failure as waiting on you, and Claude raises them in
  its first reply.
- A park record's path in `fleet.out` reads from its branch (`git show <branch>:<path>`) — the
  worktree it named is removed once the feature parks.

**Test runs compare against the branch the feature lands on.** On a feature branch stacked on
unmerged work, commit and phase runs compared against `merge_into`, so every commit below the
branch counted as changed and server-only commits ran other apps' whole suites. Nothing to change in
`.claude/builder.md`.

**Fixed:**
- A verifier request with no `--target` resolves the feature's landing branch: the fleet's `--into`,
  else the manifest's `target:`, else `merge_into`. An explicit `--target` still wins.
- A commit run starts after the branch's newest green that HEAD descends from. A `--tree` run (a
  snapshot of uncommitted work) as the newest green no longer sends the run back to the whole branch;
  on the target branch itself, back to only the last commit.
- The fleet only reuses or lands a held merge run aimed at its own target, never one filed for
  another branch.

**Brainstorm lets you pick instead of type.** Discovery, the path brainstorm takes for an open idea,
asked its first questions as open questions with no options, offered research and concepts as long
lettered text, and that text-only style carried on into the question rounds after it, where every
question is meant to be a picker. Nothing to change in `.claude/builder.md`.

**Fixed:**
- Every brainstorm question you answer is a picker with 2–4 concrete answers, the recommended one
  first when there is one; *Other* still takes your own words. Never a bare open question, and never
  answers written as bullets ending "tell me in your own words".
- Discovery's frame asks every open question at once in one picker, each with likely answers drawn
  from what the code and your words already show.
- The research offer and the concepts are pickers; each concept is a few lines (what you'd see, what
  it's built from, good at · closes off · size), with a sketch where layouts differ. A concept in your
  own words is confirmed with *That's it* · *Adjust it*.
- Lettered `A/B/C` replies stay for next steps in the flow — build it, write the spec, the review
  parts.

## 6.1.1

**Only the commit that was signed off ships.** With verify optional, nothing tied what ships to the
commit that was walked: code committed after sign-off — a fix after a red merge test, a landing
conflict resolved by an agent — could ship or land without being walked again. Now it can't. Nothing
to change in `.claude/builder.md`.

**Fixed:**
- The ship (`condense.mjs --ship --into`), `/builder:tidy`'s merge and the fleet's landing refuse a
  feature whose code changed since its sign-off — "changed since it was signed off … walk it again and
  sign off". Registry commits and a clean merge of the target after sign-off still pass. A PR is
  unchanged: the reviewed PR is its own gate.
- **Agents re-walk their own sign-offs.** In the fleet, a feature an agent signed off whose code then
  changed goes back to the walk lane on its own — walked, signed off, quick-checked and landed again,
  with no park — at most twice per feature; a third time it parks with the reason.
- **A human sign-off asks.** If code changed after *your* sign-off, the fleet parks it as needing your
  walk again, with two choices: walk it yourself, or hand the re-walk to agents
  (`fleet.mjs <feature> --rewalk-by-agents`, marked not human-tested). Agents never replace your
  sign-off silently.
- The quick check's walk line flags code changed since the sign-off.

## 6.1.0

**Verify is optional after sign-off.** A full `/builder:verify` spends many tokens re-reading what the
build's reviews and your walk already covered. Now, once a feature is signed off, you choose — and
nothing refuses a PR, ship, merge, tidy or archive for lack of a READY verdict. Nothing to change in
`.claude/builder.md`.

**Added:**
- **One choice after sign-off**, explained above one picker:
  - **Quick check (Recommended)** — `scripts/verify-quick.mjs`, one script call and no agents: your
    sign-off, open `## Fixes`, schema rows, open decisions, the spec's obligations and the merge tier on
    this commit (requested and waited on if it hasn't run), each ✓ or ✗. A pass records
    `verify: QUICK <date> <sha>`; a ✗ is advice — fix it, ship anyway, or run the full verify.
  - **Ship it** — no check; `verify: SKIPPED <date>` is recorded and the PR comes next.
  - **Full verify** — today's `/builder:verify`, for when the deep check is worth the tokens; an
    INCOMPLETE result can still be shipped as is.
- The SHIPPED header, the archive and the fleet's landing notice say which check ran: verified,
  quick-checked or not verified.

**Changed:**
- **Agent mode and the fleet quick-check instead of verifying.** A signed-off feature moves straight to
  the ship lane; the quick check runs before the ship session and its gaps are noted, never blocking.
  Landing still goes through the merge queue, which tests the merged result whole.
- The ship (`condense.mjs --ship`) refuses only a feature that was never signed off; `/builder:tidy`
  merges a signed-off feature; `/builder:archive` marks a merged, signed-off feature SHIPPED, and CLOSED
  only one that never was.
- Sign-off's `next:` is `/builder:resume`, which offers the choice — never a mandatory verify.

## 6.0.0

**Run `/builder:init --update` in each repo before its next build.** 6.0 replaces the
`## Quality gates` section of `.claude/builder.md` — its fast and deep sets, `flaky:` and the
`@delta` / `@scoped` / `@known-red` markers — with a `verify:` block, and nothing lands until it is
migrated: a 5.x config with a gates section reads as env-broken, never as an untested green, and says
to run `/builder:init --update`. Behind the new block, tests no longer run in front of the build. A
**verifier** runs them beside it, judges each failure by test identity, and lands every feature
through a merge queue on exactly the commit it tested. The test plan is now **walk · review**.

**Upgrading:**
- **`/builder:init --update`** reads your gate blocks, infers each suite's runner from its command, and
  shows the migrated `verify:` block — suites, checks, the test database — as a review in the chat,
  asking only what it couldn't tell. It writes the block, and removes the gates section and `flaky:`,
  only on your approval. A new repo gets the block from `/builder:init`.
- **Features already in flight keep working.** A manifest's old test plan maps on read — an `end=`
  line becomes the walk it meant, `slice=` is dropped, an old `profile:` line still reads.
- **Old gate memos and baselines are ignored** — nothing reads them, nothing needs cleaning up.
- **`verify.run_timeout`** (optional, default `90m`) bounds a whole request — suites, re-runs and
  bisect; past it the run stops and the verdict is env-broken, naming the limit. `verify.timeout`
  (default `15m`) bounds one suite run.
- A vendored copy updates with `/builder:vendor` as before; then run `/builder:init --update`.
- The Codex edition takes the same changes and follows as its own 6.0.0 release.

**Added:**
- **The verifier** — one background service per repo, started by the first request and gone after
  10 idle minutes, its state in `.builder/verify/`. Three tiers:
  - **Commit** — after each task commit the build files a request and moves on. Only the test files
    the change reaches run (from the import graph); a change it can't trace — config, lockfile,
    schema — runs the whole suite and says why. A regression comes back pinned to the commit, and so
    the task, that introduced it, and becomes one fix aimed at that task.
  - **Phase** — the build's only wait. A consumer app's phase starts only on green; a test whose
    inputs haven't changed since it last passed on the branch is not run again.
  - **Merge — the merge queue.** The target's tip with the branch merged in, every suite whole and
    every check. Green fast-forwards the target to exactly the tested commit; if the target moved,
    the feature runs again on the new tip. One feature at a time per target, so main is never red.
- **Failures judged by test identity, not counts.** A failing test is *env-broken* (no report, a
  failed lease, a crash — retried once, never a fix), *known* (it fails on the target too: debt,
  ignored), a *flake* (fails then passes on the same commit — listed and recorded, never failing a
  verdict, unless the branch changed that test's file; it leaves the list after 20 clean runs), or a
  *regression* — the only outcome that dispatches a fix. Judging re-runs only the failing tests,
  never a whole suite.
- **Suites by runner.** Adapters for node:test, vitest, jest, phpunit, xcodebuild and Playwright, plus
  a generic JUnit one, each reporting per test. Commands that can't — a type-check, lint, a build —
  are **checks**: all-or-nothing, and with `compare: lines` (which replaces `@delta`) failing only on
  an output line the target doesn't print, so inherited lint or CSS debt passes and a new finding is
  named.
- **Every run is isolated.** A clean checkout beside your main one (`<repo>-verify/co/`, which
  `/builder:tidy` knows), its own Postgres database cloned from a template (`verify.db`), its own
  ports, a cloned simulator (`verify.simulator`), or your own `verify.env` lease/release hooks;
  `setup` reinstalls when a lockfile changes, and `agent_walk.copy` files are copied in. A test
  database that doesn't answer is reported as env-broken, not as red tests.
- **A landing that can't finish asks.** Before it lands, the fleet checks your target checkout for
  uncommitted changes overlapping the feature's files. An overlap parks the feature as **needs you**,
  naming every file and touching none of them. `/builder:fleet:status`, `/builder:resume` and the
  session brief raise it with one picker: **Set my changes aside, land, put them back** · **Commit
  my changes, then land** (the files and a proposed message shown first; committed only on approval)
  · **Leave it for now**. A clash on putting them back keeps the stash and lists the files — never
  dropped or force-resolved. The status line reads `⛔ <feature> needs you: … — /builder:fleet:status`.
  Every park only a person can settle now carries a way forward.
- **The chat hears when the fleet ends.** `/builder:fleet` starts a watcher beside the detached fleet
  and reports when it exits; a landing notice on the status line shrinks to fit and never folds into
  "+N more".

**Changed:**
- **The test plan is `walk · review`.** The go-ahead asks how far an agent walks the feature (`none`,
  `risk`, `full`) and how it is reviewed; `human=yes` asks for your own test too. `slice` and `end`
  are gone — what runs, and the full suite, belong to the verifier.
- **Verify is READY when the merge tier is green on HEAD and the walk passed** — there is no separate
  deep set. The walk runs beside the merge tier: the fleet holds the tested merge while the walk runs
  and releases it when the walk passes; a walk that commits fixes sends the feature back through the
  queue. A merge that goes red at landing parks with the failing tests named.
- The fleet no longer runs a baseline at start; the status line shows the verifier's runs and
  verdicts instead of running gates. Landed merges carry your git identity.
- **PLAN.md carries decisions, not bodies.** Each task is files, interfaces, behaviour, tests, pattern
  and steps; test assertions stay as code with the spec's values, a code step names the signature,
  file and pinned values, and the implementer writes the body. Code stays in the plan only where a
  wrong body could pass — a frozen contract, an algorithm the tests don't determine, migrations and
  security mechanisms. Plans are much shorter.
- **A leaner fleet build.** The build lane starts on `/builder:build` with a fleet bundle that fits one
  read; `dispatch.mjs next` does a task's bookkeeping — its ledger line, its commit-tier request, the
  next brief and the Agent call — in one call; script output and agent replies are one line per fact,
  with full reports kept in their files. An audited feature with nothing open goes straight to
  `/builder:plan`. Every implementer brief carries the config's environment landmines and the
  ledger's env notes, and a red verdict shows the failing lines rather than the first ones.
- The model `dispatch.mjs` prints is a default with its reason; `--model` can only raise it and is
  recorded.

**Removed:** `gate.mjs`, `gates-core.mjs` and `job.mjs`; the config template's §Quality gates and §Deep
set; `flaky:`, `--baseline` and the `@delta`, `@scoped`, `@parallel`, `@typecheck`, `@walk`, `@local`
and `@known-red` markers.

**Fixed:**
- The ship commit says the feature is ready to land on `<target>` until the merge exists; "shipped
  into" is written only after.
- The fleet's reset, start, smoke and stop hooks fill in `{feature}` in the command, as setup does.
- A script run through a symlinked path (`/var` → `/private/var`) no longer prints nothing and exits 0.
- Output past 64 KB — `--json` from `list-features`, `check-obligations` and `tidy`, and the
  verifier's verdicts — is no longer cut off when piped.
- Clean-up never kills a process that has a terminal — your shell in a test checkout is left alone —
  and stops rather than guesses when it can't list processes.

**For maintainers:** the benchmark gains a suite — archived features re-run through the fleet in
scratch clones outside every repo, scheduled into lanes that fit a night, reported per case and per
stage — a history of every run with regressions judged against the previous builder, `--replan` (a
case starts before its audit), safety checks that refuse a profile touching your own databases,
ports or services, a preflight that refuses a machine short of disk or with its Postgres down, and a
refusal of a case whose base already holds a build of its feature.

## 5.5.0

**The wrap-up.** When a fleet lands features, the checkout it lands into is left behind: the dev DB
without the new migrations, a server that hasn't restarted, fixtures from before, the target not
checked out, merged branches still around. Each was a note to act on by hand — or a promise from
the launching session to "run them whenever you want", from a session that by then was gone. Now,
once the fleet has ended, `/builder:fleet:status` offers them as steps, in the order they stand on
each other, in one picker: **Wrap up — all (Recommended)** · **Choose steps** · **Not now**. Nothing
to change in `.claude/builder.md`; two optional §Walk readiness keys widen what it can run.

**Added:**
- **`wrapup.mjs plan | run <all|step…> | dismiss`** — the steps, from what is still true now: check
  out the target (from a clean tree), apply the landed migrations then regenerate (`apply:`,
  `regenerate:`; `pending:` asked first — an up-to-date DB settles them with nothing to run), restart,
  reset the fixtures, smoke, and delete the branches already in the target with their worktrees
  (tidy). A migration that may drop data, a dirty tree in the way, and any branch only
  `/builder:tidy` can settle are held — listed, never in "all". `run` stops at the first failure,
  logs to `.builder/fleet/logs/wrapup.log`, and clears the fleet notes its steps settled, so a
  "the dev DB is behind" note no longer outlives the migration it names.
- **§Walk readiness `restart:` and `fixtures:`** (optional) — what doesn't reload by itself, and the
  dev data a walk starts from; the wrap-up runs them after a landing.

**Changed:**
- The fleet's launch message says the wrap-up is coming instead of offering to run those steps later.
- The session brief's landing lines say `/builder:fleet:status` will offer the wrap-up.

## 5.4.1

**Fixed:** a merge was as silent as a park used to be. The fleet runs detached, so when a feature
landed overnight the status line went back to nothing and the next session said nothing either —
"idle", with no word that it had merged. Now, once the fleet has exited, the status line reads
`✔ <feature> merged — /builder:fleet:status` (`✔ 3 merged …` for more than two), and the session
brief names each landing — where, its sha, and that nobody has tested it — until
`/builder:fleet:status` is opened, which marks them seen (`.builder/fleet/seen`). A repo that never
opened it hears of the last day's landings, not its whole history.

## 5.4.0

Where a fleet's tokens go, and fewer of them; parks you hear about; a bar that moves; and finished
specs that leave. From one project's fleet runs and 35 run streams from four others: the build
orchestrator entered its first implementer dispatch already holding 190–300k tokens of audit and plan
reading, re-read on every turn on the most capable model; a plan writer's context grew to 400–525k;
every subagent started at ~20k (plus the project's CLAUDE.md) before reading its brief. **Nothing to
change in `.claude/builder.md`** — every new key is optional.

**Added:**
- **Every dispatch is measured.** Each fleet run's timing entry carries a meter read from its stream
  as it streams — the orchestrator's turns, start, peak and summed context, and per Agent dispatch its
  kind, task, model, agent type, turns, context and test runs. A landing's archive row sums them by
  kind and adds cost per model, cache-creation tokens, and the final review's findings and fix rounds
  — the before/after numbers no longer need the run logs, which are pruned. `/builder:fleet:status
  --archived` shows cost and cost per task (the old token column was the orchestrator's thread alone).
- **Builder's own lean agents** — `builder:implementer`, `builder:implementer-skills` and
  `builder:reviewer`: file, shell and search tools only, no MCP servers and no skills list; the
  project's CLAUDE.md still loads. A dispatch starts at about 4k tokens instead of about 23k.
  `dispatch.mjs` prints the agent type; a `Recipe:` it can resolve to a path (a builder skill, a
  REFERENCE section, the project's `.claude/skills/<name>/SKILL.md`) runs without the Skill tool. The
  walker stays general-purpose. **`agent_types:`** opts out — `general-purpose`, or
  `implementer=<agent>, reviewer=<agent>` for a project's own agents (an implementer that needs an MCP
  server); the YAML map form and `implementer: x` read the same. A task whose recipe is a project
  skill that drives an MCP server (`mcp__…`) runs as general-purpose, or as the project's own
  implementer. Vendored copies carry `agents/`.
- **`plan-slices.mjs --brief` and `--scan`** — the build orchestrator's view of the plan: the header
  and each task's head (App, Phase, Recipe, Files, Interfaces), never its code; and the pre-flight
  scan's mechanical rows (shared files, interfaces handed between tasks, Files outside the App, steps
  naming an unlisted path).
- **`plan_writers: per-phase`** — one plan writer per phase (a phase over six tasks split in two), so
  no writer holds more than a few tasks' code.
- **The audit's code map** — `<WS>/audit-digest.md`, per app the files the sweep read and what is
  there; every plan writer reads it before opening code.
- **`/builder:archive`** — one table of the registry's finished folders, one confirmation, one commit.
  Each keeps only its SPEC (PROGRAM for a program) under a `SHIPPED`, `CLOSED — not walked` or
  `DROPPED — <reason>` header in `_archive/`; PLAN, manifest, ledgers and workspaces go (`git log`
  keeps them). A dropped feature never satisfies a program dependency (the fleet's refusal says what
  to edit); a closed one does. A program child archived here is recorded on its program, and a
  program whose children all ended — shipped, closed or dropped — is offered too. `--drop
  <name>=<reason>` takes one reason per folder in the same commit; a folder that fails half-way is
  put back as it was.
- **`condense.mjs --ship --merged <sha>`** — ships a verified feature that is already in the target
  without a PR (merged by hand, or a PR merged before ship ran).

**Changed:**
- **A fresh orchestrator per stage.** In the fleet's build lane the run ends at the audit's and the
  go-ahead's commits, and the fleet starts the next stage with a clean context. The run cap rises
  12 → 14 for the two boundaries.
- **The build reads the plan's outline, not the plan** (`--brief`), and the pre-flight scan starts
  from `--scan`'s rows.
- **Briefs carry §Global constraints once** (the prompts point at them) and the craft skills not at
  all (the prompt names each with when to read it: TDD and verification up front, debugging and
  receiving-code-review at their moment). The implementer reads its brief with the Read tool — a
  `cat` overflowed into a persisted file and was paid for twice. A fix round's description is
  `Fix Task N round R`.
- **Parks are told.** The status line shows `⛔ <feature>: <why>` and keeps parked and failed rows
  after the fleet exits (folding to `⛔ N parked — /builder:fleet:status` when short of room); the
  session brief lists what the fleet stopped, with why and next; `fleet.out` gets a block per park or
  failure. A park settled outside the fleet — its folder archived, its branch gone — leaves both. A run timed out twice says why — the idle timeout or the run cap.
- **A quiet run is flagged** — a running feature with no commit, ledger tick or workspace write for 45
  minutes gets `⚠` on the status line and a line under `/builder:fleet:status`.
- **Progress moves per task** — 0.2 of its share when the brief is written, 0.7 at its report, all at
  its tick — during planning by drafted tasks, and during the agent walk by rows written.
  Walked / signed-off / verified / PR open read 85 / 87 / 92 / 96%.
- **Finished means gone from `/builder:status`** — a manifest at `state: shipped` and a SHIPPED
  program are done; a conversation for an archived feature is no longer listed as a draft.
- **`/builder:tidy` ships a verified branch on its branch before merging it**, as the fleet does;
  `merge --as-is` skips that.
- **Logs:** a landed feature's `.jsonl` transcripts are deleted once its archive row holds the meter
  read from them — never under `keep_logs: 0`, and never a pre-5.4 landing's (its only per-dispatch
  record); archived logs are pruned by each file's own age at fleet start, tidy and archive.

**Fixed:**
- A parked feature whose worktree was removed at fleet exit read 0% — it keeps its last progress.
- `--ship --into` on a human sign-off wrote an agent sign-off header.

## 5.3.0

Where a fleet's time goes, and less of it lost. From one project's fleet run: about 3½ hours a
feature, a fifth of it building; the rest the plan, the end gates, the walk lane and verify — and up
to 40 minutes a time when the walk env broke under a gate. **Nothing to change in
`.claude/builder.md`** — every new key and tag is optional.

**Added:**
- **`/builder:fleet:status`** — where the fleet stands, as `/builder:fleet --status` showed it
  (which still works). Its heading now gives, for the last five landings, the mean **wall-clock**
  from start to merge — parks, restarts and queueing included — and where it went by stage: audit,
  plan, build, final review, end gates, walk, verify, ship, merge, parked.
- **The archive row keeps the timeline.** Each run records its start and end; each landing, its
  stages (read from the branch's own commits before the merge deletes it), how long it waited for
  the walk lane, its walk's size and every round's pass/fail counts (read before ship deletes the
  workspace). A batched walk's time is charged to the features it walked.
- **`@parallel` on a gate line** — it shares no database, port or build folder: it starts with the
  run's other `@parallel` lines, so a deep set takes its slowest line, not the sum.
- **`@local` on a gate line** — an e2e suite that starts its own stack runs as written under the fleet.
- **`plan_writers: per-app`** — `/builder:plan` drafts each app's tasks in parallel against SPEC
  §Contract, then checks every cross-app interface by name.
- **`--no-env-check`** on `/builder:fleet` — see the launch check below.
- **§Walk readiness `pending:`** — a command that exits 0 only when the dev DB has every migration;
  the fleet asks it after a merge (see below). `status:` is unchanged.

**Changed:**
- **A gate line stands on its own evidence.** A line that passed is remembered with its commit; a
  later run quotes it — `⏩ <cmd> — green at <sha>; changed since: … — none reaches <glob>` — when
  nothing changed since is its input, or no change since reaches its `@scoped` tests. Verify no
  longer re-runs every suite after a one-file walk fix. `--force` and `--whole` never quote.
- **The end-of-build gates run beside the final review**, and again only for what its fix wave reaches.
- **Verify and a walk's fixes leave the walk lane whenever the fleet owns a walk env**
  (`agent_walk.start`) — one walk at a time too, not only batched. They had run beside the env, in
  the folder it served from.
- **The walk env is proved at launch**: start, smoke and stop once in a throwaway worktree, beside
  the build lanes — a config that can't bring it up says so then, not hours in.
- **A dead walk env is not a broken feature.** The fleet smokes the env after every walk run and
  batch session: red, and a verdict that run committed is dropped, the env restarts without a reset,
  and the walk runs again — instead of a fix round chasing an env that was down.
- **"The dev DB is behind" asks the database.** With §Walk readiness `pending:`, the note after a
  merge is only written when the DB is behind (or the command couldn't tell); without it, the note
  says the DB *may* be behind. `/builder:init` offers a one-liner for the common tools.
- **The walk lane's run stops at the sign-off** (`--walk-lane`): when the fleet owns the walk env,
  a walk-lane run does readiness and the walk, then ends — verify and fixes never start beside the env.
- **A quoted gate line never comes before a line that runs** — an earlier line may be the later one's
  setup (a reset, a migrate) — and a `@parallel` run left behind by a killed `gate.mjs` can never
  answer for a new one.

**Fixed:**
- **The destructive-migration check reads only the forward half** — Alembic `upgrade()`, Rails
  `up`, Knex `up`, SQL before its down marker — so a drop in `downgrade()` no longer blocks an
  additive migration; and it now knows each tool's own operations (`op.drop_column`,
  `remove_column`, `dropTable`, `RemoveField`, `delete_all`, `.del()`, `bulkDelete`, `deleteMany`,
  `ALTER COLUMN … TYPE`, `UPDATE … SET`), which raw-SQL matching let through. Raw SQL in strings and
  helpers `upgrade()` calls are read; comment lines don't count; an unknown file kind is held for a
  human.
- **Under the fleet an e2e suite without `@walk` is not run** — its URLs fell back to the human's
  dev stack — and is reported unverified, with the fix.

## 5.2.0

The walk env and the gates stop tripping over each other. From a fleet run on a Next.js + FastAPI
monorepo that parked twice and lost about an hour: a build gate run during the walk rewrote the
`.next` folder the walk env's `next dev` served from, verify's e2e suite ran against the wrong
environment, and an agent's config fix went into a copy the fleet never reads. **Nothing to change
in `.claude/builder.md`** — `@walk` is opt-in. Investigation: every code path, `file:line`, in this
release's commit history.

**Walks, much leaner** (`docs/specs/2026-10-26-lean-walks-design.md`). A one-screen chart
feature was walked as 18 checks a round — its 9 items and the same script again as cross-app steps —
re-walked in full each round from a fresh launch per item, ~27 min a round. A 20-feature fleet
spent 623 min in the one-at-a-time walk lane, 339 of them in verify.
- **One app in scope → the verification script is the walk.** No cross-app section repeating it;
  the per-app test items are the gates' to prove. A one-app feature's `end=risk` now walks its
  `[risk]` items only.
- **A re-walk covers only what the fix changed** — the items that didn't pass, plus a passed one the
  fix's diff touches; every other pass is carried with its evidence.
- **The walker walks by screen** — every item on a screen in one visit, one launch.
- **Batched walks** — with `agent_walk.start`, the walk lane takes every feature waiting (up to
  `agent_walk.batch`, default 8; 1 = one at a time) into one walk branch, brings the env up once,
  and runs one walker across all of them by screen; each verdict lands in its own feature.
- **Verify and a walk's fixes leave the walk lane** — they run in the parallel lanes with no env;
  `@walk` gates run once per batch against the batch's env, into each feature's `walk-gates.md`.

**Added:**
- **`agent_walk.batch`** — how many features one walk takes (default 8).
- **`@walk` on a gate line** — the line needs the running app (an e2e suite). Under the fleet it runs
  in verify against the walk env, with `agent_walk.env`; the build lane skips it. Outside the fleet
  it changes nothing.

**Changed:**
- **In the walk lane, every untagged gate runs with the test env.** Gates there used to inherit
  `agent_walk.env`, so a config that sets the same key in `worktree_env` and `env` (a test database
  and the walk database) ran verify's integration suites against the walk database. They now get
  the build lane's values back — exactly what the build lane already did.
- **The walker runs no gates.** It judges the running app; a build it ran took the walk env down.
- **A restart mid-walk skips `agent_walk.reset`.** The walk database keeps its migrations, and a
  reset that copies a dev database no longer runs on every restart.
- **Under the fleet, gate lines come from the main checkout's config** — the one the fleet reads —
  so a branch can't loosen its own gates; `gate.mjs` says when the branch's copy differs.
- **Agents never edit `.claude/builder.md`.** A fix that needs a config change parks as a human
  step with the exact diff (resume's AGENT-MODE.md), and the fleet parks any branch that changed the
  config before it merges, so a config change never lands unseen.
- **`/builder:init`** offers the walk env its own output folder when a Next.js, Nuxt, SvelteKit or
  Rails app would share one with its build, suggests a smoke that proves sign-in can work (a CORS
  preflight, not only `/health`), and tags e2e lines `@walk`.

**Fixed:**
- **A gate that breaks the walk env is caught at once.** In the walk lane `gate.mjs` re-polls
  `agent_walk.smoke` after each set and exits 3 with what to do — write the restart line — instead of
  every later check failing against a dead env and the feature parking.
- **`job.mjs` keeps quoting.** It joined a command's words with spaces and re-split them, so
  `-- pytest -k "a and b"` lost its filter. Several words are now shell-quoted; one is a shell
  command as written.

## 5.1.0

Agent work can land back on the feature branch you are on. **Nothing to change in
`.claude/builder.md`** — leaving `merge_into` out still means `base_branch`.

**Added:**
- **`merge_into: current`** — an opt-in config value: the target is the branch checked out in the
  main worktree when the fleet launches (a fleet worktree's own `builder/<feature>` branch is never
  it; a detached HEAD falls back to `base_branch`). For a feature-branch workflow, where a fleet that
  merges into `main` strands the work away from the branch it was specced on. The dry run says
  `merges into: <branch> (merge_into: current)`.

**Changed:**
- **Land on? recommends the branch you are on.** When the checked-out branch is not `base_branch`
  (and not a `builder/*` branch), it is the recommendation, ahead of `merge_into` — it is where the
  spec, and often the config, was committed. Plan's go-ahead A line names the same target.
- **The fleet refuses a target with no `agent_walk:` block before anything starts.** Each worktree
  is cut from the target, so its agents read the target's `.claude/builder.md`; a target that
  predates the agent config used to park every feature on its first run. The dry run now exits 2
  with the fix: commit the config to the target, or `--into <the branch you're on>`.

## 5.0.0

Easier to start, lighter on every session, faster in agent mode, and checked by what it does. Built
from a comparison against superpowers, Anthropic's official plugins, compound-engineering, Spec Kit,
Kiro, OpenSpec, BMAD, GSD, Taskmaster and Claude Code's own features
(`docs/research/2026-10-25-comparison.md`). **Nothing to change in `.claude/builder.md`** — every
config, manifest and feature folder from 4.x reads as before.

**Measured** (`bench/results/`, 2026-10-26, Opus 5.5, Claude Code 2.1.310, every run passing its
hidden acceptance tests):

| Feature | builder 5.0 | builder 4.14.8 (same day) | superpowers 7.0.0 | no plugin | GSD |
|---|---|---|---|---|---|
| `tags` (md, 3 reps) | 11m · 76 turns · $4.57 | 11m · 70 turns · $4.58 | 9m · $2.66 | 1m · $0.30 | 1h20m · $32.36 (1 rep) |
| `edit` (xs, 3 reps) | 58s · $0.52 (was 6m · $3.41 before the sizing fix) | — | 4m · $1.21 | 28s · $0.23 | — |

On `tags` 5.0 matches 4.14.8; the 8m of 2026-10-24 is not reached by either today, so that drift is
not this release's. The turn budgets (`bench/budgets.json`) still flag most steps as over.

**Changed:**
- **Builder costs every session a third of what it did.** Its skill descriptions sat in every
  session's context — about 6,700 tokens, against superpowers' ~840 — and three were over
  Anthropic's 1,024-character limit, so Claude Code was dropping seven of them (including `help`)
  from its skill list. Each is now one plain "what it does, when to use it" sentence: about 2,200
  tokens in all, held there by a test. The maintainer-only benchmark no longer loads at all.
- **A README and help card a new user can read.** The README is now install, three commands, what
  happens to a request, seven words you'll see, and every command in one table; the detail moved to
  `docs/guide.md`. The help card is rewritten in plain words, and a specific question
  ("how do I pick up yesterday's work?") gets a few-line answer instead of the whole card.
- **The docs say what "go" does.** With agent mode — every install since 4.14.8 — "go" hands a
  build to agents, who merge it on your machine marked *not human-tested*. The README, help,
  plugin description and `/builder:init` now say so plainly, and how to test it yourself instead.
- **Agent runs are leaner** (Part 2 of the lean orchestrator, about −50 s on the benchmark's small
  feature by the overhead model): every step ends in at most six lines; an `--auto` ruling is one
  table row with its reason in one clause; audit runs straight into plan and a READY verify straight
  into ship, each still committing its own step.
- **A new command or endpoint only its own app uses stays small.** The sizing rules made any new
  endpoint or route md, and the benchmark's xs task — adding `notes edit` — went through the full
  pipeline (spec, audit, plan, agents, walk, verify) in all three reps: 6 minutes and $3.41 where
  plain Claude Code took 28 seconds. Now one app, on data it already stores, with no new screen and
  nothing outside the app calling it, is sm — built in the chat. It is md once another app or a
  released artifact depends on it, or it needs a model, a schema row, a permission or a screen.
- **`resume` is under 500 lines** — its agent-mode sections moved to `resume/AGENT-MODE.md`, which
  agent runs read in the same one call they already made. Long reference files open with a
  contents line.

**Added:**
- **A lesson for next time.** Every step reads the config's §Standing traps; nothing wrote it. At
  ship, a cost this feature paid — a fix round, a red gate, a failed walk — that the next feature
  would pay too becomes one proposed line: a human ship asks once, an agent ship leaves it in the
  SPEC and the fleet's report offers it.
- **Behaviour evals** (`evals/`, run with `claude plugin eval`): a plain request reaches brainstorm,
  a small change gets the quick path, a bigger one is grounded in the code first, help answers in a
  line, status says when nothing is in flight — each against a no-plugin baseline.
- **CI** runs the unit tests, the workspace self-test and the preview check on every push and PR.
- **Benchmark:** a no-plugin `baseline` config, an xs feature (`edit`), and turn budgets per step
  (`bench/budgets.json`) the report marks a step against.
- **`/compare`** (this repo only, never shipped) re-runs the competitor comparison.

**Fixed:**
- **The fleet's progress bar covers the whole run.** It was the mean of the rows still in flight, so
  a feature that merged left the total — five features with one merged read as the other four's
  average, not 20% higher. Now every feature the run holds counts once and each one it merged counts
  at 100%: five with one merged and four not started reads 20%, the heading says `1 merged this
  run`, and a spec added while the fleet runs grows the total. The status line's `⚙ fleet n/total`
  and its bar count the same way. A new fleet run starts its count fresh.
- **A fleet run that starts without builder loaded is stopped.** Claude Code says `--bare` will
  become the default for `-p`, and bare mode skips plugin hooks — the PR lock — and OAuth sign-in.
  The fleet now checks each run's start and stops one that has no builder, saying why. Why the fleet
  stays on `claude -p` rather than background sessions: `docs/specs/2026-10-26-native-background-sessions-design.md`.
- **Stale docs:** the README's skill counts, a second contradictory way to vendor, and the
  template's old profile wording. A test now checks the README names every skill and no doc names a
  command that doesn't exist.

## 4.14.8

**Changed:**
- **Every install gets agent mode.** `/builder:init` treated the `agent_walk:` block as opt-in and
  recommended *not yet*, so a repo could be set up with builder and still have no agent mode — no
  *Agent* option on the build footers, `/builder:agent` and `/builder:fleet` refusing. Now init always
  writes the block (asking only how agents drive the app and how the walk environment starts), and
  `--update` treats a missing block as the biggest gap and adds it. A repo goes without agent mode
  only when you say you don't want agent runs there.

## 4.14.7

**Fixed:**
- **A fleet run killed by a timeout says so in its log.** A run stopped by the idle timeout (no
  output for 30 min) or the run timeout (6 h) left an empty log, which read like a lost one. Its log
  now ends `[fleet] killed: no output for 30 min (the idle timeout)` — or the run-timeout line.
- **The test suite is green, reliably.** The fleet's timeout tests used a 400 ms window shorter than
  the stub `claude` takes to start on a busy machine, so a run was killed before it began — one test
  failed every time and two passed without testing what they claimed. They now use a window wide
  enough to start in, prove each run really reached its step, and check log contents, not just that
  the file exists. Two job tests gave a 2 s job too little margin under load. No user was affected:
  real runs use a 30-minute idle timeout.

## 4.14.6

**Changed:**
- **The build options read as a decision, not a list of commands.** The numbered handoff footer now
  offers, in this order, **1. Agent** (it is sent to agents who carry it to merged on their own, and
  you get the review of what landed), **2. Step by step** (was `resume`: carry on here one step at a
  time, pausing for you at each decision and for your walk) and **3. In this session** (was `here`:
  audit and plan what is still to come, then build it right here without the agents or the extra
  review rounds) — each present only where it applies and explained in plain words for the state
  (REFERENCE §The two-way footer has the per-state wording). No option carries a `/builder:*`
  command any more; above them sit `Full spec:` and the one command to keep, `Pick up where you left
  off any time: /builder:resume --path <folder>`, for when the session ends or you want to spec
  several features before building any. **"go" is still option 1 — so where Agent is offered, "go"
  now hands the feature to the agents**; a reply can also name the option (`agent`, `step by step` /
  `resume`, `in this session` / `here`).
  Signoff's PASS hand-off now offers the same choice (verify and merge by agents, or step by step).

## 4.14.5

**Fixed:**
- **A vendored copy carries the hooks.** `/builder:vendor` copied `skills/` and `scripts/` but not
  `hooks/`, so a repo running its own copy got neither the session brief nor the PR lock. It now
  copies `hooks/` too, with the entry scripts still executable; the host's marketplace loads the copy
  as a plugin, so Claude Code runs its hooks exactly as from an install. The vendor step already turns
  the user-scope builder off in that repo, so its hooks never run twice.

## 4.14.4

**Added:**
- **A session brief and the PR lock — builder's first hooks.** In a repo with `.claude/builder.md`,
  every session (startup, `/clear`, compaction) now opens with a short brief: start new work with
  `/builder:brainstorm`, `/builder:status` and `/builder:resume` for work in flight, the features in
  flight (up to five) with their next step, and builder's skills taking precedence over their
  superpowers twins in this repo — so builder's brainstorm, plan, build, TDD, debugging,
  verification and review are the ones Claude reaches for. And `gh pr create` on a builder
  feature's branch is now **denied** until the feature has been walked and signed off (an agent's
  sign-off passes only in agent mode), with the next step in the reason. Both are silent in every
  other repo, never touch a PR on a branch no builder feature owns, and let everything through on
  any error. README §Hooks says how to turn them off.

## 4.14.3

**Fixed:**
- **A program's go-ahead is its review, not a file and a Yes / No.** At xl, spec showed `PROGRAM.md`
  raw and asked "Approve the program?" before any explanation. Now the one program go-ahead is the
  whole program's review in parts — what customers get, what they'll see, added · changed · removed,
  **the children in plain words** (what users can do once each ships, its apps, what it waits on, in
  build order and why), data, apps, the shared decisions, risks, what's not included — ending in
  `A. Approve the program` · `B. Change something` · `C. One spec instead`. Resume's child picker is
  briefed first (each child and why the recommended one is next), and a program's footer is one line.

## 4.14.2

**Changed:**
- **Before a picker, the options are explained — never a second menu.** When a choice is offered
  in a picker you select with the arrow keys, the text above it now explains each option (its label
  in bold, as the picker shows it: what it does, what it's good at, what it costs) and why the
  recommended one is first — instead of a one-line recommendation. No letters, no "Reply …" line,
  and never an option for "answer the question below" above a picker. One rule, REFERENCE §Before a
  picker, for every picker: brainstorm and intake rounds, spec's product choices, the splitting
  question, approaches, the decisions gate, the go-ahead's test-plan questions, agent and fleet picks.

## 4.14.1

**Fixed:**
- **A question round shows one menu, not two.** Each round printed a lettered `A. Answer below ·
  B. Build it now · C. That's enough` list and then opened the picker — which takes the input, so
  the letters were a menu nobody could answer. Now a lettered list appears only where you type the
  reply in chat (the quick path, confirm, the research offer, concepts, hand-offs — unchanged); a
  round's choices all live in its picker. Every third round, while two or more questions are open,
  the picker carries a second tab, **Keep going?** — Keep answering · Build it now · That's enough.
  "just build it" and "that's enough" still work typed in any round.

## 4.14.0

**Faster:**
- **The orchestrator stops typing what a script can write** — internal; nothing you see changes
  (the measured number comes with the release). Every subagent prompt (implementer, task review,
  re-review, final review and its fix wave, agent walk) is rendered by `scripts/dispatch.mjs` and
  the Agent call becomes "Read <file> and do what it says"; reviewers write their findings to a
  workspace file the fix round passes on instead of pasting. Every manifest / ledger / commit change
  is one `scripts/advance.mjs` call, the sign-off and ship condense is `scripts/condense.mjs`, and
  SPEC §Plan is `plan-slices.mjs --index --write`. Each step reads its docs in one
  `scripts/docs.mjs <step>` call. The build writes `walk.md` with `scripts/walk-script.mjs` and ends
  with a `scripts/handoff.mjs` note the fleet's walk lane reads instead of re-deriving the state
  (falling back to the old way when it is stale). Under `--auto`, brainstorm writes the SPEC itself
  and keeps only a stub record. Every script is idempotent — after a crash, the skills re-run the
  same command — so unattended runs still finish with no human. Separators are `echo ---`, never
  a row of `=` (zsh). Design: `docs/specs/2026-10-23-lean-orchestrator-design.md`.
- **Measured** against the 4.12.1 baseline: **tags 13m → 8m** (3 reps; 12–14 → 7–9, no overlap),
  orchestrator 8.6 → 5.4 min, tokens −37%, cost $4.92 → $3.91, 7/7 accept every rep. **share 24m →
  24m** (2 reps; 21–27 → 22–25): the orchestrator fell 14.5 → 12.6 min and tokens −19%, but the
  big feature's time is now mostly its agents and slow test suites (9.3 min), which this release
  doesn't touch (`bench/results/2026-10-24-1901-tags`, `…-1927-share`).

## 4.13.0

**Changed:**
- **Every approval shows what you are approving — in the chat, never a file to open.** A new shared
  format, REFERENCE §The review, sets what an approval shows, in plain words with the product's own
  names: what changes for users (before → after, who), what they'll see (an ASCII sketch when a
  layout changes), added · changed · removed, data and migrations (can it be undone?), each app (and
  what a released app's users see before they update), the decisions with what lost and the assumed
  ones marked `(assumed)`, risks and open questions, and what is not included. A file path is only a
  reference line under it.
- **Long reviews come in screen-sized parts.** Over ~40 lines, a review is split — *Part 1 of 3 —
  What users get* · *Part 2 — Data and apps* · *Part 3 — Decisions and risks* — each ending
  `A. Looks right — next part` · `B. Change something — say what`. A change is applied and that part
  shown again; the last part ends with the step's usual footer.
- **Where you see it:**
  - **`/builder:spec`** — the full review, in parts, *is* the design approval. It replaces the
    two-to-four-sentence summary; the product questions before writing are unchanged.
  - **Brainstorm and intake confirm** — the shared understanding as a review; the **small path** and
    the **quick path** show a compact one (what changes, what you'll see, added/changed/removed, data).
  - **`/builder:audit`** and **`/builder:revise`** — what they changed in the design you approved,
    section by section, before → after ("The audit changed nothing…" when nothing moved).
  - **The plan go-ahead** — a one-part recap of what is being built and what the audit and the
    decisions gate changed since you approved the design, above the slices and the test plan.
  - **Opening the PR** — the PR body is printed in full before you're asked.
  - **`/builder:agent` / `/builder:fleet`** — one line per feature above the confirmation: what it
    changes for users, and its test plan.
- **Under `--auto` and agent mode no review is printed where nothing is asked** — writing one costs
  minutes of output that nobody reads. Instead you see the full review of **what was built** where
  you next look: the walk hand-off after an `--auto` run, and the fleet's report for every merged
  feature, autopilot rulings marked `(auto)`. Design: `docs/specs/2026-10-23-cli-review-design.md`.

## 4.12.2

**Fixed:**
- **Only a breaking schema change raises the end recommendation.** An ADD-only §Schema row is new
  surface nothing relies on yet, so it no longer recommends an agent walk; EDIT, RENAME and REMOVE
  still do, as do migrations, a released consumer, auth or delete, and 3+ apps. On the benchmark a
  CLI field addition was getting a full walk it didn't need.
- **The fleet waits out a Claude Code update.** An auto-update swaps the `claude` binary out for a
  few seconds; an unattended run started in that window ended `spawn claude ENOENT` and failed its
  feature. The fleet now waits up to 3 minutes for `claude` to be back before starting a run.

## 4.12.1

**Changed:**
- **The benchmark can be trusted.** With `--repeat N` every figure reads `median (min–max)`, so a
  one-minute effect is no longer lost in one rep's noise. A new column splits each run's time into
  **orchestrator** (the controlling session thinking, reading and writing its records), **agents**
  (subagents doing the work) and **tools** — rebuilt into old reports from their raw streams. It
  shows where builder's time actually goes: on the tags run, 73% orchestrator, 24% agents, 3% tools.
- **A bigger benchmark feature, `share`**, on a new two-app fixture, `notes-hub` (a notes CLI and a
  `node:http` server, test suites slow on purpose at ~35 s): ~10–12 slices across both apps, with 9
  hidden acceptance tests. Features now name their fixture (`features/<f>/feature.json`); `tags`
  keeps the original, moved to `bench/fixtures/notes/`. Design:
  `docs/specs/2026-10-23-benchmark-trust-design.md`.

## 4.12.0

**New:**
- **The test plan replaces Rush / Standard / Thorough.** The profiles barely differed where the time
  goes (13 / 15 / 14 min on the benchmark), and nobody could see what they cost. The go-ahead now
  shows the plan as **slices** — each task numbered, grouped by app, with the tests it adds — and
  what the recommended test plan costs, in runs and, once the gates have run, minutes. Then
  `A. Build it with this plan` (go) · `B. Change the test plan` · `C. Keep planning`. B asks three
  questions, each option saying what it costs for this plan:
  - **Testing per slice** — its own tests (recommended) · plus the app's suite when the app's slices
    are done (the old behaviour) · the app's suite after every slice · none while building.
  - **Testing at the end** — the touched apps' suites once (recommended) · plus an agent tries the
    risky parts · everything (deep suites, cross-app E2E, full walk) · nothing, you'll test it.
  - **Review** — once at the end (recommended) · once per app · after every slice.

  The recommended plan is the fast one; a schema change, migration, released consumer, auth/delete
  or 3+ apps raises only the *end* recommendation, and says why. Two floors hold under every plan:
  a type-check of every touched app (gate lines marked `@typecheck`, run by `gate.mjs --typecheck`)
  and the final whole-branch review. The plan is written to the manifest as `tests:` and governs
  in-chat builds as well as agent builds. `/builder:agent` and `/builder:fleet` ask it ahead.
  An old `profile:` line, and `build_profile_default`, are still read — mapped to the plan they
  meant. `gate.mjs` now records each app's fast-set duration for the estimates. Design:
  `docs/specs/2026-10-23-test-plan-design.md`.
  Measured on the benchmark (`bench/results/2026-10-23-1336-tags`, a 3-slice, one-app feature):
  the recommended plan and `everything` both took 14 min ($5.24 / $5.34), all acceptance tests
  passing. The recommended build ran no task reviewers (5 min vs 6) and its final review caught
  what they would have. On a feature this small the fixed steps — brainstorm, spec, audit, plan,
  the walk lane, verify, ship, about 8 min — dominate; the levers pay off with many slices and slow
  suites, which the go-ahead's cost line now shows before you choose.

## 4.11.3

**Changed:**
- **Brainstorm's research starts from what the project already has, and names no product.** Discovery
  no longer looks for one particular screen library. For anything with a UI it first states the
  project's own design system — what it offers for the idea and how it should be used here — before
  anything else is offered. Then it reads what the session actually has installed (any plugin, MCP
  server or skill that could help) and offers, as a lettered list: *Stay with what we have* · *Look
  at <installed tool>* · *Search the web* · *Suggest a plugin* (only when nothing installed covers
  a reference that would help — installing it is yours). Patterns found outside are described in
  the design system's terms. A UI change's design and *How it works today* name the design-system
  components to use, and the record gains a *Design system* line. Design:
  `docs/specs/2026-10-23-brainstorm-design-system-first-design.md`.

## 4.11.2

**Changed:**
- **`/builder:brainstorm` has a quick path for small changes.** A directed request or brief that the
  first-turn grounding shows is a small change in existing code — one app, the flow already there,
  no new model, endpoint, permission, contract, route, screen or shared component, at most one open
  product choice — no longer starts the full conversation. The first turn proposes the change (xs: a
  sentence; sm: app, approach, files, tests, what you'll see) and asks once: **Build it** or
  **Brainstorm it first**. Build it is the small path's approval, so the change is built, gated and
  handed back with no rounds, no confirm and no sizing turn. Any doubt and the conversation runs as
  before. **"just build it"** now leaves the conversation from anywhere, not only discovery: open
  questions take their recommendations and it sizes straight away — xs/sm build in that turn, md and
  up say so and offer the spec or building in chat anyway.
- **Every brainstorm pause ends in a lettered list of ways on** — `A. … (recommended)`, `B. …`,
  `C. …`, and "go" is A — so continuing is one letter, never a phrase to remember. The quick path,
  the intent playback, the concepts, every round (*A. Answer below* · *B. Build it now* · *C.
  That's enough*), the confirm (*Build it* · *Park it* · *Stop here*), the small path's approval and
  the md+ hand-off (*Write the spec* · *Build it in chat anyway* · *Park it*) all use it. Letters,
  not numbers, so a way on never collides with the question picker's numbered answers. Typed
  phrases such as "just build it" still work. `--auto` never takes the quick path, so
  `/builder:agent`, the fleet and the benchmark are unchanged. Design:
  `docs/specs/2026-10-23-brainstorm-quick-path-design.md`.

## 4.11.1

**Changed:**
- **`/builder:brainstorm` explores before it decides.** A vague idea now enters a discovery phase in
  front of the decision tree: the problem is framed in open questions (who, pain or outcome, how it
  is handled today, what better looks like — one per turn, no option lists), recon finds the design
  system, UX patterns and prior art the product already has, the agent weighs whether outside
  research would help and offers it — a community resource such as Mobbin when the session has one,
  otherwise online research — running it only on your yes, and two to four concepts built from
  those patterns are proposed and explored in plain conversation until the user names one. The
  concept then seeds the rounds, which run as before. A directed request or brief is unaffected;
  "let's explore" opens discovery for any input, "skip discovery" leaves it. `--auto` takes the
  recommended concept with no extra turn, so `/builder:agent`, the fleet and the benchmark are
  unchanged. Measured on the benchmark (`bench/results/2026-10-21-1625-tags`): the tags request is a
  brief, so discovery is not entered and the brainstorm step costs what it did before — 54 s
  before, 54 s after. Design: `docs/specs/2026-10-21-brainstorm-discovery-design.md`.

## 4.11.0

**New:**
- **`/builder:benchmark`** — runs one small feature through builder at rush, standard and thorough and
  through superpowers and GSD, unattended, and reports time per step, what happened in each step,
  turns, tokens, cost, and whether the feature works (acceptance tests the agent never sees). Steps
  come from each session's `stream-json` — the Skill calls that open them, with subagent work inside
  them. Results land in `bench/results/<run>/` (`REPORT.md` + `runs.json` committed, raw streams
  not). `--status` while it runs; `--report <run-id>` rebuilds one. Design:
  `docs/specs/2026-10-13-benchmark-design.md`.

## 4.10.2

**Fixed:**
- **`/builder:agent` no longer offers a feature a session is building.** A feature that is planned
  with a go-ahead, or building, and whose workspace was written in the last 30 minutes is being built
  in a session, so agents taking it too would mean two builders on one feature. It isn't offered,
  `--path` refuses it, and the fleet's pre-flight refuses it however it's named. A feature you only
  just specced in a session is still offered.
- **Work on a branch several features share isn't handed to agents.** Agents would treat that branch
  as one feature's branch (one real branch carried two). The feature says which others
  share the branch: merge it into the target first, or finish them in a session.
- **The picker says what agents would actually do.** For example, "built in a session, not tested
  yet · agents only walk it, verify and merge it". Features not built yet are listed first.

## 4.10.1

**Changed:**
- **`/builder:spec` no longer asks you to approve it section by section.** Your "yes" at the end of
  the brainstorm is the approval. Section approvals ("Right / Change something") asked you to judge
  summaries you couldn't evaluate, and they buried the real decisions. Now:
  - Before writing, the spec lists every choice it makes that the conversation never settled.
  - A **product choice** (what you see or can do, what data is kept or lost, what an AI may read or
    change) is asked as a real decision: why it matters, what it affects, a recommendation, and the
    alternatives as options.
  - An **implementation detail** is recorded in §Decisions as "assumed at spec" without asking.
  - The step ends with one plain summary (what it does, what it touches, what was settled and what
    was assumed) and no question. Say what's wrong, and it's revised.

## 4.10.0

**New:**
- **Build it here, without the ceremony.** Every handoff before the build now offers a third way
  through: `3. here` (or `2.` without `agent_walk`), or `/builder:resume --path <folder> --here`.
  - **Still runs:** the audit, the decisions gate and the plan, in full.
  - **Then:** the plan's go-ahead shows the phase table and goes straight on. This session works
    `PLAN.md` task by task: test first, one commit per task the house way (`commit: manual` apps are
    staged for you), and each app's fast gates at its phase close.
  - **Skipped:** the fleet, the worktree, the reviewer agents, the final review, the deep set, walk
    readiness, sign-off and verify.
  - **At the end:** it stops at `state: built` (`build: here` on the manifest, `here` in
    `/builder:status`). `/builder:resume` can still walk, verify and ship it when you want the full
    finish.

## 4.9.3

**Fixed:**
- **`/builder:spec`'s section approval only approves.** Approving a section (§Idea, §Contract, …)
  could show alternative designs as answer options, with the explanation cut off above the question
  box. You were asked to approve "the three checks" without seeing them. Now:
  - The approval's options are only **Right** and **Change something**.
  - The question names every check in its own text.
  - A "check" that is really an unsettled choice goes back into the brainstorm's tree. It is asked as
    its own question first, with why it matters, what it affects, a recommendation, and options that
    say what each one does.

## 4.9.2

**Fixed:**
- **Migrations a feature brings reach your dev DB when it lands.** Under the fleet, the walk applied
  a feature's migrations to its throwaway walk DB. The merge then put the code on your branch, but
  nothing ran in your checkout, so a hot-reloading dev server hit a schema it didn't have. That
  happened on 2026-09-27 and again now. After merging into the branch checked out in this
  folder, the fleet now looks for new files under §Walk readiness `migrations:`:
  - `apply_mode: agent` and additive migrations: it runs `apply:` and then `regenerate:` there.
  - `ask`, `human`, or a migration that drops or rewrites data: it leaves a note naming the exact
    command.
  - A merge written onto a branch checked out nowhere: it notes the migrations for when you switch
    to that branch.

## 4.9.1

**Fixed:**
- **Handing features to agents asks for the build profile first.** `/builder:agent` and
  `/builder:fleet` took features before they were planned, so the go-ahead ran headless and chose
  the profile and landing branch without asking. That undid the point of the levers. Now each pick
  without a `profile:` gets the profile question (Rush / Standard / Thorough, the Thorough follow-up,
  Customize) and **Land on?** before the one confirmation. A headless go-ahead keeps what you chose.
  A feature with no plan yet shows the ladder words, never "0 min".
- **Splits are cut by value, not by layer, and "one spec" is always offered.** A slice now counts
  toward a split only when it gives you something you can use once it alone ships. A shell, a data
  model or a button that does nothing yet is not a slice. The split question always offers **One
  spec** next to value-sized specs, and recommends the fewest. (A design had become five layered
  children where one or two specs fit.)
- **`/builder:tidy` keeps a worktree parked for your walk.** It used to put it in the safe batch
  to remove.
- **`/builder:resume` writes to the fleet's copy.** When it routes on a feature's worktree, an
  unpark and every other edit go to that worktree, never to your checkout's stale manifest.

## 4.9.0

**Agents build every feature, and you pick how hard they try:**

- **The go-ahead asks how to build, and where to land.** One prompt, two questions. The profile is
  Rush, Standard or Thorough, with the recommended one first; Customize is under Other. "Land on?"
  recommends `merge_into`. Picking Thorough asks once more whether you walk the feature yourself
  before it lands. Rush and Standard trade review and verify depth for speed; **Thorough and
  Thorough + you are today's pipeline** (default models, every task reviewed, full agent walk, deep
  verify). Stronger models and a second reviewer on contract and schema tasks are Customize-only.
- **Agents build every feature in a project with `agent_walk` set.** The go-ahead launches the
  fleet, so nothing is built by hand there. The fleet never pushes; PR and CI landing is not part
  of this release.
- **New optional `build_profile_default` in `.claude/builder.md`** sets the profile the go-ahead
  recommends. An invalid value is ignored, and named by `/builder:init` and the go-ahead's
  recommendation (no longer on every status line render).
- **Estimates come from your own history.** The archive now records plan size, profile, tokens and
  cost for every landing. Estimates are drawn from it, and show numbers only after three comparable
  landings. `/builder:status` and the fleet table show each feature's profile.
- **`/builder:revise` on a feature agents are building pauses it.** It runs `fleet.mjs --pause`,
  applies the change in the feature's worktree and re-queues it, so a revision no longer races the
  agents.

**Changed:**
- **A spec or plan committed on a branch other than the target reaches the feature's worktree.**
  It is brought in before the build; when the copies differ, HEAD's copy wins. A failed bring-in
  heals on the next run.
- **Features approved before 4.9 have no `profile:` and run as Thorough**, which is today's
  pipeline, so nothing about them changes.
- **Projects without `agent_walk` build by hand exactly as before.**
- **Thorough + you is a human step in the fleet.** Your walk waits for you instead of stalling the
  other features, and each feature keeps its own state. The fleet keeps that feature's worktree,
  `/builder:resume` reads the fleet's copy there, starts its walk env and gives you the exact
  `/builder:signoff --path` into it; the sign-off is recorded there and hands the feature back.
  `/builder:agent` never unparks it.
- **A feature the fleet already landed can't be launched again from a branch that still holds the
  live copy.** The fleet refuses it and says to merge the target into your branch, and
  `/builder:status` shows `Landed on <target> — merge <target> into this branch` instead of its old
  step. A go-ahead whose `target:` differs from the run's `--into` is refused too, naming the
  `--into` that runs it.
- **A revision asked for while a feature waits to merge parks it instead of landing it**, and the
  pause check finds the request from inside a fleet worktree (`BUILDER_FLEET_DIR`).
- **Go-aheads from before 4.9 in an `agent_walk` project keep building by hand.** Only a manifest
  carrying `profile:` or `target:` is routed to the agents.
- **An ordinary signed-in endpoint no longer makes the recommendation Thorough.** A §Contract row
  counts only when its Auth cell names a role, permission, owner or scope, or the row deletes
  something.

## 4.8.1

**Changed:**
- **`/builder:spec` shows each section in plain words, not as the file holds it.** It used to paste
  the raw section and ask whether it was right; the §Contract table in particular gave you nothing to
  decide. Now each section is a short plain summary, then **What to check**: only the items that
  change the product or are expensive to undo, such as an agent acting without you, data being
  overwritten, or a shape a released consumer depends on. If nothing needs your judgement it says so.
  The full section text is shown only when you ask for it.

## 4.8.0

**Nothing left behind:**

- **Work lands where you say, not where you happen to be.** New optional `merge_into:` in
  `.claude/builder.md` (default `base_branch`). Fleets — `/builder:fleet`, `/builder:agent` — merge
  there whatever is checked out, even from a detached HEAD; `--into <branch>` picks another for one
  run. (Before, features landed on the branch checked out at launch, which is how one project's work ended up
  on a feature branch needing a second merge.)
- **A fleet cleans up after itself.** A merged feature's worktree and branch are removed — whatever
  the branch is called — even when a test run rewrote a tracked file in it (`test-results/` and the
  like are restored); real uncommitted changes are stashed as `builder: <feature> leftovers <date>`,
  never lost. A parked or failed feature keeps only its branch; its worktree is recreated when it's
  picked again.
- **One picture of the repo.** `/builder:status` and every fleet report end with a `repo:` line —
  `repo: clean`, or `2 merged branches to delete · 1 dead worktree · 1 ready to merge → /builder:tidy`.
- **New `/builder:tidy`.** Every local branch and worktree against `merge_into`: merged, ready,
  running, parked (why · next), in progress, unknown, dead. One confirmation deletes what's merged,
  removes dead worktrees and stopped features' worktrees, and merges what's verified (a branch behind
  the target goes to the fleet to be brought up to date); every unknown or unfinished branch gets its
  own question — finish with agents, merge as is, keep, or delete. Never pushes; never drops a stash.

**Changed:** a fleet with unfinished work refuses a different target, naming the `--into` that
continues it. A feature whose own branch is checked out in your main folder is refused at launch
(switch away first) rather than given a fresh `builder/` branch.

## 4.7.0

**New:**
- **Fleets outlive the session that launched them.** `fleet.mjs --detach` starts the fleet in its own
  session (output in `.builder/fleet/fleet.out`) and returns at once; `/builder:fleet` and
  `/builder:agent` now always launch that way. A fleet started as an agent session's background task
  — Claude Code's or Codex's — was killed when that session hit its background-task limit (about two
  hours) or ended, mid-run and with no record of why.
- **`--status` says when a fleet died.** A fleet whose process is gone with features mid-run shows
  `⚠ fleet stopped — its process is gone with N features mid-run (…). Resume: node …/fleet.mjs
  --detach …` under the table, instead of `building` forever.

## 4.6.0

**Faster agent-run features** — about 15–25 minutes less per feature, nothing weaker:

- **The agent walk covers verify's cross-app E2E walk.** Under the fleet, the build adds the spec's
  cross-app walk to `walk.md` as steps `E1…En`; the agent walk runs them in the session it already
  drives, and verify quotes that report instead of driving the app again — only when no code changed
  since, and only the steps it didn't cover run live. Human-walked features are unchanged.
- **Failures already failing on the base branch are not re-investigated.** A gate at or under its
  baseline is green; verify reports the count and moves on.
- **`gate.mjs` says why it didn't quote:** `uncommitted: test-results/.last-run.json — not quoted`.
  `/builder:init` now flags tracked test output (`test-results/`, `coverage/`, …), the usual cause.
- **Time per run.** The fleet records each run's duration and turns; the archive keeps them per lane,
  and `/builder:fleet --status` shows a Time column and the recent mean per lane.

## 4.5.0

**New:**
- **Handoffs offer the agent.** Wherever agents could take the next step — after spec, align, audit,
  plan, a go-ahead, a stopped or finished build, a sign-off with fixes owed, and verify — the footer
  is a numbered choice instead of one command:

  ```
  📍 screen-row-dots: designed (md, server+web) — next:
     1. resume — continue here, step by step: /builder:resume --path docs/features/screen-row-dots
     2. agent  — hand it to agents to finish and merge: /builder:agent --path docs/features/screen-row-dots
     Reply 1 or 2 (or "resume" / "agent"; "go" is 1)
  ```

  Holds, human-only steps and anything before a spec stay single-line, and so does every footer in
  a repo whose config has no `agent_walk:` block.
- **`/builder:agent --path <folder>`** — hand one named feature to agents without the picker: the
  dry run and the one confirmation, then the fleet.

## 4.4.1

**Changed:**
- **`/builder:statusline` is one row.** Builder's segment now goes at the end of your existing
  status line, ` │ ` between, as `builder` with one bar of overall progress (the mean of a running
  fleet's features and any build in the chat), then the details: `… │ builder ▓▓▓▓▓░░░░░ 52% ·
  ⚙ fleet 2/4 · cover-sheet build 4/9`. Gates and jobs alone show without a bar; with nothing running it reads
  `builder ░░░░░░░░░░ idle`, so the row always has the same shape. A multi-line
  previous status line keeps its rows; builder joins the last.
- **The context meter shows from the first refresh.** Before a session's first reply Claude Code
  sends no context percentage, and a wrapped line that draws a meter (GSD's) left it out; the
  launcher now hands it an empty window, so the meter reads 0% instead of vanishing.
- **`--on`, `--off`, `--status` instead of a toggle.** Bare `/builder:statusline` only ever turns it
  on (or refreshes the launcher); turning it off takes `--off`. The old bare words still work.
- The launcher itself changed: run **`/builder:statusline`** once to refresh it.

## 4.4.0

**New:**
- **`/builder:statusline`** — a live line under your Claude Code status line while builder works:
  a running fleet with each feature's progress, a build in the chat, running gates and jobs. Blank
  when nothing runs; refreshes every two seconds. `on`, `off`, `status`, or bare to toggle. It
  writes the `statusLine` key of your user settings, keeps your existing status line showing above
  it, and `off` restores it exactly. Survives plugin updates without a re-run, and uses a repo's
  own vendored copy of builder where there is one.
- **Gate runs leave a marker** — `.builder/gates/running.json` while a set is running, which the
  status line reads.

## 4.3.1

**Changed:**
- **`/builder:brainstorm` and `/builder:intake` ask one question at a time.** Each question opens
  with a short briefing — the question in one sentence, **Why it matters**, **What it affects** and
  the **Recommendation** with its reasoning — then a picker with 2–4 concrete answers, the
  recommendation first and labelled `(Recommended)`, each saying what picking it does and what it
  makes better or worse. *Other* is always there for your own answer. A few quick, independent
  choices can still come together, as one picker with a tab per question; anything with real
  trade-offs is asked alone. Approaches use the same picker, with a preview of each. The record is
  rewritten after every answer.

## 4.3.0

**New:**
- **`/builder:version`**: which builder this session is running, and whether it's the newest. It
  reports:
  - the version this session actually loaded, which a session keeps until `/reload-plugins` or a
    restart even after a newer one is installed beside it;
  - where it came from: a user-scope or project-scope install, or the repo's own vendored copy;
  - what's installed on this machine, and a project-scope install that shadows the user-scope one;
  - the newest release this machine knows about, with when the marketplace was last refreshed;
  - a fleet running in this repo on an older version, which keeps that version until it finishes.

  It ends with the one step that brings the session current: `/reload-plugins`, `/builder:update`
  or `/builder:vendor`. It is read-only and never fetches, and it is included in vendored copies.

## 4.2.0

**New:**
- **A vendored copy tells you when it's behind.** In a repo carrying its own copy of builder,
  `/builder:status` and `/builder:resume` now print `⬆️ builder <latest> is available — this repo
  carries <have>. Run /builder:vendor to update it.` whenever this machine has a newer release. The
  check reads only the plugin installs and marketplace copies already on disk. `list-features.mjs
  --json` carries it as a top-level `builder` field.

**Changed:**
- **`/builder:vendor` refreshes before it copies.** It updates the marketplace and your user-scope
  install first, so "already up to date" means up to date with the latest release. `--check` does the
  same refresh without copying, and says whether a newer release is out.

**Fixed:**
- `/builder:vendor` picked its source by sorting folder paths, so another marketplace's plugin that
  happened to be called builder could win, and it would stop with an error. It now takes the
  user-scope `builder` install from `claude plugin list --json`, and only one that includes
  `scripts/vendor.mjs`.

## 4.1.1

**Fixed:**
- A `@scoped @delta` line with no baseline yet no longer records its subset count as one. A clean
  subset would have set the baseline to 0 and failed every later whole-suite run that has known-red
  tests. A subset that fails and is re-run whole records that whole-suite count; otherwise the
  baseline waits for `gate.mjs --baseline`, which the fleet runs at start.

## 4.1.0

**Changed:**
- **Naming a parked feature always unparks it.** `/builder:agent` now offers parked features, and
  picking one (or `/builder:fleet <feature>`) retries it whatever parked it and whichever builder
  version wrote the park: the fleet sets `blocked:` to `none` in a commit quoting the old line, and
  tells the first run what the park said so it checks whether the cause still holds. Before, the
  fleet read the `blocked:` line back and parked the feature again before any agent ran. A spec
  blocked where it was written is admitted the same way. A parked feature you did not name stays
  parked.
- **The agent walk's five-round cap starts over at an unpark**, so a retried feature gets five
  fresh rounds instead of parking at once.
- **Every park leaves a record: `<folder>/PARKED.md`**, committed with the `blocked:` line (REFERENCE
  §The park record). It holds what is stuck, what was tried, the evidence with the key lines quoted
  (the evidence folders don't travel with the branch), where to dig, the recommended next step and a
  history. Agent-walk, build and resume write it when they park; the fleet writes one when the
  parking run didn't. Every retry reads it first and starts from *Where to dig*. `/builder:resume` on a
  parked feature shows it and offers **Unpark and dig in**, and sign-off removes it.
- **The fleet retries parks on its own**: `agent_walk.auto_unpark` (default 2, 0 turns it off) per
  park per fleet run, each a fresh run handed the record. A `kind: human-step` park (your
  uncommitted changes, a `commit: manual` app) waits for you.
- **The deep set runs only what the branch can reach.** A gate line marked `@scoped <glob>` runs just
  the tests in that glob the branch reaches (the new `scripts/impact.mjs`), with `{tests}` marking
  where the file list goes. "Reaches" covers:
  - what the branch changed;
  - code reading a schema field it removed, renamed or retyped, under any spelling;
  - anything importing either, seen through barrel re-exports (type-only imports excluded);
  - pages and specs that load one of those files by name;
  - tests another feature changed in the same commit as that code.

  A change it can't trace (a file beside the tests that nothing loads, a runner config, a lockfile)
  runs the whole suite, and so does `gate.mjs --whole`. Why each test was picked is written to
  `.builder/gates/impact.md`, which verify cites. PROJECT.template now warns against a deep-set
  wrapper that re-runs the fast sets.
- **Brainstorm grounds your words in the code before it says anything back** (CONVERSATION
  §Grounding), a rung at a time, stopping at the first that answers. First, seconds: one grep for
  every spelling of every term, done by the session itself. Second, only the terms that matter:
  where the value is written and read, and which features use it. Last, only for a term still
  unclear: an Explore agent that searches wider, while the rest of the conversation goes on. Its
  first playback says what each term turned out to be. It asks you only for choices
  about what the product should do, or to pick between candidates it names, and never to define a
  word that is in your codebase.
- The inbox race is fixed: a feature added to a running fleet could be queued twice when a second
  add landed mid-drain.
- **A park reads as `<why> — next: <step>`** (REFERENCE §How a park reads): the stuck behaviour in
  plain words, not bare decision codes, commit shas or round-by-round history, plus the one step to
  take. The fleet's own parks follow it, `--status` adds a `## Parked` list giving each parked
  feature's why and next step, and `/builder:agent` shows both before it asks. An older
  `— clears when …` line still reads as its next step.

## 4.0.0

**Breaking:**
- `/builder:brainstorm` is now an exploration conversation. It plays back your intent, explains how
  the code works today, asks in rounds (every ready question, each with a recommendation; facts are
  looked up, never asked), lays out approaches, and confirms before anything is written. **Sizing
  happens after the concept is confirmed**, not first; an idea can also be parked or left at
  understanding.
- **Prototype mode moved to the new `/builder:intake`.** `/builder:brainstorm --<design.flag> <ref>`
  is now `/builder:intake --<design.flag> <ref>`.
- **Spec writing moved to the new `/builder:spec`**, which reads the conversation's workspace record
  (`.builder/<feature>/brainstorm.md`). md/lg/xl brainstorms hand off to it.
- **`--size` is retired** — the size is announced after the concept is confirmed, and you override
  it there.

**New:**
- `/builder:intake <doc | ticket | design ref>` verifies a worked-out input claim by claim —
  confirmed, contradicted or unverifiable — finds the gaps it never decides, and asks only about
  those.
- Every new `SPEC.md` opens with **§Idea**: why, what success looks like, your key rules in your own
  words (linked to the rulings), the concept, how it fits today, and the approaches considered.
  Decisions keep one line of why and why the rejected option lost; `check-obligations` warns on a
  bare rejection. Specs written before 4.0 stay valid.
- `/builder:status` and `/builder:resume` list conversations in progress (`brainstorming (6/11
  settled)`, `intake (3 contradicted…)`, `sized md — spec not written`, `parked idea`).

## 3.8.0

**Finished features are archived, so nothing routine slows down as the count of shipped work grows.**

- **The registry.** `/builder:ship` moves a shipped folder into `<registry>/_archive/<feature>/` in the
  ship commit (a program follows when its last child ships). `list-features.mjs` — behind
  `/builder:status`, `/builder:resume` and `/builder:agent` — program dependencies,
  `check-obligations --all` and `fleet --all` read only in-flight folders; "has X shipped?" is one path
  check. `list-features.mjs --archived [--limit N]` lists the archive, newest first.
- **The fleet.** A feature that lands leaves `fleet.json` for `.builder/fleet/archive.jsonl`; its logs
  move to `logs/_archive/<feature>/` and are pruned after `agent_walk.keep_logs` days (30). `--status`
  shows work in flight plus one `N archived` line; `--status --archived [N]` lists the latest landings.
- **Migration.** An existing `fleet.json` archives its `done` rows the first time it loads. Folders
  that shipped before 3.8 stay where they are until you run `node <builder>/scripts/registry.mjs
  --sweep` once — it `git mv`s them and leaves the commit to you.
- `/builder:brainstorm` refuses a feature name that is already archived and suggests `<name>-v2`.

## 3.7.0

**Agent mode builds to done; it parks only on a decision the spec left open.** A feature handed to
`/builder:agent` or `/builder:fleet` is an approved spec, so the problems that used to park it are now
work an agent does:

- **Merge conflicts.** When bringing the target into a worktree conflicts, the fleet leaves the
  merge in progress and runs an agent to resolve it — both sides kept, the touched apps' gates green,
  the merge committed — then carries on. Only a conflict two such runs could not resolve parks. Before
  a shipped feature merges into the target the fleet brings the target into its branch the same way,
  so that merge never conflicts. §Ship in agent mode resolves every conflict instead of only
  "mechanical" ones.
- **Landing after you switch branches.** A feature that ships while the checkout is on another
  branch still lands on the target: the `--no-ff` merge commit is written straight onto it.
- **A walk env that won't come up** gets one agent run to find and fix the cause, then one more try.
  A readiness step that needs the env restarted writes `blocked: "walk env needs a restart — …"`,
  which the fleet clears itself, restarting the env, instead of waiting for you.
- **A plan that wants to split** is built whole under `--agent-walk`, the split recorded as a ruling.
- **A failed agent walk** is fixed and walked again for up to five rounds (from round 3 the fixes go
  through systematic-debugging), not parked after two.
- **The build's stop classes** under `--agent-walk`: destructive, security-sensitive and outside-the-repo
  operations are avoided with a ruling instead of parking; only a `commit: manual` app and a plan too
  broken to rule on still park.

What still parks: an open scope question no ruling can settle, an audit `blocked:` finding, a
`commit: manual` app, `apply_mode: human` migrations, a `hold:`, and your own uncommitted changes in
the way of the merge. No config changes.

## 3.6.0

**Add to a running fleet.** `/builder:fleet <specs>` — and `/builder:agent`'s picks — while a fleet is
running no longer refuse with "Another fleet is running": admission is checked as at a launch, each
admitted spec is dropped in `.builder/fleet/inbox/` (one file per spec, so nothing needs a lock), and
the running fleet drains the inbox whenever a lane looks for work and on a 15 s poll
(`FLEET_INBOX_POLL_MS`), so a spec added while every lane is busy starts the moment one frees. A parked
or failed feature named again is retried. A dry run says `adds to the running fleet (pid N)`; naming
nothing while one runs is still refused, now with the hint. An inbox a dead fleet left behind is drained
at the next start. The running fleet's `--parallel` stands. `/builder:agent` stops offering features
already in the running fleet. No config changes.

## 3.5.1

- The progress bar reads the ledger at `state: planned` too: the build writes `state: building` only at
  a phase close or a stop, so a feature two tasks into its first phase showed `15% · planned` instead
  of `build 2/9`.

## 3.5.0

**Progress in the fleet table.** `--status` now renders the table live instead of printing the saved
file, with a `Progress` column per feature — `▓▓▓▓░░░░░░ 43% · build 2/4` — and an overall bar in the
heading (the mean over the rows). The percentage counts pipeline steps, not time: each manifest state
sets a floor (spec 0 → planned 15 → built 75 → signed-off 80 → verified 90 → merged 100), and inside
`building` the span to 70 scales with the ledger's `Task N: complete` lines against the plan's
`### Task N` headings. `STATUS.md` carries the same column at every save. No config changes.

## 3.4.1

- The fleet's status table drops the always-empty `PR` and `Evidence` columns and the repeated worktree
  path (the target and the worktree root are named once above it), so the terminal's table renderer
  stops wrapping `Runs` and feature names onto two lines.

## 3.4.0

**`agent_walk.sync`** — an optional command the fleet runs in a worktree right after merging the target
in with new commits, with `worktree_env` and `{feature}` filled in: the install and the test-DB
migration a merged-in package or migration needs. Without it, a walk env failed on `Cannot find
package '@app/colors'` — the package another feature had just landed on main, merged in after the
worktree's `npm ci`. A failing `sync` parks the feature naming its log. No existing config changes.

## 3.3.5

- The fleet saves its table before measuring `@delta` baselines and says so in a note, so `--status`
  during those minutes shows the queue as it is; a note about a worktree that no longer exists is dropped.

## 3.3.4

- `/builder:fleet --status` (and the end-of-run report) reply with the status as a rendered markdown
  table instead of pasting the file in a code fence, which showed as raw pipes in the terminal.

## 3.3.3

- The fleet saves `setupOwed` the moment a worktree is created, and saves a failed setup at once, so a
  fleet killed before its next save does not treat that worktree as prepared on the re-run.

## 3.3.2

- `gate.mjs` creates `.builder/gates/` before a command runs, so a gate line can `tee` its full output
  there on the first run.

## 3.3.1

- A `<placeholder>` gate line written `cd <dir> && …` names the changed test files relative to `<dir>`
  and takes only files under it, for a package whose dotenv path is relative to its own directory.
- The fleet measures `@delta` baselines only when the target sha has moved since the last
  measurement — an e2e-sized baseline is minutes, not something to pay at every start.

## 3.3.0

**The gates run once, and builds run side by side.** Measured on one fleet day (two repos, seven
features): test execution was ~60% of a typical feature's wall-clock, the same server suite ran
about fourteen times per feature, and `parallel: 1` — set because the suites shared one test database
— serialised four builds of three hours each. No config key is required; every new key is optional.

- **`scripts/gate.mjs`** runs an app's fast set (`gate.mjs <app>…`), the deep set (`--deep`), or
  every app (`--all`) from `.claude/builder.md` §Quality gates, and is now the only way a gate block
  is run — phase close, last-phase gates, verify, the ship step's target sync. It records each green
  set against a content hash of its inputs (the app's path, every tracked path no other app owns, the
  commands themselves; the registry excluded) and **quotes** that run, naming the sha, when the tree is
  clean and the hash is unchanged. A red run is never quoted. REFERENCE §Quality gates says why that
  is fresh evidence in the iron law's sense.
- **Flakes and baselines are the config's call, not a model's.** A `flaky:` list (`match:` a regex on
  the failure output, `rerun:` the narrow command that proves the file alone) gets one automatic
  re-run; a gate comment ending `@delta` means the command prints a count that must not exceed the base
  branch's, measured by `gate.mjs --baseline` (the fleet runs it at start in the main checkout, and a
  worktree reads it from there); `@known-red` marks inherited debt that is reported, never counted.
  The template's deep set is now "only what the fast sets don't cover".
- **Implementers no longer run the app's suite.** The prompt limits them to the tests of the code they
  change plus the type-check; the phase close runs the block once. Reviewers are told not to re-run
  suites at all.
- **The build lane runs the deep set** when the last phase closes under `--no-dev-env`, in parallel
  with other builds; verify quotes it if the tree is unchanged, so the one-at-a-time walk lane no
  longer spends 40–50 minutes on gates per feature.
- **`agent_walk.worktree_env`** — `KEY=VALUE` pairs with `{feature}` that reach EVERY run and `setup`
  in a worktree (the walk lane's `env` layers on top). A `TEST_DATABASE_URL` per worktree, plus a
  `setup` that creates it (`setup` now has `{feature}` filled in too), is what makes `parallel: 3`
  safe for suites that share a database. `/builder:init` recommends it in place of `parallel: 1`.
- **The fleet merges the target into each worktree** before every build- and ship-lane run, and
  before the walk env starts at walk readiness and at verify (never between readiness and the walk),
  so features integrate as they land, the walk env never runs code the run has since merged past, and
  the ship step's own merge finds nothing new. A conflict parks the feature naming the cause.
- **Never kill what you did not start.** Implementer, reviewer and controller prompts, and the
  template's §Global constraints: no `pkill`/`killall` by pattern, no killing PIDs found in `ps`,
  `timeout` on a command that may hang. One lane's `pkill -f "node --test"` killed the other lane's
  verify suite (exit 137) and cost a nine-minute re-run.
- **`workspace --remove <feature>`** replaces `rm -rf "$(workspace …)"` at ship: the harness refuses
  an `rm -rf` on a substituted path, and inside a chained command that refusal ran nothing — five of
  five agent-mode ships lost a turn to it.
- **A go-ahead is never a park.** `/builder:plan` and resume's `--agent-walk` table now say so
  explicitly; a run had written `blocked: "no human go-ahead"` on a spec whose decisions were all
  auto-ruled, which cost the feature its fleet day.
- **Tiny tasks.** The plan step folds a one-line change into an existing task of the same app, or
  marks the task `tiny` on its `Recipe:` line so the build reviews it at the cheapest tier — three
  consecutive one-task phases had cost as much as a phase of five real tasks.
- The fleet's `.log` no longer prints a run's final message twice.

## 3.2.0

- **`/builder:update` — take the newest release from inside a session.** It refreshes the marketplace
  the running copy came from (read from its install path, never hard-coded), updates the user-scope
  install, summarises the changelog since the version you had with breaking changes first, and names
  any project- or local-scope install in the current repo that pins an older version over it,
  offering to remove it. `--check` only reports. `scripts/vendor.mjs` leaves it out of a vendored
  copy: that is updated with `/builder:vendor`.

## 3.1.1

- **`/builder:resume` with no argument asks which feature, from a list.** The picker now runs before
  Step 1 instead of being a section the flow reached last, and it fits AskUserQuestion the way
  `/builder:agent` does: at most four options, the most recently touched unfinished features, the one
  closest to done recommended, parked ones listed underneath with their reasons. **Other** takes any
  feature by name, or new work for `/builder:brainstorm`. A pick on another branch switches to it
  when the tree is clean.

## 3.1.0

**`/builder:vendor` — a local copy that names nothing outside the repo.** For a repo whose policy
rejects a plugin fetched from elsewhere (a settings entry naming this marketplace got a PR reverted).
`scripts/vendor.mjs <repo>` copies only what runs — `skills/`, `scripts/` without tests,
`PROJECT.template.md`, the licences, a `plugin.json` cut to name, description, version and the host as
author — into the folder the repo's own marketplace names for `builder` (else `plugins/builder`),
enables it from that marketplace, removes settings entries naming this one, and switches the
user-scope install off in the git-ignored `settings.local.json`. It scans the copy for the source's
marketplace name, repo, homepage, owner and path **before writing anything**, and everything it
wrote after. Re-running it is the update: the copy is replaced whole. `--dry-run` previews, `--check`
proves an existing copy clean and names a newer version.

## 3.0.1

- **A *Depends on* entry outside the program counts.** `glyph-library (shipped)` named a shipped
  program in the registry, but the parser read it as two unknown children and held the child back
  for good. A parenthetical is now a note, and a token that isn't a child is looked up as a registry
  feature or program — met when its SPEC or PROGRAM header says SHIPPED or its manifest says
  `state: shipped`. A token naming nothing still holds the child back.
- **A planned feature no longer claims its spec branch.** A manifest's `branch:` is honoured only from
  `building` on (was `planned`), so a feature planned on the branch another feature is building on
  gets its own `builder/<feature>` branch instead of colliding with it.

## 3.0.0

**Agent mode finishes the job, on your branch.** `/builder:agent` and `/builder:fleet` now take every
feature all the way — verified and **merged into the branch you ran them from** — or park it with the
reason a human is needed. Run it against five specs and you get five merge commits on one branch to
test, not five worktrees to walk. No config key changes, but what `--agent-walk` does has changed, so
it is a major.

- **Agent sign-off.** An agent walk that passes writes the agent's sign-off (`walk: agent-pass`,
  `state: signed-off`, SPEC header `> 🤖 AGENT SIGNED OFF … not human-tested`) and condenses the
  folder, the way `/builder:signoff` does for a human. `/builder:signoff` stays human-only, and a
  human sign-off over an agent one hands the feature back to the human flow.
- **Ship in agent mode** (resume): merge the target branch in (fast gates if it moved; a conflict
  that isn't mechanical parks), then `/builder:ship` with a `SHIPPED … merged into <branch>` header.
- **The fleet merges** each shipped feature into the branch checked out where it was started — its
  target, kept in `fleet.json` — as one `--no-ff` merge commit, `merge(<feature>): agent-verified,
  not human-tested`, then removes the feature's worktree and `builder/` branch. A merge your
  uncommitted changes are in the way of parks, untouched, and the next fleet run retries it. A
  re-run from another branch is refused while the fleet has unfinished work. **Nothing is pushed and
  no PR is opened** — both stay yours. Every run is told the target (`--into <branch>`).
- **The fleet has a ship lane** sharing the parallel pool with builds, so shipping never holds the
  one-at-a-time walk lane. A feature with an open PR (an agent draft from 2.x) is taken on and
  merged locally; its PR is left for you to close.
- **Program chains run in one fleet run.** A child waits for its dependencies in the same run to be
  merged into the target, then is branched from it. A dependency outside the run refuses the child;
  one that parks parks its waiters.

**Headless runs finish what they start.** A `claude -p` run exits when its last turn ends, taking
anything it backgrounded with it — in practice, a verify whose gate suite was cut off three runs in a
row, then parked for "no progress".

- Under `--agent-walk` nothing runs in the background: no `run_in_background`, `ScheduleWakeup` or
  `Monitor`; subagents run in the foreground; a long command goes through the new
  **`scripts/job.mjs`** (`start` it detached, `wait` on it in bounded foreground calls until it
  reports an exit code); and a run's last message is a handoff after the work finished.
- The fleet streams each run's output (`--output-format stream-json`) and kills a run only after **30
  minutes of silence** (`FLEET_IDLE_TIMEOUT_MS`), with a 6-hour backstop (`FLEET_RUN_TIMEOUT_MS`),
  instead of a flat 45 minutes that killed healthy long builds. The `.log` gets the run's words as it
  works; the raw stream goes to a `.jsonl` beside it.
- One run with no progress gets another; two in a row park.

## 2.7.0

**Program dependencies are enforced for unattended runs.** A program child whose PROGRAM §Children
*Depends on* entries haven't all shipped is no longer offered by `/builder:agent`, and the fleet
refuses it (`✗ <child> — waits on <dep> (<state>)`) instead of building it off `HEAD` against a
contract that isn't merged. `list-features.mjs --json` gains a `waitsOn` array per row, and
`/builder:status` shows `⏳ waits on …` as the next step. A dependency counts as shipped when its
program `child:` line says so or its own folder does (a `✅ SHIPPED` header or `state: shipped`); a
*Depends on* token naming no child holds the child back. Chains run one wave per fleet run, after
each merge. No config change.

## 2.6.0

**An isolated walk env, owned by the fleet.** `agent_walk` gains five optional keys: `copy` (untracked
files — a `.env`, local certs — brought into each NEW worktree; never overwrites a tracked file, and a
missing source is just noted), `setup` (runs once per new worktree, after `copy`; a failure parks the
feature with `setup failed — see <log>` and is retried on the next fleet run), `env` (whitespace-
separated `KEY=VALUE` pairs, quotes allowed, `{feature}` substituted, merged over the environment and
passed to the walk lane only — its headless `claude -p` runs and the `reset`/`start`/`smoke`/`stop`
hooks; build-lane runs and `setup` never see it, so parallel builds can't hit the walk env's ports or
database — and it can never set `CLAUDE_PROJECT_DIR`; the fleet drops it and notes that), and
`start`/`smoke` (a second dev env for the walk lane: the fleet spawns `start` detached after `reset`,
polls `smoke` every 2s for up to 5 min, and — after the walk ends for any reason, including a park —
always kills `start`'s process group before running `stop`).
If `smoke` never passes, or `start` exits first, the feature parks with "walk env didn't come up". A
`start` with no `smoke` just waits 10s. REFERENCE §Walk readiness now says what changes when the fleet
has already started this env: it runs `agent_walk.smoke` in place of its own, never starts or
restarts anything, and a restart-class change parks instead of restarting.

**`/builder:init`'s `--update`** now **offers** an `agent_walk:` block once, rather than filling it in
outright, when the config has none — a missing optional block is not a gap.

**Correction:** 2.5.0 said `/builder:init --update` adds the `agent_walk:` block. It offers it instead.

## 2.5.0

**Unattended runs.** `/builder:agent` lets you tick unfinished features — at any step before the PR — and hands them to agents until each is a draft PR or parked with a reason; `/builder:fleet` takes a batch of written specs to draft PRs with no human in the
loop: one worktree and `builder/<feature>` branch per spec, builds in parallel, walks one at a time
through the shared dev environment. `scripts/fleet.mjs` does the work and resumes from
`.builder/fleet/fleet.json` if stopped, and continues a feature already underway on its own branch; `--dry-run` and `--status` show the plan and the table.

**`--agent-walk`** — the mode the fleet runs in — implies `--auto` and never asks: each pause takes
its recommendation or **parks** the feature with a new manifest line, `blocked:`, which
`/builder:resume` honours until a human clears it. **`--no-dev-env`** keeps parallel builds off the dev
environment. **`/builder:agent-walk`** replaces the human walk with a fresh agent working `walk.md`
with the configured driver, and records `walk: agent-pass` and `🤖 AGENT-VERIFIED — not human-tested`
— never a human sign-off. Two failed rounds park the feature.

**The PR lock, amended once:** an agent-verified feature may open a **draft** PR; marking it ready
still requires `/builder:signoff`, which stays human-only. A human PASS supersedes the agent's verdict.

**Config:** an optional `agent_walk:` block (`driver`, `claude_args`, and optionally `worktrees`,
`parallel`, `reset`, `stop`). Without it nothing changes. `/builder:init --update` adds it.

**Scripts:** `scripts/manifest.mjs` (shared parser), `scripts/fleet-core.mjs`, `scripts/fleet.mjs`, and
the first test suite — `node --test 'scripts/test/*.test.mjs'`.

## 2.4.0

**Say "go" instead of pasting the next command.** Every handoff still ends with its 📍 footer, but a
bare affirmative in reply — "go", "yes", "proceed", "continue" — now runs that footer's command in the
same turn. Nothing is skipped: the command runs as if typed, and every gate it reaches still asks.
`/builder:resume` is no longer `disable-model-invocation`, so "continue where I left off" works in a
fresh session too, and a mid-build context stop offers "go" to carry on in the session instead of
requiring `/clear`. Footers that "go" can continue end with ` · or say go`; `/builder:status` accepts
a feature's name as the reply.

Unchanged by design: `/builder:signoff` is still typed by the human only, and "approve" after a walk
is answered with the command to type, not a sign-off. A step only the human can do, a hold, and
anything with more than one candidate still stop, and opening the PR asks once even after a "go".
The rule lives in REFERENCE §Continuing on "go".

## 2.3.0

**Walk readiness** — the pipeline no longer asks a human to walk, or sign off, a build the dev
environment isn't running. Green gates run against a test database; the walk doesn't. Before the walk
script is printed (and after walk fixes, and at the end of an xs/sm change) it now checks the dev
database for pending migrations and **asks before applying them**, regenerates and restarts what went
stale, and smokes each changed surface — endpoints, pages, their console and the server log. An
error it finds is fixed as a build defect, not handed over as a walk item. A new manifest line,
`ready:`, records it; `/builder:signoff` refuses a PASS while it is pending, and `/builder:status`
shows what's left.

**Config:** a new `## Walk readiness` section in `.claude/builder.md` — the migrations directory and
the status / apply / regenerate / start / smoke commands, plus `apply_mode: ask | human | agent`.
Optional: without it the pipeline infers the commands and says so. `/builder:init --update` adds it
to an existing config.

## 2.2.0

**`/builder:status`** — every in-progress feature and program in one table, most recently touched
first: what it is (the SPEC's first Overview sentence), the step last completed, the step next, when
it last moved, and the `/builder:resume` command to paste to pick it up. Flags a feature whose branch
isn't the one checked out, and one that can't be resumed as it stands. Backed by
`list-features.mjs --status`, so it reads manifests only and writes nothing.

## 2.1.0

**`/builder:init`** — per-repo setup in one command. It reads the repo (workspaces, gate commands, CI,
`git log`), asks only what it cannot tell, writes `.claude/builder.md` and proves it parses.
`--update` fills gaps in an existing config without touching what a human wrote. The missing-config
message in every script and skill now points at it. No change to the config format.

## 2.0.3

Public release. Correct authorship and homepage, a contribution guide and a PR template. No change
to the pipeline.

## 2.0.2

Corrects the 2.0.1 note, which named the wrong cause. A marketplace install **does** materialise the
plugin on disk immediately. What was wrong is that the fallback hardcoded `~/.claude`, and the
config directory moves — `CLAUDE_CONFIG_DIR` pointed at `~/.claude-home` on the machine this was
found on, where the files were sitting the whole time. The fallback now reads
`${CLAUDE_CONFIG_DIR:-$HOME/.claude}`.

## 2.0.1

Script resolution now prefers **`$CLAUDE_PLUGIN_ROOT`**, the documented, portable way for a plugin
to reference its own files, with the previous paths kept as fallbacks. (The cause given for the bug
in this release was wrong — see 2.0.2.)

## 2.0.0

**Dependency-free and project-agnostic.** The plugin no longer requires any other plugin, and no
longer knows anything about the repo it runs in.

- The execution engine, its four agent prompts, the plan format and two scripts are vendored
  (MIT — `LICENSE-THIRD-PARTY.md` records what came from where and what the adaptation changed).
- Every project fact moved to a single host file, `.claude/builder.md`: the apps and their roles,
  the literal gate commands, the global constraints pasted into every implementer brief, the house
  rules, the environment landmines, the recipe skills and an optional design source.
- **Apps have roles** — `producer` owns the contract and its phase freezes it, `consumer` codes
  against the frozen shape, `tool` runs after what it reads, `app` is a single-unit repo. Plus
  `commit: manual` (an agent never commits there) and `released_artifact: true` (a contract change
  it reads is breaking until §Apps states the transition).
- **Four craft skills** vendored essentially verbatim: `test-driven-development`,
  `systematic-debugging`, `receiving-code-review`, `verification-before-completion` — handed to
  every implementer by path and cited where they bite.
- Scripts moved into the plugin and read the config: `list-features.mjs`, `check-obligations.mjs`,
  `workspace`, `task-brief`, `review-package`.

Fixes in this line: an app literally named `app` matched the §Apps table header and reported every
app out of scope; a `SPEC.md` with no manifest was misread as analysis rather than an incomplete
feature; the script-resolution recipe used a bare glob (aborts under zsh) and an unsorted `find`
(picked a stale cached version).

## 1.0.0

First release — the pipeline as a plugin: sizing, SPEC/PLAN/MANIFEST, the one-pass audit, one app
per phase, the human walk and the PR lock. Depended on the superpowers plugin.
