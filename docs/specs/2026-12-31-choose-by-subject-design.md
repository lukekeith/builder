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
  records. Nothing is drawn until a view is picked. A picture shows the view, not the metric picked; a view
  that can be told what to show (KPIs, KPI chart, Heatmap, Bar, Treemap, Run density, Clock) has one for each metric, and under its
  kind of chart a card for each. More than sixteen cards are put under the metrics' headings.
- The treemap takes any figure that can be counted, and so shared out: active time, spend, tokens, commits, tool calls,
  agent runs, sessions, fleet runs, lines, files, test runs, failed steps, tasks and features landed, and who is at work
  now. A rate or a median has no share of a whole, so it has no treemap. The counts are `monitor/feeds/counts.mjs`.
- The Heatmap (it was the Token heatmap) takes what adds up over the hours: twelve figures, `monitor/feeds/hours.mjs`.
  Different files do not: one changed in two hours would count twice.
- The cards of one kind of chart are mixed: some clocks are rings, some bars are by day, some lines have a trend. Which
  is which is fixed (`app/schema/looks.js`). A card's picture is of its look, and picking it sets the panel up so. The
  metric a panel shows already keeps the settings it has.
