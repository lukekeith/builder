# Choosing a view by metric and by kind of chart

Status: built 2026-12-31.

## Why

A panel is about what its owner wants to know. The chart that shows it comes second. The window listed charts, so a
figure such as lines added could only be found by first guessing which chart had it as a setting.

A first version named each view by the question it answers, under groups that opened and closed. The owner found the
questions too wordy and the groups a bother: the window is for scanning.

## What it does

- The steps are the same: choose a view, set it up, apply.
- The metrics are down the side, under headings, all in sight. The kinds of chart are tags over the views. Either is
  enough, and both together narrow it. What does not go with the pick is dimmed.
- A card is a picture, the view's name and its kind of chart.
- Views that are about no metric (the pipeline, the work list, one run) are under All, and under their kind.
- The search looks at metric names, then at view names and kinds, then at what a metric is about.
- The settings screen names the metric, with the other views that show it.
- Only approved views are offered, as before. Saved dashboards are unchanged: a panel keeps a view and its options, and
  its metric is worked out from those.

## How

- `app/schema/metrics.js` holds the metrics and the kinds of chart. Every KPI is a metric, so a new KPI is there at once.
  Tests hold that every view has a kind, and that a metric sets its views up with options they have.
- `app/pages/dashboard/choosing.js` is the window; `settings.js` is the screen after it. What scrolls is a `scrollView`.
- The views in the window are pictures, `app/views/<name>/thumb.jpg`, made by `node dev/thumbs.mjs` from the invented
  records. Nothing is drawn until a view is picked. A picture shows the view, not the metric picked.

## Not yet

- Tokens, spend, lines, files, test runs and failed steps for each run, so Run density can show them.
- The treemap and the heatmap for any figure that can be counted.
