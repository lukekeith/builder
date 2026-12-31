// Where each test run is on the board of the Test runs view (views/test-runs/), and how it gets from one place to the
// next. Rules only: nothing here draws, and nothing reads the time by itself.
//
// The board is columns, a step each. In a column the dots are drawn up and to the left: a new one appears at the end,
// under the others, and when one goes the rest move up into its place. A run that moves on goes straight across, never
// at a slant: it comes in on the left of the next column, level with where it was, and what stands there makes way
// (testpile.js). How a column is packed can be chosen (arrange):
//
//   grid    side by side and one on top of another, as big as they fit
//   stack   one on top of another, in as few lines as there is height for
//
//   shown(runs, { now, green, project, commits }) those to be on the board: the rule for when one that is over leaves
//   seat(board, runs, { w, h, narrow, arrange }) puts them on it → the ids whose column changed
//   placeOf(board, id)                      { row, col, slot, of }  of: how many stand side by side there
//   fit(board, { w, h, top, side, from })   how big things are, and where: { columns, cw, rh, d, gap, x(), at(place) }
//                                           side: left · center   from: top · middle · bottom
//   step(board, globs, fit, dt, still)      moves them all on: what is pulled, and what is pushed out of the way
import { HOUR, MINUTE } from '../schema/units.js'
import { across, add, again, packed, put, take } from './testpile.js'

export const STEPS = ['queued', 'preparing', 'checks', 'suites', 'judging', 'tracing', 'result']
export const NARROW = ['queued', 'testing', 'result'] // where seven columns do not fit
const STAY = 2 * HOUR, // the longest one that did not end green stays
  PAD = 12 // between a column's edge and what is in it

/** the column of a run's step. One that runs without saying its step stands where testing begins: view.js says so */
export function columnOf(step, narrow) {
  if (narrow) return step === 'queued' ? 0 : step === 'result' ? 2 : 1
  return step === null ? 1 : STEPS.indexOf(step)
}

/**
 * A green run leaves after `green` minutes. Any other stays until the next run of its branch is over, or for two hours.
 */
export function shown(runs, { now, green = 10, project = null, commits = true }) {
  const newest = new Map()
  for (const r of runs)
    if (r.result) {
      const k = `${r.projectId}/${r.feature}`
      newest.set(k, Math.max(newest.get(k) ?? 0, r.since))
    }
  return runs.filter((r) => {
    if ((project && r.projectId !== project) || (!commits && r.kind === 'commit')) return false
    if (!r.result) return true
    if (now - r.since > (r.result === 'green' ? green * MINUTE : STAY)) return false
    return r.result === 'green' || newest.get(`${r.projectId}/${r.feature}`) === r.since
  })
}

/** an empty board */
export const board = () => ({
  arrange: 'grid',
  narrow: false,
  piles: /** @type {string[][][]} */ ([]), // each column's: rows of ids
  room: 0, // how many a column has room made for
  across: 1, // and how many of them side by side
  // the same, to be found by: a run's row and column, and what stands in each row of a column ('row:col')
  row: new Map(),
  col: new Map(),
  cells: new Map(),
  /** @type {any} */
  fit: null, // how it was last drawn
})
const wide = (w, narrow) => w / (narrow ? NARROW : STEPS).length - 2 * PAD
export function seat(b, runs, { w = 1120, h = 480, narrow = false, arrange = 'grid' } = {}) {
  // another board: everything finds its place anew
  if (arrange !== b.arrange || narrow !== b.narrow) Object.assign(b, board(), { arrange, narrow })
  const moved = [],
    here = new Set(runs.map((r) => r.id)),
    pile = (col) => (b.piles[col] ??= []),
    inEach = [0, 0, 0, 0, 0, 0, 0]
  // how high each stands, before anything moves
  const high = new Map(b.fit ? [...b.row.keys()].map((id) => [id, b.fit.at(placeOf(b, id)).y]) : [])
  for (const [id, col] of [...b.col])
    if (!here.has(id)) {
      take(pile(col), id)
      b.col.delete(id)
    }
  for (const r of runs) inEach[columnOf(r.step, narrow)]++
  // room is made at once, with some to spare, and taken back only when half would do, so that sizes do not flicker
  const want = Math.max(4, ...inEach)
  if (want > b.room || want <= b.room / 2) b.room = want > 4 ? Math.ceil(want * 1.2) : 4
  const c = across(arrange, b.room, { w: wide(w, narrow), h })
  if (c !== b.across) {
    b.across = c
    b.piles = Array.from(b.piles, (p) => again(p ?? [], c))
  }
  for (const r of runs) {
    const col = columnOf(r.step, narrow),
      was = b.col.get(r.id)
    if (was === col) continue
    const to = pile(col)
    if (was === undefined) add(to, r.id, c)
    else {
      take(pile(was), r.id)
      const rows = Math.ceil((to.flat().length + 1) / c)
      put(to, r.id, high.has(r.id) ? Math.max(0, Math.min(rows - 1, b.fit.rowAt(rows, high.get(r.id)))) : rows, c)
    }
    b.col.set(r.id, col)
    moved.push(r.id)
  }
  b.cells.clear()
  b.row.clear()
  for (const [col, p] of b.piles.entries())
    for (const [row, ids] of (p ?? []).entries()) {
      b.cells.set(`${row}:${col}`, ids)
      for (const id of ids) b.row.set(id, row)
    }
  return moved
}
export function placeOf(b, id) {
  const row = b.row.get(id)
  if (row === undefined) return null
  const col = b.col.get(id),
    all = b.cells.get(`${row}:${col}`)
  return { row, col, slot: all.indexOf(id), of: all.length }
}

