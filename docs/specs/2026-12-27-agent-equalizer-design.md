# Agent equalizer: mockup 11 as a flat view on real fleet data

Status: approved by Luke 2026-12-27 · built the same day (see As built)

## Why

Mockup 11 (Agent heartbeats) answers "which agents are running, and how active is each one right
now?" Today it is a 3D scene with glow, nine invented agents and random beats. It should be flat
like 16 · Fleet run, read the same real project, and show activity as a small equalizer per agent
rather than a heart-monitor trace.

## Goals

- Every agent running at the playhead moment is on screen, with a live reading of how busy it is.
- The movement is real: each bar jump is a tool call that agent actually made, at the time it made it.
- It looks and feels like 16 · Fleet run (Luke, 2026-12-27): the same page shell, type, kind colors,
  hover cards, side panel, session picker, scrubber and speeds, taken from that scene and
  `lib/flat.js` rather than restyled. Flat solids and transparency. Put side by side, the two read as
  one product.

## Non-goals

- A live feed from a fleet that is running now. This replays a recorded session, like Fleet run.
- The collector, store and server from the viz data schema doc. This stays a mockup with an export step.
- Changing Fleet run or any other scene.

## Anti-goals

- Invented or smoothed-in movement. An agent with no calls shows flat bars.
- Any transcript text in the exported file. Times, tool names and classifications only.
- Glow, bloom or big pulses.
- A look of its own. Where Fleet run already has a way to draw something, this uses it.

## Approaches

1. **Bars are kinds of work (chosen by Luke).** Each agent has six fixed bars; a bar jumps when that
   kind of call happens and decays after. Shows what the agent is doing as well as how much.
2. **Bars are slices of recent time.** Simpler, but it is the pulse trace redrawn as bars.

## Design

### Data

The fleet archive holds only totals per agent, so call times come from the Claude transcripts of the
fleet worktrees (`<claude config>/projects/<worktree path, slashed to dashes>/`): one file per fleet
run, plus `subagents/agent-*.jsonl` and `.meta.json` for each agent the run dispatched.

`export-fleet.mjs` gains a second output, `mockups/data/real/activity.json` (git-ignored like
`fleet.json`), holding per session and feature a list of agents:

`{ id, parent, feature, lane, role, what, model, a, b, ev: [seconds from a, band, seconds the call ran, …] }`

- A fleet run's own transcript is an agent with role `orchestrator`; each subagent is an agent whose
  `parent` is that run. Role and task come from the meta file's agent type and description
  ("Review Task 3 …" → reviewer, T3), with the same kinds and colors Fleet run uses.
- A transcript belongs to a session when its time range falls inside one of that session's runs.
- Bands, from the tool name: **read** (Read, Grep, Glob), **edit** (Edit, Write), **shell** (Bash),
  **tests** (a Bash call whose command starts a test runner; only the classification is kept),
  **dispatch** (Agent), **think** (a thinking block).
- Sessions with no transcripts left on disk are exported without agents and the view says so.

### The view

Replaces `scenes/11-pulse.js` with `scenes/11-equalizer.js` (title "Agent activity"), built on
`lib/flat.js`. It fills its container and nothing scrolls.

```
 cart-totals                                      refund-flow
 ┌ orchestrator · build ─┐ ┌ implement · T4 ─────┐ ┌ orchestrator · walk ─┐
 │ ▁ ▁ ▃ ▁ █ ▂           │ │ ▅ █ ▆ ▂ ▁ ▃  opus   │ │ ▁ ▁ ▁ ▁ ▁ ▁  quiet 3m │
 │ r e s t d k   12/min  │ │ r e s t d k  31/min │ │ r e s t d k           │
 └───────────────────────┘ └─────────────────────┘ └───────────────────────┘
```

- One cell per agent running at the playhead, grouped by feature, a run first and its agents after.
  Cells appear when an agent starts and go when it ends; the grid re-fits to the count.
