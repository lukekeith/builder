// How usual a run is: where finished runs lie by how long they worked and what they came to (calls, tokens, lines…),
// and where the ones at work are among them. Both are told on a scale of powers of ten, from 0 to 1 across and up.
//
//   MEASURES           what a run can be held to, by the names of the KPIs: { range, ticks, whole, said(n), tick(n) }
//                      whole: it is counted in whole ones
//   measured(runs, m)  the runs with n another of them (m: the measure feed), and not their tool calls
//
//   runsOf(work)       the work records (data.work()) as runs: an agent or a headless run is one with its pauses, up
//                      to two hours; a session is one for each spell of work, for it is never over
//   split(runs, t, { alive, days })  → { past, live, none } at the moment t. past: those over by then, { s, n } · none:
//                      those that came to nothing, of what they are held to · live:
//                      { run, s, n, path }: how far it had got, and the way there. alive: id → since when, of those
//                      at work now (the agents feed)
//   xOf(s) · yOf(n, m) · sOf(x) · nOf(y, m)   seconds, and how much of a measure, to a place, and back
//   field(points)      how thick points { x, y } lie: { at(x, y), share(x, y), rings(q) }
//                      share: the smallest of SHARES whose line it is inside of, or null · rings(q): the lines that
//                      hold that share of them, each a list of [x, y]
//   judge(past, m)     → (kind, s, n) → { odd, usual, over } held to finished runs of its own kind; null for too few
import { workOf } from './work.js'
import { sum } from './num.js'
import { count } from './text.js'

export const SHARES = [0.2, 0.5, 0.8, 0.95]
const GAP = 600000, // as the records have it: quiet for longer than this, and what follows is another spell
  REST = 2 * 3600000, // a run quiet for longer than this was over, and what follows is another
  FEW = 40, // fewer runs of a kind than this say nothing of what is usual
  L = Math.log10,
  X = [L(6), L(3 * 3600)]
const within = (v) => Math.min(1, Math.max(0, v)),
  put = (/** @type {number[]} */ [a, b], /** @type {number} */ v) => within((L(Math.max(1e-3, v)) - a) / (b - a)),
  take = (/** @type {number[]} */ [a, b], /** @type {number} */ v) => 10 ** (a + v * (b - a))
export const xOf = (s) => put(X, s),
  sOf = (x) => take(X, x),
  yOf = (n, m = CALLS) => put(m.range, n),
  nOf = (y, m = CALLS) => take(m.range, y)
const short = (n) => (n < 1000 ? String(Math.round(n)) : `${+(n / 1000).toFixed(n < 9950 ? 1 : 0)}k`),
  dollars = (n) => (n < 0.01 ? 'under 1¢' : `$${n < 100 ? n.toFixed(2) : Math.round(n)}`),
  counted = (most, ticks, one) => ({
    range: [L(0.5), L(most)],
    ticks,
    whole: true,
    said: (n) => count(Math.round(n), one),
    tick: short,
  })
export const MEASURES = {
  'tool-calls': { ...counted(600, [1, 3, 10, 30, 100, 300], 'tool call'), range: [L(0.8), L(600)] },
  tokens: {
    range: [L(150), L(400000)],
    ticks: [300, 1000, 3000, 10000, 30000, 100000, 300000],
    whole: false,
    said: (n) => `${short(n)} tokens`,
    tick: short,
  },
  spend: {
    range: [L(0.02), L(40)],
    ticks: [0.03, 0.1, 0.3, 1, 3, 10, 30],
    whole: false,
    said: dollars,
    tick: (n) => (n < 1 ? `${Math.round(n * 100)}¢` : `$${+n.toFixed(2)}`),
  },
  'lines-added': counted(6000, [1, 3, 10, 30, 100, 300, 1000, 3000], 'line'),
  'files-changed': counted(150, [1, 3, 10, 30, 100], 'file'),
  'test-runs': counted(60, [1, 3, 10, 30], 'test run'),
  'failed-steps': counted(20, [1, 2, 5, 10], 'failed step'),
}
const CALLS = MEASURES['tool-calls']
/** the middle one, of any numbers */
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0

/** a run that belongs to a feature is the fleet's; it has no kind of its own beyond that */
const kindOf = (u) => {
  const kind = workOf({ kind: u.k, role: u.role, stage: null })
  return kind === 'headless runs' && u.feature ? 'fleet runs' : kind
}

