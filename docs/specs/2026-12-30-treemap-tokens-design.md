# Token history, a treemap of anything, and a token monitor

Status: built 2026-12-30. Neither view is approved for dashboards yet.

## Idea

The treemap showed one thing: time by project and feature. It should answer the other questions people have of it: what is
at work now, what the money goes on, how much is rework. And the Tokens a second KPI should have a view of its own, with
a chart, the figures that matter and a heatmap. Both need tokens over time, which the database did not keep.

## Decisions

- **Output tokens**, as the KPI counts them. Input, cache writes and cache reads are stored beside them but not shown: cache
  reads are over a hundred times the rest and would drown it.
- **Stored by agent, minute and model** (`tokens`, migration 008), folded into ten minutes after two days. Transcripts read
  before this are read once more for their tokens alone, a little at a time (`collect/tokens.mjs`).
- **One set of rows, grouped in the page.** The monitor sends a row for each project, feature, kind of work and model
  (`focusOf`); `lib/treemap.js pivot` puts them together any way. A new map is a line in `MAPS`.
- **Active time is shared out** among those at work at once, first by project and then by agent, so every grouping adds up
  to the Active time KPI. Before, an hour of two projects side by side counted twice.
- **Kinds of work**: what an agent was sent to do; for a fleet run itself, the stage it began in; a person's session is
  'at the keyboard', and a headless run started outside a fleet is 'headless runs': nothing on record says what it was for.
- **Working now keeps its places.** Blocks are laid out again by size only when the order is well out (1.6 times), and
  slide to their new size.
- **The lowest**, the foot of an average's range, is of the bars that are over and had any tokens.
- **The figures and the heatmap go on any side of the chart** (`side`), picked on a drawing of the box with that side lit
  (`lib/side.js`, an option type any view can use). Beside the chart, time goes down the heatmap; under 420 pixels wide
  they go underneath.
- **The chart is held against its average or a target** for a work day, in one color above and another below; neither is good
  or bad, so both are the user's to pick (`lib/swatch.js`). One target serves every period: an hour is an eighth, a week five.
- **The heatmap is also a view of its own** (`29-token-heatmap`): the same hours, with totals along the edges, following the
  dashboard's clock. Its lines and shades are `lib/heat.js`.
- The sample records go through the same code as the real ones, in place of figures made up on the page.

## Feeds

`kpis:focus` (at most every 20 seconds) · `kpis:agents` (5 seconds) · `tokens` · `tokens:now` (2 seconds): `lib/feeds.js`.

## Not in it

Tokens by activity (a reply is not tied to what its time went on) · commits by anything but project · input and cache in the view.
