# Choosing a view by what one wants to know

Status: built 2026-12-31.

## Why

A panel is about what its owner wants to know. The chart that shows it comes second. The window listed charts, so a
figure such as lines added could only be found by first guessing which chart had it as a setting.

## What it does

- The steps are the same: choose a view, set it up, apply.
- The window has the subjects down its side, in groups, with a search over them. A subject shows the questions that can
  be answered about it. Each is a view, already set up to answer it.
- All views is still there, the ones that suit the panel's shape first.
- The settings screen says what the panel is about, with the other ways to show the same thing beside it.
- Only approved views are offered, as before. Saved dashboards are unchanged: a panel keeps a view and its options, and
  what it is about is worked out from those.

## How

- `app/schema/subjects.js` holds the subjects. Every KPI is one, so a new KPI is there at once. A test holds that every
  view is under a subject, and that every question sets its view up with options the view has.
- `app/pages/dashboard/choosing.js` is the window; `settings.js` is the screen after it.
- The views in the window are pictures, `app/views/<name>/thumb.jpg`, made by `node dev/thumbs.mjs` from the invented
  records. Nothing is drawn until a view is picked. A picture shows the kind of view, not the figure picked.

## Not yet

- Tokens, spend, lines, files, test runs and failed steps for each run, so Run density can show them.
- The treemap and the heatmap for any figure that can be counted.
