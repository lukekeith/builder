// The sizes a KPI's tile comes in, and the layouts each of them offers.
import { INK } from '../../lib/palette.js'
import { goodOf } from '../../schema/tiles.js'

// The layouts a tile can be given: each is a whole way of drawing it — whether it has a chart and which kind, the
// line across it, its axis labels, its details — picked by its picture, with nothing more to set afterwards.
const L = (id, name, says, set) => ({
  id,
  name,
  says,
  set: { spark: true, chart: 'area', base: 'none', axis: 'none', details: false, change: true, split: false, ...set },
})
export const LAYOUTS = [
  L('figure', 'Figure', 'the figure and its change, no chart', { spark: false }),
  L('area', 'Area chart', 'the figure with a filled chart of the period'),
  L('line', 'Line chart', 'the figure with a line alone'),
  L(
    'dots-avg',
    'Dotted, with average and dates',
    'a dotted fill, a dotted line at the average, and when the chart starts and ends',
    { chart: 'dots', base: 'avg', axis: 'time' },
  ),
  L(
    'line-prev',
    'Line against the period before',
    'a line, a dotted line at the average of the period before, dates and values',
    { chart: 'line', base: 'prev', axis: 'both' },
  ),
  L(
    'area-axes',
    'Area chart with dates and values',
    'a filled chart with when it starts and ends and its highest and lowest values',
    { axis: 'both' },
  ),
  // split: the chart is two colours about its average — the good side of it green, the other amber or red — whichever
  // way is good for the KPI
  L(
    'dots-split',
    'Dotted, good and bad of its average',
    'a dotted fill coloured by which side of the average it is on: green on the good side, amber or red on the other',
    { chart: 'dots', base: 'avg', axis: 'time', split: true },
  ),
  L('line-split', 'Line, good and bad of its average', 'a line coloured by which side of the average it is on', {
    chart: 'line',
    base: 'avg',
    axis: 'time',
    split: true,
  }),
  L(
    'area-split',
    'Area, good and bad of its average',
    'a filled chart coloured by which side of the average it is on',
    { base: 'avg', split: true },
  ),
  L('bars-split', 'Bars, good and bad of the average', 'bars coloured above and below the average', {
    chart: 'bars',
    base: 'avg',
    axis: 'time',
    split: true,
  }),
  L(
    'details-split',
    'Details, good and bad of its average',
    'its details written in the tile, over a dotted chart coloured about its average',
    { details: true, chart: 'dots', base: 'avg', axis: 'time', split: true },
  ),
  L('bars', 'Bars with dates', 'a bar for each step of the period, and when it starts and ends', {
    chart: 'bars',
    axis: 'time',
  }),
  L('details', 'Details and chart', 'what it measures and what it was before, written in the tile, with its chart', {
    details: true,
  }),
  L(
    'details-avg',
    'Details, dotted with average',
    'its details written in the tile, over a dotted chart with its average and dates',
    { details: true, chart: 'dots', base: 'avg', axis: 'time' },
  ),
  L('details-only', 'Details, no chart', 'the figure with its details under it', { details: true, spark: false }),
  // the one-line size has its own: there is a line of room, so a chart is a small one at its end
  L('sm', 'Figure and change', 'label, figure and change on one line', { spark: false }),
  L('sm-plain', 'Figure only', 'label and figure, nothing else', { spark: false, change: false }),
  L('sm-line', 'With a small line', 'label, figure and change, and a small line of the period at the end', {
    chart: 'line',
  }),
  L('sm-bars', 'With small bars', 'label, figure and change, and small bars of the period at the end', {
    chart: 'bars',
  }),
]
// Which layouts each size offers — only what reads at that size — and how its pictures are drawn: the tile's own
// shape at that size (w × h, shown smaller) and how many across. The first is what a tile is given on coming to the
// size.
export const FOR = {
  compact: { ids: ['sm', 'sm-plain', 'sm-line', 'sm-bars'], w: 420, h: 46, cols: 2 },
  standard: {
    ids: ['area', 'figure', 'line', 'bars', 'dots-avg', 'dots-split', 'area-split', 'details-only'],
    w: 270,
    h: 170,
    cols: 3,
  },
  hero: {
    ids: [
      'area',
      'figure',
      'line',
      'dots-avg',
      'dots-split',
      'line-split',
      'area-split',
      'bars-split',
      'line-prev',
      'area-axes',
      'bars',
      'details',
      'details-avg',
      'details-split',
      'details-only',
    ],
    w: 540,
    h: 180,
    cols: 2,
  },
  full: {
    ids: [
      'area-axes',
      'dots-avg',
      'dots-split',
      'line-split',
      'bars-split',
      'line-prev',
      'bars',
      'area',
      'details',
      'details-avg',
      'details-split',
    ],
    w: 980,
    h: 190,
    cols: 1,
  },
}
export const offered = (k) =>
  // no good side: none in two colours
  FOR[k.as].ids.map((id) => LAYOUTS.find((l) => l.id === id)).filter((l) => !l.set.split || goodOf(k) !== 'none')
const same = (k, set) =>
  (k.spark !== false) === set.spark &&
  !!k.details === set.details &&
  (k.change !== false) === set.change &&
  (!set.spark ||
    ((k.chart ?? 'area') === set.chart &&
      (k.base ?? 'none') === set.base &&
      (k.axis ?? 'none') === set.axis &&
      !!k.split === set.split))
// null: drawn some way no layout is (an older setting)
export const layoutOf = (k) => offered(k).find((l) => same(k, l.set))?.id ?? null
// The sizes a tile comes in, drawn side by side to scale with each other: [importance, name, what it is, its share of
// the row]
const ROW = '<rect x="8.5" y="14.5" width="47" height="19" fill="none" stroke="currentColor" opacity=".35"/>',
  MINE = (x, y, w, h) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${INK.bright}" stroke-width="1.6"/>`,
  CUT = (x) => `<path d="M${x} 14.5v19" stroke="currentColor" opacity=".35"/>`
export const SIZES = [
  ['compact', 'sm', 'minor: label, figure and change on one line — no chart, no details', ROW + MINE(8.5, 21, 23, 5)],
  [
    'standard',
    'md',
    'one cell of the grid: the figure, its change and what its layout adds',
    ROW + CUT(26.5) + CUT(41.5) + MINE(8.5, 14.5, 18, 19),
  ],
  ['hero', 'lg', 'emphasized: a larger figure, and twice as wide in a grid', ROW + CUT(41.5) + MINE(8.5, 14.5, 33, 19)],
  ['full', 'full', 'emphasized, and a whole row of the grid to itself', MINE(8.5, 14.5, 47, 19)],
]
