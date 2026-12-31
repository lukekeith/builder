// Where each test run is on the board of the Test runs view (views/test-runs/), and how it gets from one place to the
// next. Rules only: nothing here draws, and nothing reads the time by itself.
//
// The board is columns, a step each, crossed by rows. A run is given a row when it appears and keeps it until it goes,
// so all it ever does is go across. In a column, the runs of one row stand side by side: the one that has just come
// takes the first place on the left, and those there move one to the right.
//
//   shown(runs, { now, green, project, commits }) those to be on the board: the rule for when one that is over leaves
//   seat(board, runs, { most, fewest, narrow })  puts them on it → the ids whose column changed
//   placeOf(board, id)                      { row, col, slot, of }  of: how many stand side by side there
//   fit(board, { w, h })                    how big things are: { columns, cw, rh, d, gap, y(row), x(col, slot) }
//   step(board, globs, fit, dt, still)      moves them all on: what is pulled, and what is pushed out of the way
import { HOUR, MINUTE } from '../schema/units.js'

export const STEPS = ['queued', 'preparing', 'checks', 'suites', 'judging', 'tracing', 'result']
export const NARROW = ['queued', 'testing', 'result'] // where seven columns do not fit
const STAY = 2 * HOUR, // the longest one that did not end green stays
  LEAST = 18, // the least a row can be, in pixels
  EASY = 58 // and as much as one needs for a glob of full size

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

/** an empty board: its rows, and in each cell ('row:col') the ids that stand there, left to right */
export const board = () => ({ rows: 0, narrow: false, row: new Map(), col: new Map(), cells: new Map() })
const cell = (b, row, col) => {
  const k = `${row}:${col}`
  return b.cells.get(k) ?? b.cells.set(k, []).get(k)
}
const leave = (b, id) => {
  const from = cell(b, b.row.get(id), b.col.get(id)),
    i = from.indexOf(id)
  if (i >= 0) from.splice(i, 1)
}

/** most: the most rows the panel has room for · fewest: as many as there always are */
export function seat(b, runs, { most = 8, fewest = Math.min(8, most), narrow = false } = {}) {
  const moved = [],
    here = new Set(runs.map((r) => r.id))
  for (const id of [...b.row.keys()])
    if (!here.has(id)) {
      leave(b, id)
      b.row.delete(id)
      b.col.delete(id)
    }
  // more rows as soon as they are wanted; fewer only when half would do, so that sizes do not flicker
  const inEach = [0, 0, 0, 0, 0, 0, 0]
  for (const r of runs) inEach[columnOf(r.step, narrow)]++
  // as many as the fullest column has: it is by that, and not by how many there are in all, that they get smaller
  const want = Math.max(1, Math.min(most, Math.max(fewest, ...inEach))),
    used = Math.max(0, ...b.row.values()) + 1
  if (want > b.rows || b.rows > most || (want <= b.rows / 2 && used <= want)) b.rows = want
  if (narrow !== b.narrow || used > b.rows) {
    // another board: everything finds its place anew
    b.narrow = narrow
    b.row.clear()
    b.col.clear()
    b.cells.clear()
  }
  const load = new Array(b.rows).fill(0)
  for (const r of b.row.values()) load[r]++
  for (const r of runs) {
    const col = columnOf(r.step, narrow)
    if (!b.row.has(r.id)) {
      // where its place is free, and then the emptiest, the first of them
      const cost = load.map((n, i) => n + cell(b, i, col).length * 1000),
        row = cost.indexOf(Math.min(...cost))
      load[row]++
      b.row.set(r.id, row)
    } else if (b.col.get(r.id) === col) continue
    else leave(b, r.id)
    b.col.set(r.id, col)
    cell(b, b.row.get(r.id), col).unshift(r.id)
    moved.push(r.id)
  }
  return moved
}
export function placeOf(b, id) {
  const row = b.row.get(id)
  if (row === undefined) return null
  const col = b.col.get(id),
    all = cell(b, row, col)
  return { row, col, slot: all.indexOf(id), of: all.length }
}