- Six bars per cell in the agent's role color. A bar's height is the calls of that band in the last
  60 seconds of session time, recent ones weighted more, so it rises on a call and falls smoothly. A
  thin flat cap marks each bar's recent peak.
- Under the bars: calls in the last minute. An agent with none for two minutes dims and reads
  "quiet 3 m" in amber.
- Hover a cell: feature, task, role, model, running since, calls so far by band.
- Side panel: agents running, busiest agent, calls per minute across the fleet, quiet agents.
- Transport as Fleet run: play, scrub, 1× / 60× / 600× / 3600×, same `?s=` session choice.

## As built

- **A fixed wall, not a re-fitting grid (Luke, 2026-12-27).** Every agent the session used has its own
  small six-bar equalizer in a fixed place: features stacked top to bottom, each feature's agents side
  by side in start order. Agents are never added or removed; one that has not started or has finished
  stays, dimmed. This replaces "one cell per agent running at the playhead" and the foot line below.

- **A call holds its bar up while it runs.** With call starts alone, agents read as quiet for 45% of
  their running time, because one test run or one dispatched agent can take ten minutes. The export
  now keeps each call's length (start to its result), and that share fell to 0.3%. A fleet run with an
  agent out shows a steady "agents" bar and "agent out · 22 min".
- **Two layouts, switched at the top (Luke, 2026-12-27): grid and rows.** Grid is the wall above. Rows
  is one agent per row, stacked, under six shared columns (read, edit, shell, tests, agents, think) with
  the bars lying on their side; Same data, states, bounce and hover card. The choice is kept in the link as `v=rows`.
- **The grid is tight, with a fleet-wide equalizer above it (Luke, 2026-12-27).** Cells touch, with
  square corners; borders are solid colours on whole pixels, so an edge two cells share reads as one
  1px line, whether or not both are running. A strip at the top of the grid shows the six kinds of work added up over every agent
  running now, each with how many agents are on it and its calls in the last minute; it doubles as the
  key to the six columns in each cell.
- **Grid cells have a minimum size (Luke, 2026-12-27):** 104 × 62 px, enough to always show the
  agent's title and the six column labels (rd, ed, sh, ts, ag, th). When that many cells do not fit
  the window, the grid scrolls down inside the chart rather than shrinking them. This is the one place
  the view scrolls; the rows view and Fleet run still do not.
- **Rows have a minimum height and the stack pans (Luke, 2026-12-27).** A row is never under 16 px, it
  is always one stack (no second column), and the column heads stay put. Left alone, the stack glides
  to keep the running agents in view: centred when they fit, from the first of them when they do not.
  A drag or a scroll takes over, and it follows again four seconds after.
- **A status dot before each agent's name, in both layouts (Luke, 2026-12-27):** muted when not
  started, white and gently breathing while working, green when done. It replaces the "done" text. The
  breathing is an opacity change only: no glow, no growth.
- **In rows, a feature is a row of its own (Luke, 2026-12-27).** Feature and agent titles share one
  column and one text size: the feature's name is white, its agents' names muted. The feature row has
  its own status dot and six bars that add up its running agents, in neutral grey. Every row, feature
  or agent, has the same spacing; there is no rule or extra gap between features. The feature's
  status ("2 running · 17 of 37 agents done") sits at the far right of its row, in the same column as
  the agents' own notes, never under the title; the stats at the top also carry agents done. The six
  columns are back to their wider spacing; tightening them was a misreading of "slice".
- **Column heads in rows carry the time spent (Luke, 2026-12-27):** name on the left, total on the
  right ("read  15.2m"), added over every agent up to the playhead. For this, thinking now has a
  length in the export: from the transcript line before it to the thinking block, capped at ten
  minutes. That is an estimate (it includes the wait for the model), unlike tool calls, whose
  length is start to result.
