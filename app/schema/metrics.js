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
// The metrics are the KPIs (kpi.js): one added there is here at once, as a tile and as a chart. Another view that can
// be told which metric to show is added to SPLIT or MORE. A new view is given its kind in chartOf (the test asks).
import { GROUPS, KPIS } from './kpi.js'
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
  session: 'timeline',
  timeline: 'timeline',
  equalizer: 'heatmap',
  'token-heatmap': 'heatmap',
  bars: 'bar',
  focus: 'treemap',
  'run-density': 'density',
  spread: 'density',
  'day-clock': 'radial',
  radar: 'radial',
  trends: 'radial',
  tunnel: 'radial',
  river: 'board',
  'test-runs': 'board',
  detail: 'list',
  worklist: 'list',
}

/**
 * what the treemap calls a metric it can be sized by, and what the bars can rank: anything that can be counted, and so
 * shared out
 */
const SPLIT = {
  'active-time': 'time',
  ...Object.fromEntries(
    [
      'spend',
      'commits',
      'tool-calls',
      'agent-runs',
      'sessions',
      'fleet-runs',
      'lines-added',
      'files-changed',
      'test-runs',
      'failed-steps',
      'tasks-done',
      'features-landed',
    ].map((id) => [id, id]),
  ),
}
/** a treemap of a period, or of now */
const map = (by) => as('focus', { map: 'time', by })
/** what Run density can hold a run to, beside its working time; Spread shows any of them, and that */
const RUNS = ['tool-calls', 'tokens', 'spend', 'lines-added', 'files-changed', 'test-runs']
/** what adds up over the hours, so the heatmap and the clock can show when it happens */
const HOURS = [
  'tokens',
  'active-time',
  'spend',
  'commits',
  'tool-calls',
  'agent-runs',
  'sessions',
  'lines-added',
  'test-runs',
  'failed-steps',
  'tasks-done',
  'features-landed',
]
/** what a view that takes a metric shows until it is told */
export const USUAL = {
  chart: { kpi: 'spend' },
  'run-density': { measure: 'tool-calls' },
  focus: { map: 'time', by: 'time' },
  'token-heatmap': { measure: 'tokens' },
  bars: { measure: 'tokens' },
  'day-clock': { measure: 'tokens' },
  spread: { measure: 'active-time' },
}
/** the views that have a picture, and a card, for each metric they can show: the option that says which */
const APART = {
  kpis: 'kpis',
  chart: 'kpi',
  'run-density': 'measure',
  focus: 'by',
  'token-heatmap': 'measure',
  bars: 'measure',
  'day-clock': 'measure',
  spread: 'measure',
}
/** the views, beside those that take any metric, that show this one */
const MORE = {
  'tokens-rate': ['tokens'],
  'agents-now': ['equalizer'],
  'active-time': ['run-density', 'trends', 'tunnel'],
  'fleet-runs': ['agent-timeline', 'fleet-run'],
  'agent-runs': ['agent-timeline'],
  spend: ['ridges'],
  'test-runs': ['test-runs'],
  waiting: ['radar'],
  'open-waits': ['radar'],
}
const as = (view, config = {}) => ({ view, config, look: {} })
const TOKENS = {
  id: 'tokens',
  title: 'Tokens written',
  about: 'What agents and sessions wrote, in output tokens.',
  group: 'usage',
  shown: [
    as('tokens'),
    as('token-heatmap', { measure: 'tokens' }),
    as('bars', { measure: 'tokens' }),
    map('tokens'),
    as('day-clock', { measure: 'tokens' }),
    as('run-density', { measure: 'tokens' }),
    as('spread', { measure: 'tokens' }),
  ],
}
const metric = ({ id, title, about, group }) => ({
  id,
  title,
  about,
  group,
  shown: [
    as('kpis', { kpis: id }),
    as('chart', { kpi: id }),
    ...(HOURS.includes(id) ? [as('token-heatmap', { measure: id })] : []),
    ...(SPLIT[id] ? [as('bars', { measure: id }), map(SPLIT[id])] : []),
    ...(HOURS.includes(id) ? [as('day-clock', { measure: id })] : []),
    ...(id === 'agents-now' ? [as('focus', { map: 'now' })] : []),
    ...(RUNS.includes(id) ? [as('run-density', { measure: id })] : []),
    ...(RUNS.includes(id) || id === 'active-time' ? [as('spread', { measure: id })] : []),
    ...(MORE[id] ?? []).map((view) => as(view)),
  ],
})

export const METRICS = KPIS.map(metric)
METRICS.splice(METRICS.findIndex((m) => m.id === 'tool-calls') + 1, 0, TOKENS)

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
export const apart = (view) => view in APART
export const toldBy = (view) => APART[view] ?? null
for (const view of Object.keys(APART))
  eachOf(view)
    .filter((x) => x.shown.config.map !== 'now')
    .forEach(({ metric, shown }, i) => (shown.look = lookOf(view, metric.id, i)))
export const pictureOf = (view, config = {}) => {
  const of = view === 'focus' && config.map === 'now' ? 'now' : plain(APART[view], config[APART[view]] ?? '')
  return of ? `thumb-${of}` : 'thumb'
}
