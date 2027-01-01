# running-now — spec
> md · ticket: none

## Idea

**Why.** The owner watches several fleets and sessions at once. Today a Run panel draws one of them, and the rest are seen
by picking each in turn. This gives one picture of everything that is running, for a glance.

**What success looks like.** With nothing picked, a Run panel shows every feature a fleet is building and every session and
agent at work, in all projects, and which of them is stopped on the owner. Nothing has to be clicked to know that.

**In your words.** "a single visualization representing all currently running things" → D1 · "limit the amount of text on
each thing" → D5 · "the default view for any Run panels" → D2 · "make sure the timescale is even" → D4 · "do not reserve
space on the left for the labels and colors … so the chart itself is edge to edge" → D6 · "place the names in the gap
between each thing" → D6 · "that can be a config setting for this chart" → D7.

**The concept.** One timeline. Each running thing has a row, and all rows share one clock with an even scale and a line at
now. A feature climbs to its merge as in Fleet run, with a loose forecast right of now. A session is a band of its work by
kind, a tick for each step, as in Session run, and the agents it sent out are thin lines over it.

**How it fits today.** Run (`app/views/run/`) draws Fleet run or Session run by what is picked, and the newest fleet run
with nothing picked. What is running can be told from records there already: `work` (stretches of every session and run),
`fleet` for all projects, `session` for one session's steps and agents, `waits` for stopped features, and `sessions` for
the sessions open now.[^1] A dashboard also picks a fleet by itself the moment one starts.[^2]

**Approaches considered.** *Chosen:* One timeline: progress is read from a shape, and time is true. *Rejected:* Branches
off one trunk (progress only a number); Tiles (no time, so no forecast); both forms in one view (more to keep up). A clock
with recent time wider was drawn first and rejected by the owner: it bunches up on the left.

[^1]: `app/lib/feeds.js`, `app/lib/running.js`, `monitor/feeds/sessions.mjs`
[^2]: `app/pages/dashboard/looking.js`, `follow`

## Apps

| App | In scope | What changes | Section |
|---|---|---|---|
| builder | ✅ | `app/`: a new view, Run's default, what a dashboard picks by itself, the work list's mark; `monitor/`: one field on the `sessions` feed | §builder |