/** every glob is one size: what there is room for in the fullest place */
export function fit(b, { w, h, top = 0, side = 'left', from = 'top' }) {
  const columns = b.narrow ? NARROW : STEPS,
    cw = w / columns.length,
    { d, gap, first } = packed(b.room, b.across, { w: cw - 2 * PAD, h, from }),
    x = (col, slot = 0, of = 1) => col * cw + slot * gap + (side === 'center' ? (cw - (of - 1) * gap) / 2 : PAD + d / 2)
  b.fit = {
    columns,
    cw,
    d,
    gap,
    x,
    // a last row that is not full begins where the others do
    at: ({ row, col, slot }) => ({
      x: x(col, slot, b.piles[col][0].length),
      y: top + first(b.piles[col].length) + row * gap,
      d,
    }),
    /** the row of a pile of so many rows that is level with y */
    rowAt: (rows, y) => Math.round((y - top - first(rows)) / gap),
  }
  return b.fit
}

// Sideways, the globs are things that push each other. Each is drawn to the left wall of its column, and none can be
// where another is: one that comes in from the left shoves along whatever it meets, and when one goes, those on its
// right close up. So a glob can come in at any moment, whatever the rest are doing. Up and down nothing pushes: a glob
// goes to its place there, but never while it is still going across, so that nothing ever moves at a slant.
//
// at: where one is, { x, y, d } and how fast each of them changes (start() makes one)
const ACROSS = /** @type {const} */ ([190, 24]), // how hard it is pulled sideways, and how much that is held back
  SETTLE = /** @type {const} */ ([240, 27]), // the same up and down, and for its size
  SLOW = 120, // pixels a second: slower than this sideways, it can begin to go up or down
  TICK = 1 / 240

/**
 * where it is a moment later, and how fast
 * @returns {[number, number]}
 */
const pull = (p, v, to, k, c, dt) => {
  const n = v + (k * (to - p) - c * v) * dt
  return [p + n * dt, n]
}
/** a glob at rest at a place: { x, y, d } */
export const start = ({ x, y, d }) => ({ x, y, d, vx: 0, vy: 0, vd: 0 })
/** left: the one on its left in the same row, already moved, or null */
function tick(at, to, wall, gap, left, s) {
  // one that comes from the right has yet to pass: way is made for it, as nothing it does could push that way
  const met = left && left.x <= at.x,
    aim = met ? Math.max(wall, left.x + gap) : to.x
  const was = at.x
  ;[at.x, at.vx] = pull(at.x, at.vx, aim, ...ACROSS, s)
  if (met && at.x < left.x + gap) {
    // solid, once it is reached: from then on it is as fast as what pushes it. One it has run into it leaves at a
    // speed of its own
    at.x += Math.min(left.x + gap - at.x, Math.max(left.vx * s, 0) + gap * 12 * s)
    at.vx = Math.max(at.vx, left.vx)
  }
  if (Math.abs(at.x - aim) > Math.max(3, at.d * 0.12) || Math.abs(at.x - was) > SLOW * s) at.vy = 0
  else [at.y, at.vy] = pull(at.y, at.vy, to.y, ...SETTLE, s)
  ;[at.d, at.vd] = pull(at.d, at.vd, to.d, ...SETTLE, s)
}
const rests = (at, to) =>
  Math.abs(at.x - to.x) + Math.abs(at.y - to.y) + Math.abs(at.d - to.d) < 0.2 &&
  Math.abs(at.vx) + Math.abs(at.vy) + Math.abs(at.vd) < 2

/** where a run comes to rest: { x, y, d } */
export function restOf(b, id, f) {
  return f.at(placeOf(b, id))
}
/**
 * Move every glob on by dt seconds. globs: Map(id → at) · f: fit() · still: no motion, everything is in its place.
 * → is anything still moving?
 */
export function step(b, globs, f, dt, still = false) {
  const lines = [...b.cells.values()].map((ids) => {
    const here = ids.filter((id) => globs.has(id))
    return here.map((id) => ({ at: globs.get(id), to: restOf(b, id, f) }))
  })
  const settle = (always) => {
    let going = false
    for (const line of lines)
      if (always || line.every(({ at, to }) => rests(at, to)))
        for (const { at, to } of line) Object.assign(at, start(to))
      else going = true
    return going
  }
  if (still || !(dt < 1)) return settle(true)
  for (let left = Math.min(dt, 0.1); left > 1e-9; left -= TICK) {
    const s = Math.min(left, TICK)
    for (const line of lines)
      line.forEach(({ at, to }, i) => tick(at, to, line[0].to.x, f.gap, i ? line[i - 1].at : null, s))
  }
  return settle(false)
}

/** how long it was at each step it has left: [{ step, ms, times }], in the order it first came to them */
export function spent(path) {
  const by = new Map()
  for (let i = 0; i < path.length - 1; i++) {
    const { step, at } = path[i],
      s = by.get(step) ?? by.set(step, { step, ms: 0, times: 0 }).get(step)
    s.ms += path[i + 1].at - at
    s.times++
  }
  return [...by.values()]
}
/** is the command running now two thirds of the way to its time limit? */
export const late = (run, now) => !!run.command?.limit && now - run.command.at > (run.command.limit * 2) / 3
/** 4:07, or 1:04:07 */
export function ticking(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)),
    two = (n) => String(n).padStart(2, '0'),
    h = Math.floor(s / 3600)
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}
