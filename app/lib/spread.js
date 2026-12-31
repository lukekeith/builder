// How a kind of run spreads: how many of them took each time, or came to each number of tokens, calls or lines
// (views/spread). The runs are lib/density.js's.
//
//   SPREADS               what is along the bottom, by the names of the KPIs: MEASURES, and how long a run worked.
//                         value(run) is how much of it a run has · figure(n): a usual one in short, where tick won't do
//   place(m, v) · amount(m, x)   how much, to a place from 0 to 1 along the bottom, and back
//   spread(runs, { by, measure, most, size })  → { list, sum, high }, a hump for each kind, project or model
//     list: [{ key, name, n, share, usual, from, to, late, curve, over(v) }] the most runs first. Those past
//           `most`, and those with too few to have a shape, are one: REST
//       usual: the middle run · from, to: 8 in 10 are between · late: 19 in 20 are under it, null for too few to say
//       curve: how high it is at each of STEPS + 1 places, 1 the highest there is (high: of what, in runs)
//       over(v): how much of them is under v, 0 to 1
//     size: 'runs' (the area is how many there are) or 'alike' (each has the same area, to compare their shapes)
//   heightAt(hump, x)     how high a hump is at a place
import { MEASURES } from './density.js'
import { REST } from './bars.js'
import { sum } from './num.js'

export const STEPS = 180
const FEW = 12, // fewer have no shape
  JUDGED = 40, // fewer say nothing of what is slow
  L = Math.log10
const time = (s) =>
  s < 60 ? `${Math.round(s)} s` : s < 5400 ? `${+(s / 60).toFixed(s < 600 ? 1 : 0)} min` : `${(s / 3600).toFixed(1)} h`
export const SPREADS = {
  'active-time': {
    range: [L(1.5), L(6 * 3600)],
    ticks: [3, 10, 30, 60, 180, 600, 1800, 3600, 10800],
    whole: false,
    said: time,
    figure: time,
    tick: (s) => (s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`),
    value: (r) => r.s,
  },
  ...Object.fromEntries(Object.entries(MEASURES).map(([id, m]) => [id, { ...m, value: (r) => r.n }])),
}
const within = (v) => Math.min(1, Math.max(0, v))
export function place(m, v) {
  const [a, b] = m.range
  return within((L(Math.max(1e-3, v)) - a) / (b - a))
}
export function amount(m, x) {
  const [a, b] = m.range
  return 10 ** (a + x * (b - a))
}

const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
/** how thick places lie, as a curve whose area is 1. It is smoothed by how many there are and how far apart they lie */
function curveOf(places) {
  const sorted = [...places].sort((a, b) => a - b),
    n = sorted.length,
    mean = sum(sorted) / n,
    sd = Math.sqrt(sum(sorted.map((x) => (x - mean) ** 2)) / n),
    mid = (at(sorted, 0.75) - at(sorted, 0.25)) / 1.34,
    h = Math.min(0.06, Math.max(0.014, 0.9 * Math.min(sd, mid || sd) * n ** -0.2)),
    bins = new Float64Array(STEPS + 1),
    out = new Float64Array(STEPS + 1),
    far = Math.ceil(h * 4 * STEPS)
  for (const x of sorted) {
    const p = x * STEPS,
      i = Math.min(STEPS - 1, Math.floor(p))
    bins[i] += 1 - (p - i)
    bins[i + 1] += p - i
  }
  for (let i = 0; i <= STEPS; i++) {
    if (!bins[i]) continue
    for (let j = Math.max(0, i - far); j <= Math.min(STEPS, i + far); j++)
      out[j] += (bins[i] * Math.exp(-0.5 * ((i - j) / (h * STEPS)) ** 2)) / (n * h * Math.sqrt(2 * Math.PI))
  }
  return out
}

const KEY = { work: (r) => r.kind, project: (r) => r.p, model: (r) => r.model }
export function spread(runs, { by, measure, most = 6, size = 'runs' }) {
  const m = SPREADS[measure],
    groups = new Map(),
    rest = []
  for (const r of runs) {
    const key = KEY[by](r) ?? null
    if (key == null || key === 'other') rest.push(r)
    else groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length),
    shown = sorted.filter(([, of], i) => i < most && of.length >= FEW)
  for (const [key, of] of sorted) if (!shown.some(([k]) => k === key)) rest.push(...of)
  if (rest.length >= FEW) shown.push([REST, rest])
  const all = sum(shown.map(([, of]) => of.length))
  const list = shown.map(([key, of]) => {
    const values = of.map(m.value).sort((a, b) => a - b),
      // whole numbers are each spread over the room they have, or the curve is a comb
      places = of.map((r, i) => place(m, m.whole ? Math.max(0.6, m.value(r) + ((i * 0.618034) % 1) - 0.5) : m.value(r)))
    return {
      key,
      name: key === REST ? 'everything else' : key,
      n: of.length,
      share: of.length / all,
      usual: at(values, 0.5),
      from: at(values, 0.1),
      to: at(values, 0.9),
      late: of.length >= JUDGED ? at(values, 0.95) : null,
      curve: curveOf(places).map((v) => (size === 'runs' ? v * of.length : v)),
      over: (v) => values.filter((x) => x < v).length / values.length,
    }
  })
  const high = Math.max(0, ...list.map((g) => Math.max(...g.curve)))
  for (const g of list) g.curve = g.curve.map((v) => v / (high || 1))
  return { list, sum: all, high }
}
export function heightAt(hump, x) {
  const p = within(x) * STEPS,
    i = Math.min(STEPS - 1, Math.floor(p))
  return hump.curve[i] * (1 - (p - i)) + hump.curve[i + 1] * (p - i)
}