export function runsOf(work) {
  const runs = [],
    byId = new Map()
  for (const u of work.units) {
    const session = u.k === 'session'
    let end = u.b
    // things are written to a session's record after its last tool call that are no work
    if (session) end = u.last ?? (u.bins.length ? Math.min(u.b, u.a + (u.bins.at(-2) + 1) * work.bin) : u.b)
    const spell = { a: u.a, b: Math.max(u.a, end), heard: u.b, n: u.n, bins: u.bins }
    const had = session ? null : byId.get(u.id)
    if (had && u.a - had.spells.at(-1).heard <= REST) {
      had.spells.push(spell)
      continue
    }
    const run = {
      id: u.id,
      p: u.p,
      session,
      kind: kindOf(u),
      name: u.what ?? u.title ?? u.feature ?? null,
      model: u.model,
      bin: work.bin,
      spells: [spell],
    }
    byId.set(u.id, run)
    runs.push(run)
  }
  for (const r of runs) {
    r.b = r.spells.at(-1).b
    r.s = sum(r.spells.map((x) => x.b - x.a)) / 1000
    r.n = sum(r.spells.map((x) => x.n))
  }
  const did = runs.filter((r) => r.n > 0),
    latest = new Map() // of each, the one last heard of: two stretches of a session may lie over each other
  for (const r of did) if (!(latest.get(r.id)?.spells.at(-1).heard > r.spells.at(-1).heard)) latest.set(r.id, r)
  for (const r of did) r.latest = latest.get(r.id) === r
  return did
}

/** the runs, each held to another figure than its calls. What came in ten minutes goes to the spell it was in */
export function measured(runs, m) {
  const byId = new Map(),
    out = runs.map((r) => ({ ...r, n: 0, spells: r.spells.map((x) => ({ ...x, got: [] })) }))
  for (const r of out) byId.set(r.id, [...(byId.get(r.id) ?? []), r])
  for (const [id, list] of Object.entries(m.runs))
    for (let i = 0; i < list.length; i += 2) {
      const t = list[i] * m.step,
        within = (x) => x.a < t + m.step && x.heard >= t,
        run = byId.get(id)?.findLast((r) => r.spells.some(within)),
        x = run?.spells.findLast(within)
      if (!x) continue
      x.got.push([Math.max(x.a, t), Math.max(x.a, t) + 1, list[i + 1]])
      x.got.at(-1)[1] = Math.max(x.got.at(-1)[1], Math.min(x.b, t + m.step))
      run.n += list[i + 1]
    }
  return out
}
/** a spell's work in order: [from, to, how much] */
const partsOf = (run, x) =>
  x.got ??
  Array.from({ length: x.bins.length / 2 }, (_, i) => {
    const a = x.a + x.bins[i * 2] * run.bin
    return [a, Math.max(a + 1, Math.min(x.b, a + run.bin)), x.bins[i * 2 + 1]]
  })

/** how far a run had got by t. going: it is at work, and all that is on record of it has happened */
function upTo(run, t, going) {
  const path = []
  let ms = 0,
    n = 0
  for (const x of run.spells) {
    if (t < x.a) break
    const last = going && x === run.spells.at(-1),
      end = last && t - x.heard <= GAP ? t : Math.min(t, x.b) // quiet for long, its time stands still
    for (const [a, b, v] of partsOf(run, x)) {
      if (a > end) break
      n += v * (last ? 1 : Math.min(1, (end - a) / (b - a)))
      path.push([(ms + Math.min(end, b) - x.a) / 1000, n])
    }
    ms += end - x.a
  }
  return { s: ms / 1000, n, path }
}

export function split(runs, t, { alive = new Map(), days = 30 } = {}) {
  const past = [],
    live = [],
    from = t - days * 86400000
  const none = []
  for (const run of runs) {
    const since = run.latest ? alive.get(run.id) : undefined,
      going = since != null && since <= run.spells.at(-1).heard + (run.session ? GAP : REST)
    if (run.spells[0].a > t) continue
    if (going || run.b > t) live.push({ run, ...upTo(run, t, going) })
    else if (run.b < from) continue
    else if (run.n > 0) past.push(run)
    else none.push(run)
  }
  return { past, live, none }
}

const SIDE = 100, // cells across the field, and up it
  PAD = 4,
  W = SIDE + 2 * PAD + 1,
  SPREAD = 3.2 // how far one point is felt, in cells