- **A second toggle, Equalizer | Heatmap (Luke, 2026-12-27).** Heatmap uses one colour (blue) for
  every agent, with no bars and no moving gradient; the legend becomes its scale. Kept in the link as
  `look=heatmap` (`look=gradients`, its first name, still opens it).
  - *Working:* the cell's colour pulses, and the speed is the agent's call rate over the last
    minute: about 5 s a beat on one long call, under 1 s at a dozen calls a minute.
  - *Otherwise:* the cell keeps the colour, solid, at a strength set by calls made (square-root
    scale, 14% to 100%). Never used or not started = empty.
  - *Grid:* one cell per agent. While it works the colour fills from the bottom up by the share of
    the agent's run that has passed (needs the run's end time, which a replay has and a live view
    would not); strength is the agent's calls against
    the session's busiest agent. Working cells get no brighter border.
  - *Rows:* one cell per agent per kind of work, always the whole cell. No fill (dropped
    2026-12-27): builder records no expected amount of reading, shell or thinking for a task, so a
    per-cell fill implied progress that does not exist. Real measures exist only for edit (files
    edited of the plan's files) and tests (tests green of tests owed), neither in the export yet. A cell pulses while that
    kind of work is going on; otherwise its strength is the agent's calls of that kind so far,
    against the most any agent made of one kind. A feature row shows its agents' mean in grey.
  - *Small windows (grid):* when a cell would drop under 104 x 62 the grid drops every word and dot,
    the feature names and the fleet strip, and becomes one cell per agent sized to fill the chart
    exactly. Nothing scrolls; the hover card names a cell.
  (Tried and dropped: role colours; a sliding linear gradient, first across the whole agent and then
  per column; the name "Gradients".)
- **Parked or failed turns red in the heatmap (Luke, 2026-12-27).** The fleet run that had just
  ended when its feature parked or failed changes from blue to red (never fainter than 60%), in grid
  and rows; in rows the feature's own row, name and status text go red too. Its dot is red in both
  looks. It stays red until the feature's next run starts, or to the end of the session. Hovering the
  run (or the feature's name in rows) gives the fleet's own reason, since when, and the step it named
  to clear it. With nothing running, rows pan to what is parked.
  - *Where it comes from:* the archive has only a count of parks per feature. The time and reason
    are in the fleet's output log (`.builder/fleet/fleet.out`), one stamped block per stop, to the
    minute; `readStops` reads them into `activity.json` as `stops`. This is the one piece of prose
    the export takes. 66 stops in the log, 19 of them matched to a run that has a transcript; the
    rest are older than the kept transcripts or belong to features that never landed.
  - *Not done:* the agents under a parked run stay blue; only the run and the feature turn red.
- **Lit bars bounce, at the agent's own tempo (Luke, 2026-12-27).** The bounce speed and depth follow
  the agent's calls in the last minute: one long call sways slowly, a dozen calls a minute dances. This
  relaxes "no movement that is not a recorded call": the height is still the calls, the tempo is the
  call rate, an empty bar never moves, and nothing moves on pause.
- **Bars are cut into steps**, like a level meter. Flat, no glow. No peak cap above a bar (removed at
  Luke's request, 2026-12-27).
- **The bars' memory follows the playback speed**: about a second of watching, never under 20 seconds
  of session time, so the motion reads the same at 1× and 60×. "N/min" is always a true last minute.
- One line at the foot of the chart says what the features with no agent are doing (between runs,
  not picked up yet, merged).
- `KIND`, `LANE`, the hover card and the chart type styles moved from `16-run.js` to `lib/fleet.js`
  so both scenes use one copy. Fleet run is otherwise untouched.
- Tests: `node --test mockups/tools/activity.test.mjs mockups/lib/eq.test.mjs`.

## Left to the builder (my calls)

- The file is renamed, so the link becomes `#11-equalizer`; `lib/scenes.js` is updated to match.
- The decay curve, the quiet threshold and how a test command is recognised.
- A separate `activity.json` rather than growing `fleet.json`, so Fleet run loads no more than today.
- This doc is left uncommitted, like the schema doc beside it and `mockups/` itself.

## Noted for the schema doc

`session.beat` there carries only a tool-call count. A live version of this view would need it split
by band. Not changed here.
