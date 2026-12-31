// How a kind of run spreads: how long most of them took, or how many tokens, calls or lines they came to, and how much
// that varies (views/spread). The runs are lib/density.js's.
//
//   SPREADS               what they are laid out along, by the names of the KPIs: MEASURES, and how long a run worked.
//                         value(run) is how much of it a run has · figure(n): a usual one in short, where tick won't do
//   place(m, v) · amount(m, x)   how much, to a place from 0 to 1 along the scale, and back
//   keyOf(run, by)        what a run is counted under
//   spread(runs, { by, measure, most, first })  → { list, sum, others }   by: work, project or model
//     list: [{ key, name, n, share, usual, from, to, late, over(v) }] the most runs first, `most` of them at the most.
//       first: a Set of keys that are among them before any other, for as many as there is room for,
//       however few runs they have
//       One with too few runs to say what is usual is left out, and so are runs of no kind (others: how many)
//       usual: the middle run · from, to: 8 in 10 are between · late: 19 in 20 are under it, null for too few to say
//       over(v): how much of them is under v, 0 to 1
import { MEASURES } from './density.js'
import { sum } from './num.js'

const FEW = 12, // fewer say nothing of what is usual
  JUDGED = 40, // nor, of what is slow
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
const KEY = { work: (r) => r.kind, project: (r) => r.p, model: (r) => r.model }
export const keyOf = (run, by) => KEY[by](run) ?? null
export function spread(runs, { by, measure, most = 6, first = new Set() }) {
  const { value } = SPREADS[measure],
    groups = new Map()
  for (const r of runs) {
    const key = keyOf(r, by)
    if (key != null && key !== 'other') groups.set(key, [...(groups.get(key) ?? []), value(r)])
  }
  const shown = [...groups]
      .filter(([key, of]) => of.length >= FEW || first.has(key))
      .sort((a, b) => Number(first.has(b[0])) - Number(first.has(a[0])) || b[1].length - a[1].length)
      .slice(0, most)
      .sort((a, b) => b[1].length - a[1].length),
    all = sum(shown.map(([, of]) => of.length))
  const list = shown.map(([key, of]) => {
    const values = of.sort((a, b) => a - b)
    return {
      key,
      name: String(key),
      n: of.length,
      share: of.length / runs.length,
      usual: at(values, 0.5),
      from: at(values, 0.1),
      to: at(values, 0.9),
      late: of.length >= JUDGED ? at(values, 0.95) : null,
      over: (v) => values.filter((x) => x < v).length / values.length,
    }
  })
  return { list, sum: all, others: runs.length - all }
}
