// A panel's KPI tiles as one line of text, so they travel like any other setting:
// 'lasting-code:hero,spend:hero:ns,commits' —
// an id, then optionally its importance (hero · compact; standard is not written) and how it is drawn:
//   ns no line of days; or c-line · c-dots · c-bars: how that chart is drawn (a solid wash is not written)
//   nc · nb                           no change · nothing under the label
//   det                               its details written in the tile, not in a tooltip
//   b-avg · b-prev · b-t<number> a dotted line across the chart: the period's average, the period before's, or a target
//   x-time · x-both                   marks of time under the chart, and its highest and lowest values beside it
//   t-split · t-neutral · t-<color> its chart colored by the side of its line it is on, grey, or in that color, not by
//   its change
//   a-<color>                         an accent
//   g-up · g-down · g-none            a polarity other than the KPI's own
// A color's name is the palette's (blue-500) or the theme's (green): lib/palette.js.
import { byId, SETS } from './kpi.js'
import { colorOf } from '../lib/palette.js'

const AS = ['hero', 'compact', 'standard', 'full']
/** the polarity of a tile: its own, or its KPI's */
export const goodOf = (k) => k.good ?? byId[k.id].good
/** a tile as it is until something about it is chosen */
export const blank = (id, as = 'standard') => ({
  id,
  as,
  spark: true,
  chart: 'area',
  change: true,
  sub: true,
  accent: null,
  tint: null,
  good: null,
  details: false,
  base: 'none',
  axis: 'none',
})

/** the text → its tiles; a KPI there is none of, or a mark it does not know, is passed over */
export function read(text) {
  return String(text ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [id, ...rest] = s.split(':'),
        k = blank(id)
      for (const r of rest) {
        const after = r.slice(2)
        if (AS.includes(r)) k.as = r
        else if (r === 'ns') k.spark = false
        else if (['c-line', 'c-dots', 'c-bars'].includes(r)) k.chart = after
        else if (r === 'nc') k.change = false
        else if (r === 'det') k.details = true
        else if (r === 'b-avg' || r === 'b-prev') k.base = after
        else if (/^b-t\d*\.?\d+$/.test(r)) {
          k.base = 'target'
          k.target = +r.slice(3)
        } else if (r === 'x-time' || r === 'x-both') k.axis = after
        else if (r === 'nb') k.sub = false
        else if (r === 't-split') k.split = true
        else if (r === 't-neutral' || (r.startsWith('t-') && colorOf(after))) k.tint = after
        else if (['g-up', 'g-down', 'g-none'].includes(r)) k.good = after
        else if (r.startsWith('a-') && colorOf(after)) k.accent = after
      }
      if (k.good === byId[k.id]?.good) k.good = null
      // no line to be either side of, or no good side
      if (k.base === 'none' || (byId[k.id] && goodOf(k) === 'none')) k.split = false
      if (k.details && k.as === 'compact') k.as = 'standard' // details in the tile need a tile with room for them
      return k
    })
    .filter((k) => byId[k.id])
}
/** the tiles → their text: only what is not the usual */
export const write = (list) =>
  list
    .map((k) =>
      [
        k.id,
        k.as !== 'standard' ? k.as : '',
        k.spark === false ? 'ns' : k.chart && k.chart !== 'area' ? `c-${k.chart}` : '',
        k.change === false ? 'nc' : '',
        k.details ? 'det' : '',
        k.base === 'target'
          ? k.target != null
            ? `b-t${k.target}`
            : ''
          : k.base && k.base !== 'none'
            ? `b-${k.base}`
            : '',
        k.axis && k.axis !== 'none' ? `x-${k.axis}` : '',
        k.sub === false ? 'nb' : '',
        k.split ? 't-split' : k.tint ? `t-${k.tint}` : '',
        k.accent ? `a-${k.accent}` : '',
        k.good ? `g-${k.good}` : '',
      ]
        .filter(Boolean)
        .join(':'),
    )
    .join(',')
/** a ready-made list, by name */
export const fromSet = (name) => (SETS[name] ?? SETS.overview).map((x) => blank(x.id ?? x, x.as))
/** the text of the tiles a panel shows: its own list, as its edit mode keeps it, else what it is set to */
export const tilesOf = (config, memory) => memory?.kpis ?? (config?.kpis || write(fromSet(config?.set)))
/** the text with a KPI taken off, or put last: as `was` has it, or as any new one is */
export function toggled(text, id, was = blank(id)) {
  const list = read(text),
    rest = list.filter((t) => t.id !== id)
  return write(rest.length < list.length ? rest : [...list, was])
}
