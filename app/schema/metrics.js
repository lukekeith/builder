// The two ways to find a view: by the metric it is to show, and by the kind of chart it is.
//
//   METRICS    [{ id, title, about, group, shown: [{ view, config, look }] }]
//              view: its name · config: the options that have it show this metric, {} where it shows nothing else
//              look: how its card has it drawn (looks.js), {} for one that is always drawn alike
//   GROUPS     the headings the metrics are under
//   CHARTS     the kinds of chart, { id: its name } · chartOf[view]  which of them a view is
//   metricOf(view, config)  → the metric a view set up so shows: the one it was told to, else the first that has it;
//              null for a view that is about no metric (a list, a pipeline, one run)
//   eachOf(view)  → [{ metric, shown }] every metric a view can be told to show, once each
//   toldBy(view)  the option that says which metric it shows, for a view that can be told
//   apart(view)  is it offered once for each of them, with its kind of chart picked?
//   pictureOf(view, config)  → the name of its picture, set up so: views/<view>/<name>.jpg
//   USUAL      what a view shows until it is told: the defaults of its options
//   shownAs(metric, view, config)  → which of the metric's `shown` that is, or null
//
// The metrics are the datasets, and which view shows which is worked out from their forms: datasets.js, where both are
// added to. A new view is given its kind in chartOf (the test asks).
import { CHARTS as TAKES, chartsOf, DATASETS, usualOf } from './datasets.js'
import { GROUPS } from './kpi.js'
import { lookOf } from './looks.js'
export { GROUPS }

export const CHARTS = {
  number: 'Number',
  line: 'Line',
  timeline: 'Timeline',
  heatmap: 'Heatmap',
  bar: 'Bar',
  treemap: 'Treemap',
  density: 'Density',
  radial: 'Radial',
  board: 'Board',
  list: 'List',
}
export const chartOf = {
  kpis: 'number',
  chart: 'line',
  tokens: 'line',
  'agent-timeline': 'timeline',
  'fleet-run': 'timeline',
  ridges: 'timeline',
  run: 'timeline',
  'running-now': 'timeline',
  session: 'timeline',
  timeline: 'timeline',
  equalizer: 'heatmap',
  'token-heatmap': 'heatmap',
  'rank-flow': 'line',
  bars: 'bar',
  focus: 'treemap',
  'run-density': 'density',
  spread: 'density',
  'agent-constellation': 'radial',
  'day-clock': 'radial',
  radar: 'radial',
  trends: 'radial',
  tunnel: 'radial',
  river: 'board',
  'test-runs': 'board',
  detail: 'list',
  worklist: 'list',
}

/** what a view that can be told what to show shows until it is */
export const USUAL = Object.fromEntries(
  Object.keys(TAKES)
    .filter((view) => TAKES[view].usual)
    .map((view) => [view, usualOf(view)]),
)
export const METRICS = Object.entries(DATASETS).map(([id, { title, about, group }]) => ({
  id,
  title,
  about,
  group,
  shown: chartsOf(id).map((s) => ({ ...s, look: {} })),
}))

const set = (s) => Object.keys(s.config).length > 0
/** a lone tile is the KPI it is of, however it is drawn (tiles.js) */
const plain = (k, v) => (k === 'kpis' ? String(v).replace(/^([\w-]+):[^,]*$/, '$1') : String(v))
const told = (s, view, config) =>
  s.view === view && Object.entries(s.config).every(([k, v]) => plain(k, config?.[k] || USUAL[view]?.[k] || '') === v)
export const shownAs = (m, view, config) => m?.shown.find((s) => told(s, view, config)) ?? null
export const metricOf = (view, config) =>
  METRICS.find((m) => m.shown.some((s) => set(s) && told(s, view, config))) ??
  METRICS.find((m) => m.shown.some((s) => !set(s) && s.view === view)) ??
  null
export const eachOf = (view) =>
  METRICS.flatMap((metric) => metric.shown.filter((s) => s.view === view && set(s)).map((shown) => ({ metric, shown })))
/** these have a picture, and a card, for each metric they can show */
export const apart = (view) => !!TAKES[view]?.form
export const toldBy = (view) => TAKES[view]?.key ?? null
for (const view of Object.keys(TAKES).filter(apart))
  eachOf(view)
    .filter((x) => x.shown.config.map !== 'now')
    .forEach(({ metric, shown }, i) => (shown.look = lookOf(view, metric.id, i)))
export const pictureOf = (view, config = {}) => {
  const of = view === 'focus' && config.map === 'now' ? 'now' : plain(toldBy(view), config[toldBy(view)] ?? '')
  return of ? `thumb-${of}` : 'thumb'
}
