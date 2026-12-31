# Test runs view — design

**Status:** built, 2026-12-31. The view is on `main`; the service's status file is on the branch `verify-steps`.

A view for the monitor: each run of the test service (`scripts/verify/`) is a glob in the column of the step it is in,
and travels when the run moves on. `app/views/test-runs/`, title "Test runs", unapproved until the owner approves it.

## What the code and the records say

Read from `scripts/verify/run.mjs` and `serve.mjs`, and from about 5,700 finished runs in ten projects on one machine.

- **The step cannot be told safely from outside.** A command running in the target branch's copy does not always mean
  judging: a check with `compare: lines` runs there as part of the check itself, with nothing failed. A retry in the
  run's own copy looks like a first run, and so does a suite run again because it left no report.
- **Most runs are short.** Started to done, median and 90th percentile: commit 2.6 and 10 min, phase 3.5 and 11, merge
  7 and 21. One in eleven took under 30 seconds: skipping steps is ordinary.
- **Some go straight from Queued to Result:** only documents changed, or an earlier green already covers the commit.
- **Many can wait or finish at once:** up to 17 waiting in one project, and up to 32 finished in an hour.
- **A folded run ends as `done`, with the verdict of the run it went into.** Drawn as it is written, one result would
  show twice. `foldedInto` says which to leave out. It can fold into a run that is already going.
- A request's file name starts with the time it was made, so new ones are found without opening the old.

## The data: record the step first

The service writes what it is doing. No guessing from processes, now or later.

- `.builder/verify/running/<id>.json`, replaced whole at each change, removed when the run ends:
  `{ id, slot, startedAt, limitMs, steps: [{ step, at, name?, app?, n?, of? }] }`. The last entry is the present one:
  `{ step: 'checks', name: 'types', app: 'api', n: 3, of: 21 }`. Steps: `preparing · checks · suites · judging · tracing`.
- When the run ends, `steps` goes into its request file, so past runs have theirs from then on.
- A status file that cannot be written never affects the run.

**Until a project's service has this, its step is `null`:** the run lies across Preparing to Tracing as one long shape,
with its name and time on it. Where others share its row it is a small ring instead, and hovering says why.

The monitor reads it as a live state, `tests`, sent over the socket like the others and worked out only while somebody
looks (`monitor/feeds/tests.mjs`; its fields are in `app/lib/feeds.js`). A finished request is read once; only open ones are read again. `results.jsonl` is never opened.
No database table, so no migration.

## The picture

**Style A**, the columns divided by lines. A capsule crossing one line reads as one thing; across B's gaps it would be
crossing between boxes, inside a panel that is itself a box. Lines are `--rule`, the background is the panel's.

    QUEUED    │ PREPARING │  CHECKS   │  SUITES   │  JUDGING  │  TRACING  │  RESULT
              │           │           │           │           │           │
              │           │ (●) search│           │           │           │
              │           │     4:12  │           │           │           │
              │           │           │           │(●) exports│           │
              │           │           │           │    0:38   │           │
     (●) cart │           │           │           │           │           │
     after exports        │           │           │           │           │
              │           │           │           │           │           │ (●) login

- **The glob:** up to 48 px across: a centre with a ring of the same colour at half strength, always. The feature's name
  to its right; under it the time at this step and one word for the kind.
- **Colour:** the project's. In Result, how it ended: green, red, amber for `env-broken` and `conflict`, grey for
  `cancelled` and `gone`. Under the pointer: white.
- **At rest** nothing moves but the time.
- **Near its limit:** past two thirds of the command's time limit the time turns amber, with "of 15 min" after it.
- **Waiting says why:** "after exports" for a merge held by another merge into the same branch, else "for a slot".
- **On hover:** the command and its app, "check 3 of 21", total time since it was asked for, commit, target, what
  failed and which commit broke it. The way it came is drawn along its row, with the time at each step. A click picks the feature's run for the dashboard, where there is one.

## The motion

One shape with two edges. The leading edge goes first, passes its place by a few pixels and comes back; the trailing
edge lets go 140 ms later. It is a circle again in about a second at most, however far it went.

**A run only ever travels across, in a straight line, never diagonally.** It keeps its row from when it appears. It stops
at the first place on the left of the next column, and whatever stands in its way is pushed to the right.

**Sideways the globs are bodies, not positions in a table.** Each is pulled to the left wall of its column and none can
be where another is, so one can come in at any moment and the rest give way, and close up when it goes. It is a small
solver of our own (`app/lib/testboard.js`) and no library: there is one direction and one kind of body, and the same
input always gives the same picture, which is what lets it be tested.

## The questions

1. **Stacking: none, one or dozens.** There are as many rows as the fullest column needs, and sizes follow from that, not
   from how many runs there are in all. A new run takes a row where its place is free. When a cell has more than one they
   stand side by side and the words go; hovering gives them back. Room is made at once and taken back only when half
   would do, so sizes don't flicker. Each heading carries its count. Nothing is ever hidden behind "+9 waiting".
2. **Faster than the animation, or steps missed.** There is one journey per run: from where the glob is now to where the
   run is now. News that arrives on the way changes where it is heading, and nothing queues. It passes over what it
   missed without stopping. After a hidden tab or a lost connection, everything is simply in its place.
3. **Backwards and skipping.** The same motion with the left edge leading. Over several columns it is one longer capsule.
   A folded run shrinks away where it stands; the run that took it in says so under the pointer.
4. **Leaving Result.** Green leaves after 10 minutes; anything else stays until a newer run of its branch finishes, or
   for 2 hours. It shrinks away. The day's count is at the foot of the column.
5. **Small panels.** Under about 110 px a column, Preparing to Tracing become one column, "Testing", with the step as a
   word beside the glob. With reduced motion a glob changes place at once.
6. **Nothing running.** The columns and any recent results, with "No tests running" and what finished last, and when.
7. **Selection and the clock.** It follows the project that is picked, or shows all of them. It always shows the present.
   Replaying the past can follow once finished runs have their steps on record.

**Options:** labels beside the dots (off unless turned on),
when green ones leave (5, 10, 30 min, 2 h), kinds shown (all, or without commit runs), columns (lines or
panels).

**Not shown, because nothing records it:** progress inside a command, and which agent asked.

## Decided by the owner, 2026-12-31

- The step is recorded first, with no guessing.
- Style A, the columns divided by lines.
- A ring is always its centre's colour at half strength, in Result too; under the pointer a glob is white.
- Seven columns in one line. Movement is horizontal only: to the first place on the left, pushing the rest right.
- Every bucket must take none, one or dozens.
