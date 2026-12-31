# Spread view — design

**Status:** built, 2026-12-31; to be approved in the catalog. `app/views/spread/`, `app/lib/spread.js`.

How long each kind of run takes, or what it comes to, as humps standing one behind another. It answers: what is usual
for each kind, how much does that vary, and is one at work now slow?

It began as a picture of five percentages drawn as humps, where the shape said nothing. Here all of it does: where a
hump is, how wide it is, and its area.

## Decided

- **In 3D, with Three.js** (the owner). It is the second library in `app/vendor/`, as published (r184), and only this
  view loads it. One canvas for a panel, drawn when something changes; given back when the panel goes.
- **Flat colors:** no light, glow or reflection. Glass is only how much is let through.
- **Tallest at the back,** so it hides nothing. The order is by height, so the turn is held to where it stays right.
- **Depth is a setting.** With it, one further back looks a little smaller; None is seen straight on, for exact heights.
- **The scale is by powers of ten,** as Run density's is.
- **The slow tail** is past where 19 in 20 of a hump's runs end. It needs 40 runs. A run at work past it has its color.
- **A project or a model has the color it has in the Bar view.** What has few runs is one grey hump.
- **Words are drawn over the 3D,** not in it, so they stay sharp. A line goes from each hump along the plate to where the
  scale says it, and on to its name.

## What the records say

- On a month of real runs the kinds of work stand apart: reviews and fixes take under a minute, builds some three,
  walks nine. Work at the keyboard goes two ways: a few seconds, or a quarter of an hour.
