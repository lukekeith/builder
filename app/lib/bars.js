// The Bar view's sums (views/bars/draw.js): what is ranked, what each day's bar is made of, and whose colour is which.
//
//   groupsOf(measure, days)  what it can be grouped by: not all is known of every figure, and a day is not cut into
//                            features
//   ranked(rows, { by, measure, had })  the rows of a period (the focus feed) → { list: [{ key, name, project, value,
//                            prev }], sum, was }, the largest first · prev, was: the period before; null: not on record
//   folded(list, room)       as many as there is room for, the rest as one: { key: REST, name: '3 more', … }
//   stacked(rows, most)      the rows of a feed of days → [{ key, name, v: [per bar], sum }]: the largest, the rest as
//                            one
//   huesOf(by, all, shown)   → key → its colour. A thing keeps the one it has over the 90 days (all: names, the largest
//                            first), whatever the period; the largest now (shown) that are not among those have what is
//                            left. The rest are grey. A kind of work has its own (lib/work.js)
import { INK } from './palette.js'
import { KNOWN } from './treemap.js'
import { HUES, WORK } from './work.js'

export const REST = '+'
const GROUPS = ['project', 'feature', 'work', 'model'],
  BRIGHT = HUES.slice(0, 6)
const NONE = 'not recorded'

export const groupsOf = (measure, days = false) =>
  GROUPS.filter((g) => (KNOWN[measure] ?? GROUPS).includes(g) && !(days && g === 'feature'))
/** a figure by the name the focus feed has for it */
const rowKey = (measure) => (measure === 'active-time' ? 'time' : measure)

export function ranked(rows, { by, measure, had = null }) {
  const k = rowKey(measure),
    before = !!had?.[k],
    all = new Map()
  for (const r of rows) {
    if (by === 'feature' && !r.feature) continue // work that was for none
    const name = r[by] ?? NONE,
      key = by === 'feature' ? `${r.project}|${name}` : name,
      g = all.get(key) ?? all.set(key, { key, name, project: r.project, value: 0, prev: before ? 0 : null }).get(key)
    g.value += r[k] ?? 0
    if (before) g.prev += r.was[k] ?? 0
  }
  const every = [...all.values()]
  return {
    list: every.filter((g) => g.value > 0).sort((a, b) => b.value - a.value),
    sum: every.reduce((n, g) => n + g.value, 0),
    was: before ? every.reduce((n, g) => n + g.prev, 0) : null,
  }
}

export function folded(list, room) {
  if (list.length <= room) return list
  const tail = list.slice(room - 1),
    sum = (key) => tail.reduce((n, g) => n + g[key], 0)
  return [
    ...list.slice(0, room - 1),
    {
      key: REST,
      name: `${tail.length} more`,
      project: null,
      value: sum('value'),
      prev: tail[0].prev == null ? null : sum('prev'),
    },
  ]
}

export function stacked(rows, most = 6) {
  const all = rows
    .map(({ name, v }) => ({ key: name, name, v, sum: v.reduce((a, b) => a + b, 0) }))
    .filter((r) => r.sum > 0)
  if (all.length <= most + 1) return all
  const tail = all.slice(most),
    v = tail[0].v.map((_, i) => tail.reduce((n, r) => n + r.v[i], 0))
  return [...all.slice(0, most), { key: REST, name: 'the rest', v, sum: v.reduce((a, b) => a + b, 0) }]
}

export function huesOf(by, all, shown) {
  if (by === 'work') return (key) => WORK[key] ?? INK.queued
  const now = shown.slice(0, BRIGHT.length),
    has = new Map(
      all
        .slice(0, BRIGHT.length)
        .map((key, i) => /** @type {[string, string]} */ ([key, BRIGHT[i]]))
        .filter(([key]) => now.includes(key)),
    ),
    left = BRIGHT.filter((c) => ![...has.values()].includes(c))
  for (const key of now) if (!has.has(key)) has.set(key, left.shift())
  return (key) => has.get(key) ?? INK.queued
}