/** the most rows a board of this height has room for, and as many as it always has */
export const mostRows = (h) => Math.max(1, Math.floor(h / LEAST))
export const fewestRows = (h) => Math.max(1, Math.min(8, Math.round(h / EASY)))
/** every glob is one size: what the row's height allows, and the cell with the most in it */
export function fit(b, { w, h, top = 0, pad = 12 }) {
  const columns = b.narrow ? NARROW : STEPS,
    cw = w / columns.length,
    rh = h / Math.max(1, b.rows),
    side = Math.max(1, ...[...b.cells.values()].map((c) => c.length)),
    room = cw - 2 * pad,
    d = Math.max(6, Math.min(48, rh * 0.8, side > 1 ? room / (side + (side - 1) * 0.12) : room)),
    step = side > 1 ? Math.min(d * 1.12, (room - d) / (side - 1)) : 0
  return {
    columns,
    cw,
    rh,
    d,
    gap: step,
    y: (row) => top + rh * (row + 0.5),
    x: (col, slot = 0) => col * cw + pad + d / 2 + slot * step,
  }
}

// Sideways, the globs are things that push each other. Each is drawn to the left wall of its column, and none can be
// where another is: one that comes in from the left shoves along whatever it meets, and when one goes, those on its
// right close up. So a glob can come in at any moment, whatever the rest are doing. Up and down there is nothing to
// push: a run stays in its row, and only the whole board being resized moves that.
//
// One on its way is one shape with two ends. The front goes first, a little past its place and back; the other end lets
// go a moment later and catches up. One that is only pushed goes in one piece.
const LAG = 0.14, // seconds the back end waits
  FRONT = /** @type {const} */ ([260, 24]), // how hard an end is pulled, and how much that is held back
  BACK = /** @type {const} */ ([240, 27]),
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
export function start({ x, y, d }) {
  return { front: x, back: x, from: x, y, d, vf: 0, vb: 0, vy: 0, vd: 0, wait: 0 }
}
/** it has a step to go to: its ends part. Told again on the way, it turns to the new place from where it is */
export const go = (at) => {
  at.wait = LAG
  at.from = at.back
}
/** left: the one on its left in the same cell, already moved, or null */
function tick(at, to, wall, gap, left, s) {
  const apart = at.wait > 0 || Math.abs(at.front - at.back) > 0.5,
    // one that comes from the right has yet to pass: way is made for it, as nothing it does could push that way
    met = left && left.front <= at.front,
    aim = !left ? to.x : met ? Math.max(wall, left.front + gap) : to.x
  at.wait = Math.max(0, at.wait - s)
  ;[at.front, at.vf] = pull(at.front, at.vf, aim, ...FRONT, s)
  if (met && at.front < left.front + gap) {
    // solid, once it is reached: from then on it is as fast as what pushes it. One it has run into it leaves at a
    // speed of its own
    const into = left.front + gap - at.front
    at.front += Math.min(into, Math.max(left.vf * s, 0) + gap * 12 * s)
    at.vf = Math.max(at.vf, left.vf)
  }
  if (apart) [at.back, at.vb] = pull(at.back, at.vb, at.wait > 0 ? at.from : aim, ...BACK, s)
  else [at.back, at.vb] = [at.front, at.vf]
  ;[at.y, at.vy] = pull(at.y, at.vy, to.y, ...BACK, s)
  ;[at.d, at.vd] = pull(at.d, at.vd, to.d, ...BACK, s)
}
const rests = (at, to) =>
  at.wait <= 0 &&
  Math.abs(at.front - to.x) + Math.abs(at.back - to.x) + Math.abs(at.y - to.y) + Math.abs(at.d - to.d) < 0.2 &&
  Math.abs(at.vf) + Math.abs(at.vb) + Math.abs(at.vy) + Math.abs(at.vd) < 2

/** where a run comes to rest: { x, y, d } */
export function restOf(b, id, f) {
  const p = placeOf(b, id)
  return { x: f.x(p.col, p.slot), y: f.y(p.row), d: f.d }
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
