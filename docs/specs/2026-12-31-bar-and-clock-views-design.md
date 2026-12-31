# The Bar and Clock views

Status: built 2026-12-31. Not approved yet: that is the owner's, from the catalog.

## Why

The window for choosing a view had no plain bars, the easiest chart to compare things by, and nothing that shows the
shape of a day. The owner saw both as mockups on real records and asked for all of them.

## Bar (`app/views/bars`)

One view, two kinds, by the setting "Bars are":

- **Ranked.** A bar for each project, feature, type of work or model, the largest first. As many as there is room for;
  the rest are a number, for together they can be more than any one of them and would squash the scale. A line across a
  bar is what it came to in the period before.
- **By day.** A bar for each day, in parts: the six largest and the rest. 24 hours are by the hour, 90 days by the week.
  The dashed line is the average of the days that are over and had any. Today is fainter: it is not over.

It shows the fourteen figures the treemap can be sized by. What is known by its project alone (commits, sessions, fleet
runs) is offered by project alone. Features are not cut by day: they are too many to be told apart.

A project has one color everywhere: by what it wrote over 90 days, whichever figure or period is shown. A feature has
its project's. Past the sixth they are grey. Types of work have the colors they have in every other view.

## Clock (`app/views/day-clock`)

One view, two ways to draw it, for the twelve figures that add up over the hours (as the Heatmap):

- **Clock.** All the days together, a wedge for each of 24 hours. Its area is how much there was. The busiest is named
  in the middle, and the busiest eight hours in a row at the top.
- **Rings.** A ring for each day, the newest outermost, in the Heatmap's shades. A small panel has the newest days, and
  says from when.

Against the average or a target for a work day it has two colors, set as the Heatmap's are and held to the same shares:
a wedge changes color at the dashed circle, a ring's cell is one or the other.

It follows a dashboard's clock, as the Heatmap does. The Bar view does not: like the treemap, it shows the latest.

## Where the numbers come from

- Ranked: the treemap's feed. Clock: the Heatmap's. Neither feed grew.
- By day: `/api/view/days?of=&days=`, one figure and period at a time, under 65 ms on a month of real records.
- `monitor/feeds/shares.mjs` does the counting for the treemap and the days alike. A test holds that the bars of a period
  add up to what the treemap says of it, for every figure, period and grouping. Files changed is the exception: one
  changed on two days is a different file on each, so by day no total is said.
