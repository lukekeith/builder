// Who came first in each hour, day or week, and how places were traded (views/rank-flow/draw.js).
//
//   rankFlow(rows, most)  the rows of a feed of days ({ name, v: [per bar] }) →
//     { list, count, rest, sums, leader, changes, mover, climb }
//       list     the `most` with the largest totals, the largest first: { name, v, total, ranks, slots }
//                ranks: its place, 1 the first, null where it had none: equal amounts share one · slots: where it is
//                drawn, one each. Those with nothing come last, in the order they had
//       rest     what all others came to, per bar, or null where there are none · count: how many there are in all
//       leader   who leads in the last bar, alone · changes: how often the lead went to another. A bar that nobody
//                leads alone is passed over
//       mover    who climbed the most places from its first bar with any to its last, and how many: climb
//   bandsOf(flow, full)   → for each of the list, and then the rest: [[from, to] per bar], from 0 (the top) to 1. They
//                         are stacked up from the bottom, the first on top and the rest lowest. full: a bar is as high
//                         as there is room, whatever it comes to
//   spaced(at, gap, from, to)  places in order, moved as little as it takes to be `gap` apart, between from and to
import { sum } from './num.js'

export function rankFlow(rows, most = 6) {
  const all = rows
      .map(({ name, v }) => ({ name, v, total: sum(v), slots: [], ranks: [] }))
      .filter((p) => p.total > 0)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    list = all.slice(0, most),
    others = all.slice(most),
    order = [...list],
    bars = list[0]?.v.length ?? 0
  let leader = null,
    led = null,
    changes = 0
  for (let d = 0; d < bars; d++) {
    order.sort((a, b) => b.v[d] - a.v[d])
    let rank = 0
    order.forEach((p, i) => {
      if (!i || p.v[d] !== order[i - 1].v[d]) rank = i + 1
      p.slots.push(i)
      p.ranks.push(p.v[d] ? rank : null)
    })
    leader = order[0].ranks[d] && order[1]?.ranks[d] !== 1 ? order[0] : null
    if (leader && led && leader !== led) changes++
    led = leader ?? led
  }
  let climb = 0,
    mover = null
  for (const p of list) {
    const had = p.ranks.filter(Boolean),
      up = had[0] - had.at(-1)
    if (up > climb) {
      climb = up
      mover = p
    }
  }
  const rest = others.length ? list[0].v.map((_, d) => sum(others.map((p) => p.v[d]))) : null,
    sums = Array.from({ length: bars }, (_, d) => sum(list.map((p) => p.v[d])) + (rest?.[d] ?? 0))
  return { list, count: all.length, rest, sums, leader, changes, climb, mover }
}

export function bandsOf({ list, rest, sums }, full = false) {
  const high = Math.max(...sums, 0),
    bands = [...list, ...(rest ? [null] : [])].map(() => [])
  sums.forEach((all, d) => {
    const most = (full ? all : high) || 1
    let y = 1 - all / most
    for (const p of [...list].sort((a, b) => a.slots[d] - b.slots[d])) {
      const to = y + p.v[d] / most
      bands[list.indexOf(p)].push([y, to])
      y = to
    }
    if (rest) bands[list.length].push([y, 1])
  })
  return bands
}

export function spaced(at, gap, from, to) {
  const out = []
  for (const y of at) out.push(Math.max(y, out.length ? out.at(-1) + gap : from))
  for (let i = out.length - 1, most = to; i >= 0; i--, most -= gap) out[i] = Math.min(out[i], most)
  return out
}
