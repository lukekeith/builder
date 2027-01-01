# Which datasets go with which charts

Status: built 2026-12-31.

## Why

What a chart can show was written down in eleven places: three lists in `metrics.js`, the choices of six charts, and two
lists in the monitor's feeds. They had to be kept alike by hand. The owner wants one index, part of the shared schema,
so that every chart that can show several datasets draws on it.

## What it does

- `app/schema/datasets.js` is the index. A dataset says which **forms** it comes in, and a chart which form it draws.
  Which goes with which follows from that, and is never listed.

  | Form | What it is | Charts |
  |---|---|---|
  | `figure` | one figure for a period, and its line by the day | KPIs, KPI chart |
  | `shares` | adds up, and whose it was | Bar, Treemap |
  | `hours` | adds up over the hours of each day | Heatmap, Clock |
  | `runs` | how much each run came to | Run density, Spread |

- A chart that always shows the same thing (the radar, the spending ridges) says so there too.
- Each form names the feed of the monitor that has it.
- The charts' own choices, the Choose a view window, the Data tab of a panel's settings, the pictures and the monitor's feeds all read it.
- A dataset has a title, what it is, what it is best for, and tags. The Data tab shows them, a card for each dataset the
  chart can show. Past eight, the tags are badges that narrow the list. The card that is on has the other charts for it.
- `GET /api/datasets` says it all: each dataset, its forms, and the charts that can show it with the settings to use.

## Decisions

- **It is code, not a table in the database.** Which chart can draw which data changes only when the code does. A table
  would be a copy to keep in step on every machine. What is read from the database is the data itself, through the feeds.
- **Forms, not pairs.** A new dataset with the form `hours` is in the Heatmap and the Clock at once, and a new chart of
  that form has all twelve datasets.
- **Tests hold it to what is there:** every chart offers what the index says and nothing else, no view keeps a list of
  its own, and the feeds have some of every dataset the index gives them.

## To add one

- A dataset: a KPI in `kpi.js` has its figure at once. For another form, add it to `MORE` and have that form's feed say it.
- A chart: a line in `CHARTS`, and `...choiceOf('<view>')` in the option of its `view.js`.
