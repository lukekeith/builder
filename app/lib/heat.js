// The heatmap of when: tokens by the day and the hour, or over the last 24 hours by the hour and ten minutes. Lines of
// slots:
// a line is a day of 24 hours, or an hour of six times ten minutes. The drawing puts a line in a column
// (views/token-heatmap/draw.js; the token monitor shades its own strip alike).
//
//   linesOf(d, days, until) { lines: [start, …], slots, len, cells: [{ line, slot, t, v, later }], byLine, bySlot, sum,
//   top, best, bestLine }
//                             d: what /api/tokens answers · days: 1, 7, 30 or 90 · later: it starts after `until`, and
//                             is in no total
//   shade(v, top) 0 for nothing, else 1 to 5: by the square root, so an ordinary hour is not
//                             lost beside the busiest
//   heldTo(L, base, target, until) what they are held to: { name, cell, line, slot } — or null. Against a target for a
//   work day
//                             of eight hours an hour is held to an eighth of it, and an hour of the day to that for
//                             every day
//                             with any; against the average, each to that of its own kind: those that are over and had
//                             any
//   heldBy(B, v, b)  how v compares with b, one of B's: '20% above target', or '' where there is nothing to say
//   busiest(xs, n)  → the n in a row with the most, round the clock: { from, sum }
export const STEPS = [0.045, 0.2, 0.38, 0.56, 0.78, 1] // how strong each shade is drawn
export const shade = (v, top) => (v > 0 && top > 0 ? Math.max(1, Math.min(5, Math.ceil(Math.sqrt(v / top) * 5))) : 0)

export function linesOf(d, days, until = d.now) {
  const short = days === 1,
    slots = short ? 6 : 24,
    len = short ? 6e5 : 36e5,
    n = short ? 24 : Math.min(days, d.hours.at.length)
  const lines = short ? Array.from({ length: n }, (_, i) => d.tens.at + i * 36e5) : d.hours.at.slice(-n),
    v = short ? null : d.hours.v.slice(-n)
  const cells = [],
    byLine = new Array(n).fill(0),
    bySlot = new Array(slots).fill(0)
  let best = null
  lines.forEach((at, line) => {
    for (let slot = 0; slot < slots; slot++) {
      // by the calendar: a day the clocks change is still a day
      const t = short ? at + slot * len : new Date(at).setHours(slot)
      if (t > d.now) break
      const c = { line, slot, t, v: (short ? d.tens.v[line * 6 + slot] : v[line][slot]) ?? 0, later: t > until }
      cells.push(c)
      if (c.later) continue
      byLine[line] += c.v
      bySlot[slot] += c.v
      if (c.v > (best?.v ?? 0)) best = c
    }
  })
  const most = Math.max(...byLine)
  return {
    lines,
    slots,
    len,
    cells,
    byLine,
    bySlot,
    sum: byLine.reduce((a, b) => a + b, 0),
    top: Math.max(0, ...cells.map((c) => c.v)),
    best,
    bestLine: most > 0 ? byLine.indexOf(most) : null,
  }
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
export function heldTo(L, base, target, until) {
  if (!L?.sum || (base !== 'average' && base !== 'target')) return null
  const short = L.slots === 6,
    any = L.byLine.filter(Boolean)
  if (base === 'target' && target) {
    const cell = target / (short ? 48 : 8)
    return { name: 'target', cell, line: target / (short ? 8 : 1), slot: cell * any.length }
  } // not set yet: the average
  const over = L.byLine.filter((v, i) => v && L.lines[i + 1] <= until)
  return {
    name: 'average',
    cell: mean(L.cells.filter((c) => c.v && !c.later && c.t + L.len <= until).map((c) => c.v)),
    line: mean(over.length ? over : any),
    slot: mean(L.bySlot.filter(Boolean)),
  }
}

export function heldBy(B, v, b) {
  if (!B || !v || !b) return ''
  const by = Math.round((v / b - 1) * 100)
  return `${by ? `${Math.abs(by)}% ${by > 0 ? 'above' : 'below'}` : 'at'} ${B.name}`
}
export function busiest(xs, n) {
  let best = { from: 0, sum: 0 }
  xs.forEach((_, from) => {
    const sum = Array.from({ length: n }, (_, k) => xs[(from + k) % xs.length]).reduce((a, b) => a + b, 0)
    if (sum > best.sum * (1 + 1e-9)) best = { from, sum }
  })
  return best
}
