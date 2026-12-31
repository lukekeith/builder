# Run density view — design

**Status:** built, 2026-12-31, unapproved until the owner approves it. `app/views/run-density/`, `app/lib/density.js`.

Where finished runs lie by how long they worked and how many tool calls they made, with the runs at work as dots
moving over them. It answers: what is usual, and is one at work now unlike the rest?

## Decided

- **Hexagons by default** (the owner, from a mockup of both); contours are the other choice of "Drawn as".
- **Both scales are by powers of ten**, 6 s to 3 h and 1 to 600 calls.
- **Shades are the Token heatmap's**: five steps of one color, by the square root of the count.
- **No second color for above and below a target.** The color is a count of runs of one length, which has no target. A
  number of runs for each day does have one: that is the Agent runs KPI. A limit on the length, if wanted, is a line
  across the plot.
- **Unusual is held to the run's own kind of work**, whichever kind is shown: outside the line that holds 95% of its
  finished runs, and past the middle one in time or calls, so one that has only begun is not. Fewer than 40 finished
  runs of a kind: not judged.

## What the records say

- A session has things written to it minutes after its last tool call. Its spell ends at that call, which the work feed
  now says (`units[].last`). Where it is not on record, the end of that call's half minute stands in.
- An agent or a headless run is one with its pauses. Some headless runs are taken up again for weeks, a minute at a
  time: quiet for over two hours, it was over, and what follows is another run.
- Two stretches of one session can lie over each other: its latest is the one last heard of.

## Live, and looking back

Live, the dots are the agents the monitor says are at work, with what is on record of each. On a dashboard looking
back, it shows that moment: what was over by then, and what was at work.

## Later

Squares and a smooth shading as further ways to draw it; other pairs (cost, tokens, lines), which need a feed that has
them for each run.
