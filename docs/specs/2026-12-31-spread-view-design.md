# Spread view — design

**Status:** built, 2026-12-31; to be approved in the catalog. `app/views/spread/`, `app/lib/spread.js`.

How long each kind of run takes, or what it comes to, as peaks rising from one surface. It answers: what is usual for each
kind, how much does that vary, and is one at work now slow?

It began as a picture of five percentages drawn as humps, where the shape said nothing. Here where a peak stands is what
is usual, how broad it is how much that varies (8 in 10 runs), and how high it is how many runs there were.

## Decided

- **One surface, not one chart behind another** (the owner). The first cut drew each kind's distribution as a ridge with
  an edge. It read as area charts in 3D, and was turned down. Now they rise from one sheet that runs out into the
  background on every side, each its own color, with no edges.
- **Particles, flowing or a smooth surface,** and how many particles and how large (the owner). Particles is the default.
  Flowing is rows of them running along the scale and over the peaks. They have the surface's color, and take a peak's as they climb it:
  in streams with tails, or as one even sheet. All go at one
  speed over the surface itself, uphill and down, so none hurries over a peak.
- **With no graphics card** it has fewer particles and stands still: the processor could not keep up with it.
- **No dots for the runs at work** unless they are asked for (the owner): over a live peak that has sunk they say nothing.
  How many are at work, and which are slow, is said by the figures either way.
- **How large it is** can be set (the owner), from 50% to 150% of what fits from every side. The camera zooms, so its
  perspective stays as it is.
- **Live heights** (the owner): a peak can be as high as the tokens a second its runs wrote over the last minute, or as
  the number of them at work, and glides from one to the next. Where it stands is still what is usual. It is framed for
  any of them at its tallest, and what there is of them, summits to surface, is kept in the middle as they rise and sink. The heights are worked out on the graphics card. A kind
  something goes on in takes the place of one where nothing has for ten minutes.
- **The flow can follow the tokens being written** (the owner), all of it at one speed. It is steady until set so.
- **Values** (the owner): KPIs on one of the four sides, as the Token monitor has them; or a name and a figure over each
  peak; or both, or neither. They are KPIs across the top until set otherwise.
  Their room is dragged, and the panel keeps it.
- **A peak is a rounded shape made from three figures** (the middle run and the 8 in 10 about it), not a histogram. A kind
  that goes two ways no longer shows two bumps. Run density shows single runs.
- **Peaks meet, and each summit is as high as it says:** what a neighbor adds is taken off.
- **In 3D, with Three.js** (the owner). It is the second library in `app/vendor/`, as published (r184), and only this
  view loads it. One canvas for a panel, drawn when something changes; given back when the panel goes.
- **It only turns** (the owner): no tilt, no zoom. It is seen from the front, to one
  side and well above, nearly as an isometric drawing is, so more is in sight. How it is framed is worked out once for the whole way round, from the
  size of the panel and the peaks, and nothing of it changes while it turns. What is centered is the whole shape, summits to feet. It turns slowly by itself, once in 90
  seconds, until its button in the title bar, left of settings, is pressed. It stands still while something is pointed
  at, and where the system asks for less motion. The panel remembers the button; changing the setting overrides it.
- **Its settings begin with KPIs and labels, then Rotation** (the owner): on or off, and a slider for how fast, from 270 to
  27 seconds a turn. The button in the title bar holds until either is changed.
- **The scale is on the side facing us,** and fades out as it is turned edge on. Names glide, so none jumps.
- **Tallest at the back,** as it is first seen, so it hides nothing.
- **The scale is by powers of ten,** as Run density's is.
- **A slow run** is past where 19 in 20 of its kind end. It needs 40 runs of that kind.
- **A project or a model has the color it has in the Bar view.** What has few runs is left out.

## What the records say

- On a month of real runs the kinds of work stand apart: reviews and fixes take under a minute, builds some three,
  walks nine. Work at the keyboard goes two ways: a few seconds, or a quarter of an hour.
