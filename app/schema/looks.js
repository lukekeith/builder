// How each card of a view looks, where a view has a card for each metric (metrics.js): many of one chart side by side
// are mixed, so that what the view can do is seen. The card's picture is of that look, and picking it sets the view up
// so (pages/dashboard/settings.js).
//
//   lookOf(view, metric, n)  → the options of the n-th card of a view, or {}: all the options any of its looks sets,
//                              so that one look takes the place of another
import { KNOWN } from '../lib/treemap.js'
import { byId } from './kpi.js'

/** looks in the order the cards have them, over and over: what one leaves out is as `usual` has it */
const mixed = (usual, ...looks) => looks.map((l) => ({ ...usual, ...l }))
const CLOCK = { drawn: 'clock' },
  RINGS = { drawn: 'rings' },
  HEXAGONS = { drawn: 'hexagons' },
  CONTOURS = { drawn: 'contours' },
  AVERAGE = { base: 'average' }
const LINE = { sections: 'none', trends: 'none', as: 'level', axes: 'simple' },
  BAR = { drawn: 'ranked', by: 'project' },
  MAP = { group: '', within: '', labels: 'center' }
const over =
    (period) =>
    (drawn, ...of) =>
      Object.fromEntries(of.map((metric) => [metric, { drawn, period }])),
  week = over('7'),
  quarter = over('90')
/** of a view: its looks in turn, or the one each metric has */
const LOOKS = {
  // two looks do not simply take turns, or each would have a column of its own
  'day-clock': [CLOCK, RINGS, RINGS, CLOCK, RINGS, CLOCK, CLOCK],
  'run-density': [HEXAGONS, CONTOURS, CONTOURS, HEXAGONS, CONTOURS],
  'token-heatmap': mixed({ base: 'none' }, {}, AVERAGE, {}, {}, AVERAGE),
  chart: mixed(
    LINE,
    {},
    { sections: 'spans' },
    { trends: 'average', axes: 'full' },
    { as: 'total' },
    { trends: 'fit' },
  ),
  spread: mixed(
    { by: 'work', colors: 'own', size: 'runs', drawn: 'particles', legend: 'kpis' },
    {},
    { drawn: 'surface', legend: 'peaks' },
    { by: 'model', legend: 'peaks' },
    { drawn: 'flow' },
    { drawn: 'surface', colors: 'blend' },
    { by: 'project' },
  ),
  'agent-constellation': mixed({ layout: 'closing' }, { layout: 'bloom' }, {}, { layout: 'bloom' }, { layout: 'hive' }),
  // by what it ranks: there is some of these most days, and of the rest in most weeks
  'rank-flow': {
    ...week('ribbons', 'spend', 'tokens', 'tool-calls', 'files-changed'),
    ...week('shares', 'active-time', 'lines-added'),
    ...week('lines', 'test-runs', 'failed-steps'),
    ...quarter('ribbons', 'commits', 'tasks-done', 'agent-runs'),
    ...quarter('shares', 'features-landed', 'sessions'),
    ...quarter('lines', 'fleet-runs'),
  },
  bars: mixed(
    BAR,
    {},
    { drawn: 'days' },
    { by: 'feature' },
    { drawn: 'days', by: 'work' },
    { by: 'model' },
    { drawn: 'days', by: 'model' },
  ),
  focus: mixed(MAP, {}, { within: 'work' }, { labels: 'corner' }, { group: 'work', within: 'project' }),
}
/** what is known by its project alone has fewer */
const FEWER = { bars: mixed(BAR, {}, { drawn: 'days' }), focus: mixed(MAP, {}) }
/** a tile's (tiles.js): for a figure with a good side, some are colored by it */
const TILE = ['', ':hero:c-bars:x-time', ':hero:c-dots:b-avg:x-time', ':hero:x-both', ':hero:c-line:b-prev:x-both'],
  SIDED = ['', ':hero:c-bars:b-avg:x-time:t-split', ':hero:c-dots:b-avg:x-time:t-split', ':hero:c-line:b-prev:x-both']

export function lookOf(view, metric, n) {
  const kpi = byId[metric],
    live = kpi?.source === 'now' // its chart moves: it is left plain
  if (view === 'kpis') {
    const looks = kpi.good === 'none' ? TILE : SIDED
    return { kpis: metric + (live ? '' : looks[n % looks.length]) }
  }
  const looks = (KNOWN[metric] && FEWER[view]) || LOOKS[view]
  if (!looks) return {}
  if (view === 'chart' && live) return looks[0]
  const look = Array.isArray(looks) ? looks[n % looks.length] : looks[metric]
  // only what is added up has a running total
  return look.as === 'total' && kpi?.how !== 'sum' ? { ...LINE, trends: 'all' } : look
}