**Sequencing:** the feed's field first, then the view, then Run and the dashboard. Built beside
`2027-01-01-monitor-backend-structure`, which moves `monitor/feeds/sessions.mjs` (the owner's choice, 2027-01-01): whichever
lands second takes the field to where the file then is.

**Backward compatibility:** the field is additive. Saved dashboards keep their panels; a Run panel on one shows the new
view once it is approved (D3).

**Blast radius:** every dashboard with a Run panel, those without a work list too (D17, D20); every view that reads
`context` (Session run, Detail, the work list, and all that show the picked project); Fleet run and the work list, each
of which gives a part of its code to `lib/` (D18, D19).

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
| D1 | What has a row | In all projects together, whatever project the dashboard looks at (a panel held to one project: that project): each open fleet feature with a run going, or between two runs of a fleet at work, or in `waits.open`; each session or headless run outside those features that `isRunning` (`lib/running.js`) says is at work, or that is stopped to ask (D9). Agents are drawn in the row that sent them, never as rows. Idle open sessions, queued features and waits the owner ignored have none — a glance at work, not a list of windows; rejected: every open session, as most are idle | user 2027-01-01; the edges (assumed at brainstorm) |
| D2 | Run's default | Run draws `running-now` when nothing is picked (`context.run` is null), and Fleet run or Session run when something is; rejected: the newest fleet run, because it shows one of many | user 2027-01-01 |
| D3 | Before it is approved | Run draws `running-now` only once `views/approved.js` lists it, and until then is as it was; approving is the owner's, in the catalog — rejected: switching when it lands, because that puts an unapproved view on every dashboard | (assumed at brainstorm) 2027-01-01 |
| D4 | Timescale | The same number of minutes to every pixel, left and right of now; clock times along the bottom; now at 70% of the width; 3 hours to its left at first. The wheel zooms about now, from 20 minutes to 24 hours, and a double click goes back to 3 hours. What began earlier runs in from the left edge — rejected: recent time wider, because it bunches up on the left | user 2027-01-01; the numbers (assumed at brainstorm) |
| D5 | Words on a row | Its name; of a feature its percentage at now, and "2h to go" where its merge is off the right edge; `needs you`; `merged` or `done` on a finished one. Everything else is in the card on hover — rejected: task titles and stages in the drawing, because Fleet run has them, a click away | user 2027-01-01; the list (assumed at spec) 2027-01-01 |
| D6 | Names | No column for them: the drawing is as wide as the panel. The project's color square and the name are at the left, in the gap between one thing and the next; no dividing lines — rejected: a column on the left, because it takes a sixth of the width | user 2027-01-01 |
| D7 | Where a name is | A setting, Names: `above` the thing it names (default) or `below` it, on `running-now` and on Run — rejected: one fixed place, because the owner wants to choose | user 2027-01-01 |
| D8 | A click | Picks that thing as the work list does (`selection.set` with its project and run; a feature picks its fleet run), so Run opens it in full and the other panels follow. Run's title bar then has an "All running" button, which clears the run and leaves the project — rejected: opening it in this panel alone, because that is a second way of picking | user 2027-01-01; what the button clears (assumed at spec) 2027-01-01 |
| D9 | `needs you` | A feature: while it is in `waits.open` (parked or failed). A session: while Claude Code's own status for it is `waiting`, as for a question or a permission. One that has finished its turn does not say it — red always means work is stopped on the owner; rejected: also at the end of a turn, as sessions left open would stay red | user 2027-01-01 |
| D10 | When one ends | Its row is dimmed for 10 minutes, marked `merged` (a feature that landed) or `done` (a session or run), then the gap closes. A feature that failed is `needs you` and stays — rejected: leaving at once, because a merge would be missed; staying until seen, because they pile up | user 2027-01-01 |
| D11 | Another moment | With the dashboard's clock at an earlier T, the rows are what was running then: features with T between the start of their first run and their landing or last run's end, and sessions with a stretch of work within 10 minutes of T. The forecast is `predict` at T. `needs you` is said only at the present, as it is not kept over time for sessions — rejected: always now, because it would be out of step with the panels around it | user 2027-01-01; the rules (assumed at spec) 2027-01-01 |
| D12 | Order | Features first, nearest to merging on top; then sessions and runs, longest going on top. Worked out again only when a row joins or leaves, so rows do not trade places as they move — rejected: needing-you first, because that moves rows under the pointer | (assumed at brainstorm) 2027-01-01 |
| D13 | More than fits | Rows share the height, a feature 1.7 times a session, down to 64 px and 44 px; past that the list is dragged up and down, and a tag counts what is out of sight and who of it needs the owner ("9 more below · 1 needs you") — rejected: ever thinner rows, because they stop being readable | (assumed at brainstorm) 2027-01-01 |
| D14 | Nothing running | Says "Nothing is running", with the name of what ended last and how long ago — rejected: falling back to the newest fleet run, which looks as if it were running | (assumed at brainstorm) 2027-01-01 |
| D15 | When a fleet starts | `looking.js` moves the dashboard to its project and fleet run (`project`, `fleetRun`, `seen`) and no longer sets `run`, so Run stays on everything. A kept `run` that the dashboard had picked by itself (a fleet whose id is `seen`) is dropped on opening; one the owner picked is kept. While D3 holds the view back, a fleet is picked as before — rejected: jumping to the new fleet, because Run would hardly show everything while a fleet runs; moving nothing, because the panels of one project would stay on an old one | user 2027-01-01; the kept pick (assumed at spec) 2027-01-01 |
| D16 | The work list | Its mark follows `context.run`: cleared when the run is cleared by "All running", and on what was picked in `running-now` — rejected: leaving the old mark, because it says something is picked that is not | (assumed at spec) 2027-01-01 |
| D17 | Where it can be used | `running-now`, title "Running now", is a view of its own: in the catalog, and on a dashboard by itself once approved. What the two declare that they `provide` is D20 (was `['project', 'run']` for both) — rejected: a mode inside Run only, because it could not be put on a dashboard by itself | (assumed at brainstorm) 2027-01-01 |
| D18 | What is one row of work | The grouping of `work` units into items (`take` in `views/worklist/draw.js`: stretches of one session within 20 minutes are one item; headless runs joined by feature; those inside a fleet run of their project, for one of its features or for none, are part of it) moves to `lib/`, and the work list and `running-now` both use it, so a pick has the same `ids` and `at` in both and the work list can mark it. This is how D1's "outside those features" is told — rejected: a second grouping, because the two would drift; giving a headless run with no feature a row during a fleet run, because the records cannot tell it from the fleet's own | auto (recommended) 2027-01-01 |
| D19 | Whose past a forecast is from | The feature's own project's: `estimates` over its features landed before the fleet run it is in began, or, with fewer than 5 of those, all its landed features outside that run — the rule Fleet run has. Worked out for each project apart, though the records are read for all at once — rejected: medians over all projects, because the same feature would have another merge time in Fleet run | auto (recommended) 2027-01-01 |
| D20 | What Run and Running now let a dashboard pick | Both `provide: ['run']`; Run only while `views/approved.js` lists `running-now`, else nothing, as today. `contextOf` narrows to a project when a view there provides `project`, or when a run is picked. So on a dashboard with Run and no work list every panel shows all projects until something is clicked, then that thing's project, and all again after "All running"; with a work list all is as D8 and D15 say — rejected: providing `project` too, because such a dashboard would be held to the last fleet's project from the moment it opens, with no way back | auto (recommended) 2027-01-01 |
| D21 | Telling the dashboard's own pick from the owner's | `Selection.now` has `picked`: true whenever a view sets `run`, false where `looking.js` does; kept with the focus. On opening, a kept fleet run whose id is `seen` is dropped only where `picked` is not true (kept from before, or the dashboard's own), and only while `running-now` is approved — rejected: going by `seen` alone, because the owner picking the fleet they were moved to would be dropped as well | auto (recommended) 2027-01-01 |
| D22 | The clock on a click | It stays where it is, except for a feature whose fleet run is not the one Fleet run would draw at that moment (Fleet run draws the last of the project begun by the clock): then it goes to the middle of that fleet run, as the work list takes it. "All running" puts it back to live only if the click had moved it, which `Selection.now.took` says until another run is picked — rejected: never moving it, because Fleet run would open on another fleet; always, because a row in sight is already at this moment | auto (recommended) 2027-01-01 |
| D23 | When work is over | A session Claude Code says is idle or closed: at its last work, its agents' included. One it says nothing of, and a headless run: when it has been quiet for `QUIET` (10 minutes), so it is at work until then and `done` for the 10 minutes after. At an earlier T: at work while a stretch covers T, `done` for the 10 minutes after the stretch; a landed feature is `merged` for 10 minutes after T passes its landing — rejected: counting a headless run's 10 minutes from its last call, because they are over by the time it is known to have stopped | auto (recommended) 2027-01-01 |
| D24 | A stopped feature with no run on record | `fleet` leaves it out, so its row is made from its entry in `waits.open`: name, project, `needs you`, a level line at 0% from `at`. With no fleet run that had it, a click picks nothing — rejected: no row, because red would be missing where the owner is needed | auto (recommended) 2027-01-01 |
| D25 | A link to a picked run, with no work list | The work list is what reads `?run=` today. On a dashboard with none, `looking.js` picks the runs the address names — rejected: leaving it, because D20 puts a pick in the address there and the copied link would open on something else | auto (recommended) 2027-01-01 |
| D26 | No title bar | A double click opens the panel's settings there, as in every view, and does not reset the zoom; "All running" is then drawn in the panel's top right corner — rejected: taking the double click, because the settings could not be reached | auto (recommended) 2027-01-01 |

## Contract

| Contract | Producer | Consumers | Auth | Request | Response | Errors |
|---|---|---|---|---|---|---|
| `sessions` feed (`/api/sessions`, topic `sessions:now`) | `monitor/` | `running-now`; Session run and the work list read it unchanged | none (local) | as today | as today, and `sessions{}.asks: true` where Claude Code's status is `waiting`; left out otherwise. `busy` stays true for it, as today | as today |

## Schema & API changes

No schema change (established 2027-01-01). The one field above is read from Claude Code's session files when asked for and
is not stored. Of `waitingFor`, which those files also have, nothing is taken.

## builder

**`monitor/`** — `openSessions` adds `asks`; `app/lib/feeds.js` describes it, optional.

**`app/lib/running-now.js` (new)** — the rules, with no page: `rowsAt(records, T, now)` → the rows at a moment, with kind,
name, project, start, end, state (`going · asks · over`) and order (D1, D9, D10, D11, D12); `heights(rows, room)` (D13).
It uses `isRunning` and `mark` from `lib/running.js`, whose quiet rules stay the one place they are; what an item needs
for them is `now`, its last run's id, and `till`, the latest end of its agents (`work` units of kind `agent` whose id
begins `<run id>/`). A feature is matched by its id (`<project id>/<name>`), never by the name `fleet` gives it, which
has its project added where two projects have one alike. The work list's grouping moves to `lib/` (D18).

**`app/views/running-now/` (new)** — `view.js` (scope `machine`, `fit: [1.3, 4]`, option `names`), `draw.js`, `view.css`,
`docs.js`, `thumb.jpg`. Canvas, filling its container at any size. Colors from `lib/palette.js`: project colors by
`projectColors`, work by `KIND`, `LANE` and `ACTS`. The climb and the forecast come from `lib/forecast.js`; where the
climb's shape is worked out inside `views/fleet-run/draw.js`, that part moves to `lib/` and Fleet run uses it from there,
so the two agree on how far a feature is; `estimates` is asked project by project (D19). Session bands use `actOf` and `groups` from `lib/stages.js`; agents, `lanes`.
Records: `work`, `fleet` with `project: '*'` (the pinned project's where the panel is held to one; asked with
`panel.data.open`, as `panel.data.fleet` follows the picked project and draws anew), `waits` and `sessions` followed; `session` read for the sessions on show
only, and again when `work` changes and its own units did. Flat: no glow; the one moving thing is the edge at now.

**`app/views/run/`** — picks between the three views (D2, D3), takes `names`, has the "All running" button, and on a page
of its own gains `kind=all`, now the default; until approval that draws the fleet, as today (D3). The button joins what
the view inside puts in the title bar: each `bar.set` replaces all of it, so Run adds its own to every one. Its docs say so.

**`app/pages/dashboard/looking.js`**, **`app/views/worklist/draw.js`** — D15, D16, D25. The work list reads `context.run`
only when records arrive today; it is to react to it, and not before a link it was opened on has been taken.
**`app/lib/context.js`**, **`app/stores/session/selection.js`**, **`app/stores/ui/dashboard.js`** (`keepFocus`) — D20, D21,
D22. The monitor keeps the focus as it is given: nothing changes there.

**Lists** — `views/index.js`, `schema/metrics.js` (`timeline`), `schema/datasets.js`, `schema/names.json`,
`dev/parity/bars.json`. One changeset: minor, a new view and a new default. `app/views/approved.js` is not touched.

The look to match is the mockup beside this file, form 1 (`mockup.html?v=1&n=9`; `n=18` is a busy one, `names=below` the
other setting). Its records are made up, and its forecast is a stand-in for `lib/forecast.js`.

## Testing

**builder**
- `monitor`: `waiting` gives `asks: true` and `busy: true`; `busy`, `idle` and `shell` have no `asks`.
- `rowsAt`: each way to have a row and each way not to (D1); a session that asks; a feature that failed; 9 and 11 minutes
  after an end; a merge; a moment in the past; a headless run of a feature has no second row; the order holds while
  percentages move.
- `heights`: fits; at the least heights; more than fits, with the count below.
- Run: nothing picked, a fleet, a session; approved and not.
- `looking`: a fleet that starts sets no `run`; a kept pick of the owner's stays, of the `seen` fleet too; one made by
  itself is dropped; not approved, all as before; a link with no work list is picked.
- `contextOf`: only `run` provided, and nothing picked: all projects; a run picked: its project; cleared: all again.
- The shared grouping gives the work list the items it gave before, and a pick made in one is found in the other.
- A headless run 9 minutes quiet is at work, 11 is `done`, 21 is gone; two projects with a feature of one name; a stopped
  feature with no run; a forecast that equals Fleet run's for the same feature and moment.
- Fleet run draws as before once its climb is shared: `npm --prefix dev run pictures` on that view.
- `mounts`, `together` and `bars` draw the new view in a browser and it leaves nothing behind.

**How light it has to be.** With 20 rows, 12 of them sessions of 2,000 steps: first drawing within 1 s, a frame within 8 ms.

**The walk** (the sample records, then the owner's own)
1. In the catalog, open Running now: features, sessions and an agent run are there; the times are evenly spaced.
2. Zoom in and out, double click; switch Names between above and below; make it small and large.
3. Hover a row: a card. Click it: on a dashboard, Run opens it in full; "All running" goes back, and the work list's mark goes.
4. Have a session ask a question: its row says `needs you` within a few seconds, and stops when it is answered.
5. Let a session end its turn: dimmed, `done`, gone after 10 minutes.
6. Drag the dashboard's timeline back two hours: the rows are what ran then.
7. Start a fleet: its features join, and Run does not jump.

## Out of scope

- Starting, stopping or answering a run from this view.
- The Branches and Tiles forms.
- Panning this view sideways: the dashboard's own timeline moves it.
- Keeping when sessions waited, so that it could be shown for the past.
- Changing the shipped starter dashboards: their Run panel gains the default without an edit.

## Findings & risks

| # | Finding | Resolution |
|---|---|---|
| F1 | Claude Code marks a session `waiting`, with `waitingFor`, while a question to the user is open, and `busy` again once it is answered (seen live, 2027-01-01). A permission prompt was not tried | build-time risk: the walk, step 4, tries both; where a permission does not say `waiting`, the row stays at work |
| F2 | Today's views read one `session`; this reads one for each on show. On the sample records each is 1–8 KB and a few ms, but those sessions are short | build-time risk: the view's task measures it against the budget in §Testing first. Over it, the `session` feed takes `since=` and sends only the steps on screen |
| F3 | A fleet is moving `monitor/feeds/` and `monitor/collect/` now | §Apps, Sequencing: the two overlap in that one file and its test, and in comments in a few views; `monitor/` gets nothing more than the field here |
| F4 | The sample records have no open sessions (`sessions`), so the catalog cannot show a session that asks | covered by tests of `rowsAt` and the walk, step 4 |
| F5 | The user saw `needs you` and `failed` both offered for an ended row; a headless run's failure is not on record | D10: a failed feature is `needs you`; an ended run is `done` |
| F6 | The audit: `fleet` for all projects joins their fleet runs into one where they overlap, and names a feature with its project where two are alike | D19, D24 and §builder match by id and by project; the fleet run to pick comes from `work.fleets` |
| F7 | `fleet` with `project: '*'` has every feature ever built, and is read again at most every 5 s while work goes on. 99 KB on the sample records; a real machine's is not measured | build-time risk: the view's task measures it with F2. Over the budget, what is worked out for landed features is kept between reads |
| F8 | Fleet run chooses its fleet by the clock, never by `context.run` | D22 |
| F9 | The backend change has moved the monitor's feeds' callers too (`states.mjs` is under `monitor/web/` on its branch) | the field touches neither: it is only in `openSessions`, its test and `lib/feeds.js` |
| F10 | `writeSessions` stores `busy` and `since` by name | `asks` goes no further than the feed; no schema change holds |

## Plan

The plan, task by task: `docs/specs/running-now/PLAN.md` (§PLAN.md).

- Phase 1 · Task 1 · The feed says which session has stopped to ask
- Phase 1 · Task 2 · One grouping of work, and one way to pick it
- Phase 1 · Task 3 · A feature's climb and its past, shared with Fleet run
- Phase 2 · Task 4 · What has a row, and where it goes
- Phase 2 · Task 5 · Running now, drawn
- Phase 2 · Task 6 · Reading, zooming and picking in it, and how light it is
- Phase 3 · Task 7 · What a dashboard looks at, and what it picks by itself
- Phase 3 · Task 8 · Run shows everything while nothing is picked
- Phase 3 · Task 9 · The work list's mark follows what is picked