const KERNEL = Array.from({ length: 21 }, (_, i) => Math.exp(-0.5 * ((i - 10) / SPREAD) ** 2))
function blur(from, step) {
  const to = new Float64Array(W * W),
    all = sum(KERNEL)
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const at = step === 1 ? x : y,
        i = y * W + x
      let v = 0
      for (let k = Math.max(-10, -at); k <= Math.min(10, W - 1 - at); k++) v += from[i + k * step] * KERNEL[k + 10]
      to[i] = v / all
    }
  return to
}
// marching squares: which corners are inside → the sides a line goes in and out by (0 top, 1 right, 2 bottom, 3 left)
const TURNS = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[1, 0]],
  [
    [3, 0],
    [1, 2],
  ],
  [[2, 0]],
  [[3, 0]],
  [[0, 3]],
  [[0, 2]],
  [
    [0, 1],
    [2, 3],
  ],
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [[2, 3]],
  [],
]
const EDGES = [
  [0, 0, 1, 0],
  [1, 0, 1, 1],
  [0, 1, 1, 1],
  [0, 0, 0, 1],
]
function ringsAt(v, z) {
  const next = new Map(),
    place = new Map()
  const point = (i, j, side) => {
    const [a, b, c, d] = EDGES[side],
      p = (j + b) * W + i + a,
      q = (j + d) * W + i + c,
      f = (z - v[p]) / (v[q] - v[p]),
      key = p * 2 + (q - p === 1 ? 0 : 1)
    place.set(key, [(i + a + (c - a) * f - PAD) / SIDE, (j + b + (d - b) * f - PAD) / SIDE])
    return key
  }
  for (let j = 0; j < W - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const at = j * W + i,
        is = (k) => (v[k] >= z ? 1 : 0)
      for (const [a, b] of TURNS[is(at) * 8 + is(at + 1) * 4 + is(at + W + 1) * 2 + is(at + W)])
        next.set(point(i, j, a), point(i, j, b))
    }
  const out = []
  while (next.size) {
    const ring = []
    let at = next.keys().next().value
    while (next.has(at)) {
      ring.push(place.get(at))
      const to = next.get(at)
      next.delete(at)
      at = to
    }
    out.push(ring)
  }
  return out
}

export function field(points) {
  let v = new Float64Array(W * W)
  /** the cell a place is in, and how far into it */
  const cell = (x, y) => {
    const a = within(x) * SIDE + PAD,
      b = within(y) * SIDE + PAD,
      i = Math.floor(a),
      j = Math.floor(b)
    return [j * W + i, a - i, b - j]
  }
  for (const p of points) {
    const [i, x, y] = cell(p.x, p.y)
    v[i] += (1 - x) * (1 - y)
    v[i + 1] += x * (1 - y)
    v[i + W] += (1 - x) * y
    v[i + W + 1] += x * y
  }
  v = blur(blur(v, 1), W)
  // nothing at the rim, so every line closes
  for (let i = 0; i < W; i++) v[i] = v[(W - 1) * W + i] = v[i * W] = v[i * W + W - 1] = 0
  const sorted = Float64Array.from(v).sort().reverse(),
    all = sum([...sorted]),
    levels = []
  let held = 0
  for (const z of sorted) {
    held += z
    while (levels.length < SHARES.length && held >= SHARES[levels.length] * all) levels.push(z)
  }
  const at = (x, y) => {
    const [i, a, b] = cell(x, y)
    return (v[i] * (1 - a) + v[i + 1] * a) * (1 - b) + (v[i + W] * (1 - a) + v[i + W + 1] * a) * b
  }
  return {
    at,
    share: (x, y) => (all ? (SHARES.find((_, k) => at(x, y) >= levels[k]) ?? null) : null),
    rings: (q) => (all ? ringsAt(v, levels[SHARES.indexOf(q)]) : []),
  }
}

/** the place of a finished run. Whole numbers are each spread over the room they have, or they lie in stripes */
export const placeOf = (run, i, m = CALLS) => ({
  x: xOf(run.s),
  y: yOf(m.whole ? Math.max(0.6, run.n + ((i * 0.618034) % 1) - 0.5) : run.n, m),
})

export const usualOf = (runs) => ({ s: middle(runs.map((r) => r.s)), n: middle(runs.map((r) => r.n)) })

export function judge(past, m = CALLS) {
  const kinds = new Map()
  const kindAs = (kind) => {
    if (!kinds.has(kind)) {
      const runs = past.filter((r) => r.kind === kind)
      kinds.set(
        kind,
        runs.length < FEW ? null : { runs, usual: usualOf(runs), field: field(runs.map((r, i) => placeOf(r, i, m))) },
      )
    }
    return kinds.get(kind)
  }
  return (kind, s, n) => {
    const k = kindAs(kind)
    if (!k) return null
    return {
      usual: k.usual,
      over: k.runs.filter((r) => r.s < s).length / k.runs.length,
      // one that has only begun is out there too, and is on its way in; one with none yet has no place among them
      odd: n > 0 && (s > k.usual.s || n > k.usual.n) && k.field.share(xOf(s), yOf(n, m)) == null,
    }
  }
}
