# Run density view — design

**Status:** built and approved, 2026-12-31. `app/views/run-density/`, `app/lib/density.js`.

Where finished runs lie by how long they worked and what they came to (tool calls until told otherwise), with the runs at work as dots
moving over them. It answers: what is usual, and is one at work now unlike the rest?

## Decided

- **Hexagons by default** (the owner, from a mockup of both); contours are the other choice of "Drawn as".
- **Both scales are by powers of ten**, 6 s to 3 h across; up the side each metric has its own.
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

## What it can show

Six metrics, each a setting ("Up the side"): tool calls, tokens written, spend, lines added, files changed and
test runs. In Choose a view each is a card of its own under Density, with its own picture.

- The five beside tool calls come from a feed of their own, one at a time and by ten minutes
  (`monitor/feeds/measures.mjs`), so the work feed every other view reads does not grow.
- A run with none of it is left out, and counted at the top: it has no place on a scale of powers of ten.
- **Spend is a share.** A session records its cost together with the agents it sent out. Each kind of agent's cost is
  shared out by the tokens each one used. A session at the keyboard records its cost when it ends, so while it is at
  work it is not shown for spend.
- On a month of real records tokens and spend spread out as well as tool calls do. Lines, files and test runs each have
  about four runs in ten. Failed steps was tried and dropped: under
  three runs in ten have any, and mostly one. The treemap and the heatmap show those.

## Live, and looking back

Live, the dots are the agents the monitor says are at work, with what is on record of each. On a dashboard looking
back, it shows that moment: what was over by then, and what was at work.

## Later

Squares and a smooth shading as further ways to draw it.
