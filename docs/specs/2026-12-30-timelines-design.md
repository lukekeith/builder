# Timelines that work together — design

2026-12-30 · built with this document

## Why

A dashboard could have a scrubber and a 30-day strip, and nothing said which was which. The long strip was a kind of
its own, set by an option (`overview`) that its settings did not know, so they claimed it showed 12 hours. The two
talked through two loose fields of the store that nothing could observe.

## What it is now

There is one kind of timeline. Each has a **window**: the stretch of time it shows. All of them read one clock, so a
dashboard has one playhead.

- **Settings**: time shown, zoom and pan, the playhead (movable, shown, hidden; kept in view), the other timelines
  (which windows are drawn here, and whether they can be moved from here), the controls, and the drawing.
- **Relationship**: a timeline draws the windows of the shorter ones, on by default. Dragged there, a window moves its
  timeline; by its edge it is zoomed. Anywhere else a drag pans the strip, and a click moves the playhead — or, where the
  playhead is only shown, brings the longest window there. The playhead is dragged by its line or the
  handle on top of it. Pulled past now or the first work on record, a strip gives and springs back; that stretch is drawn
  by the strip alone and never reaches the store. A window that would leave a longer timeline brings that one along, no further
  than it must. The timeline under the pointer is lit wherever it is drawn.
- Each says how much time it shows, in its title bar beside reset (or its row of controls, or with neither, its corner); zoomed, a press there puts it back. **Live** brings every window back to now,
  each zoomed as it was. A timeline's **reset** button, left of its settings button, goes live and puts back its own zoom.

## State

`store.timelines` (mockups/lib/store.js) is an observed list of `{ id, title, home, span, end, zoom }`. `home` is the length
it is set to, `span` the length it has now, `end` null while it ends at now. The page that lays the panels out declares the
list from the layout (lib/gridview.js); a timeline kept with the same length keeps where it was moved to.

Views change it only by actions: `moveTimeline`, `zoomTimeline`, `resetTimeline`, `goLive`, `look`, `point`. `viewEnd` and `viewSpan`,
which other views read, are computed from the shortest timeline. The rules themselves are pure, in lib/timelines.js, with tests.

Windows moved and zoomed to are not saved: a dashboard opens at now, at its set lengths. A preview in a settings dialog
reads this state and changes none of it (`frameElement.preview`).

## Decisions

| Decision | Why | Not taken |
|---|---|---|
| A timeline is found by its panel's id | Two timelines of the same length stay two | By length or title |
| Hidden windows are what is stored (`hide`) | A timeline added later is shown without a visit to the settings | Storing the ones shown |
| Longer ones cannot be drawn on a shorter one | Their window would cover the whole strip | Offering it and drawing nothing |
| Old settings are converted (migration 011) and still read | Dashboards and links keep working | Dropping `overview` |

## New dashboards

"+" opens a draft (`/d/new`) that is not stored. It becomes a dashboard when a layout is chosen or drawn, or it is
named. Going to another tab keeps what was drawn and otherwise leaves nothing; Escape returns to the dashboard it was
asked for from. Storing an empty one and deleting it on the way out was not taken: a closed window would leave it behind.
