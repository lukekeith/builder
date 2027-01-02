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
