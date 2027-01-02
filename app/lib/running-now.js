// What is running at a moment, told as rows on one clock: which features, sessions and headless runs have a row, in
// what order, how high each is and where a moment of it falls. No page — views/running-now draws them.
//
// records: { work, items, features, waits, sessions, only, levelOf? } — the `work` feed, its itemsOf, the features of
// the `fleet` feed, waits.open, the `sessions` feed or null, a project's id or null, and levelOf(feature, t): how full
// a feature is drawn at a moment, 0 to 1, for them to be in that order. Without it the fleet's own readings say.
import { mark, isRunning, QUIET } from './running.js'
import { HOUR } from '../schema/units.js'

const MIN = 60000
const PRESENT = MIN // a moment this close to now is the present
const LINGER = 10 * MIN // how long a row stays after its work ended
const LINGER_UNSAID = QUIET + LINGER // and of a run nothing says anything of: its quiet minutes come first
const STOPPED = ['parked', 'failed']

const latest = (list) => list.reduce((n, x) => Math.max(n, x.b), 0)

/**
 * a feature's name, out of its id `<project id>/<name>`: as its fleet run has it, without what tells one landed twice
 * apart (`name@…`)
 */
const nameOf = (id) => id.slice(id.indexOf('/') + 1).replace(/@(open|x|\d+)$/, '')

/** the work units by the session or run they are of: its own stretches, and those of the agents it sent out */
function unitsOf(work) {
  const own = new Map(),
    sent = new Map()
  for (const u of work.units ?? []) {
    const agent = u.k === 'agent',
      id = agent ? u.id?.slice(0, u.id.indexOf('/')) : u.id,
      by = agent ? sent : own
    if (id) (by.get(id) ?? by.set(id, []).get(id)).push(u)
  }
  const of = (by, it) => it.ids.flatMap((id) => by.get(id) ?? [])
  return { own: (it) => of(own, it), sent: (it) => of(sent, it) }
}

/** the fleet run that had a feature of a project, the last begun by T */
const fleetOf = (work, project, name, T) =>
  (work.fleets ?? [])
    .filter((f) => work.ids[f.p] === project && f.feats.includes(name) && f.a <= T)
    .sort((x, y) => y.a - x.a)[0]?.id ?? null

// a feature at the present: [state, mark, where its drawing ends], or null where it has no row
function featureNow(f, wait, work, T, now) {
  if (wait) return ['asks', null, wait.at ?? now]
  if (f.runs.some((r) => r.open)) return ['going', null, T]
  const name = nameOf(f.id)
  if (f.open) {
    const between = work.fleets?.some((x) => x.open && work.ids[x.p] === f.project && x.feats.includes(name))
    return between && !STOPPED.includes(f.status) ? ['going', null, T] : null
  }
  return T - f.b < LINGER ? ['over', 'merged', f.b] : null
}

// a run still open has no end: its `b` is only when the feed was read
const endOf = (f) => {
  if (!f.open) return f.b
  const last = f.runs.at(-1)
  return last.open ? Infinity : last.b
}

function featureThen(f, T) {
  const end = endOf(f)
  if (T < f.a) return null
  if (T < end) return ['going', null, T]
  return !f.open && T - end < LINGER ? ['over', 'merged', end] : null
}

/** how near to merging a feature is at T, 0 to 1: as full as it is drawn, where that is known */
function nearOf(f, { state, till, T, present, levelOf }) {
  if (state === 'over') return 1
  if (levelOf) return levelOf(f, till)
  if (present) return (f.progress?.pct ?? 0) / 100
  const read = f.readings?.findLast(([at]) => at <= T)
  if (read) return read[1] / 100
  return f.open ? 0 : (T - f.a) / (f.b - f.a)
}

function featureRows({ work, features, waits, levelOf }, T, now, present) {
  const row = (id, project, o) => ({
    key: `feature:${id}`,
    kind: 'feature',
    name: nameOf(id),
    project,
    item: null,
    fleet: fleetOf(work, project, nameOf(id), T),
    ...o,
  })
  const asked = new Map(present ? waits.map((w) => [w.id, w]) : []),
    rows = []
  for (const f of features) {
    const is = present ? featureNow(f, asked.get(f.id), work, T, now) : featureThen(f, T)
    asked.delete(f.id)
    if (!is) continue
    const [state, marked, till] = is
    const near = nearOf(f, { state, till, T, present, levelOf })
    rows.push(row(f.id, f.project, { a: f.a, till, state, mark: marked, near, feature: f }))
  }
  // stopped before any run of it was on record: the wait is all there is of it
  for (const w of asked.values()) {
    const at = w.at ?? now
    const project = w.id.slice(0, w.id.indexOf('/'))
    rows.push(row(w.id, project, { a: at, till: at, state: 'asks', mark: null, near: 0, feature: null }))
  }
  return rows
}

/** of each session and run, the newest item begun by T */
function newest(items, T) {
  const seen = new Set()
  return items
    .filter((it) => it.k !== 'fleet' && it.a <= T)
    .sort((x, y) => y.a - x.a)
    .filter((it) => {
      const again = it.ids.some((id) => seen.has(id))
      for (const id of it.ids) seen.add(id)
      return !again
    })
}

function itemNow(it, units, sessions, T, now) {
  const till = latest(units.sent(it)),
    at = { ...it, now: it.ids.at(-1), till }
  mark([at], sessions)
  if (at.live?.asks) return ['asks', null, at.live.since]
  if (isRunning(at, now)) return ['going', null, T]
  const last = Math.max(it.b, till)
  return T - last < (at.live === undefined ? LINGER_UNSAID : LINGER) ? ['over', 'done', last] : null
}

function itemThen(it, units, T) {
  const stretches = [...units.own(it), ...units.sent(it)]
  if (stretches.some((u) => u.a <= T && T <= u.b)) return ['going', null, T]
  const last = latest(stretches.filter((u) => u.b < T))
  return T - last < LINGER ? ['over', 'done', last] : null
}

function itemRows({ work, items, sessions }, T, now, present) {
  const units = unitsOf(work)
  return newest(items, T).flatMap((it) => {
    const is = present ? itemNow(it, units, sessions, T, now) : itemThen(it, units, T)
    if (!is) return []
    const [state, marked, till] = is
    const { key, k: kind, title: name, a } = it
    const row = { key, kind, name, project: work.ids[it.p], a, till, state, mark: marked }
    return [{ ...row, near: 0, feature: null, item: it, fleet: null }]
  })
}

/**
 * the rows at moment T, in order: features, the nearest to merging first, then sessions and runs, the longest going
 * first. A row: { key, kind, name, project, a, till, state, mark, near, feature, item, fleet } — state going · asks ·
 * over, mark merged · done · null, till where its drawing ends, fleet the fleet run a click picks.
 */
export function rowsAt(records, T, now) {
  const present = now - T <= PRESENT
  const features = featureRows(records, T, now, present).sort((x, y) => y.near - x.near || x.a - y.a)
  const rest = itemRows(records, T, now, present).sort((x, y) => x.a - y.a)
  return features.concat(rest).filter((r) => !records.only || r.project === records.only)
}

/** the rows in the order to draw: as last drawn (their keys) while the same ones are there, else as given */
export function steady(rows, keys) {
  const at = new Map(keys?.map((key, i) => [key, i]))
  const same = at.size === rows.length && rows.every((r) => at.has(r.key))
  return same ? [...rows].sort((x, y) => at.get(x.key) - at.get(y.key)) : rows
}

const TALL = 1.7 // a feature's height, in sessions'
const MOST = 74,
  LEAST = 44,
  LEAST_FEATURE = 64

/** px for each row of a room that high, and the px of the list out of sight */
export function heights(rows, room) {
  const features = rows.filter((r) => r.kind === 'feature').length
  const share = Math.min(room / (TALL * features + rows.length - features), MOST)
  const fits = share >= LEAST
  const rest = fits ? share : LEAST
  const tall = fits ? share * TALL : Math.max((room - LEAST * (rows.length - features)) / features, LEAST_FEATURE)
  const each = rows.map((r) => (r.kind === 'feature' ? tall : rest))
  return { each, over: fits ? 0 : Math.max(0, each.reduce((n, h) => n + h, 0) - room) }
}

/** the rows above and below what is in sight, each { n, asks }; a row is out when its middle is */
export function outside(rows, each, scroll, room) {
  const above = { n: 0, asks: 0 },
    below = { n: 0, asks: 0 }
  let top = -scroll
  rows.forEach((r, i) => {
    const middle = top + each[i] / 2,
      side = middle < 0 ? above : middle > room ? below : null
    top += each[i]
    if (!side) return
    side.n++
    if (r.state === 'asks') side.asks++
  })
  return { above, below }
}

export const moreOf = ({ n, asks }, side) =>
  `${n} more ${side}` + (asks ? ` · ${asks} ${asks === 1 ? 'needs' : 'need'} you` : '')

/** what ended last by T, of the features that landed and the sessions and runs, agents included: { name, at } | null */
export function lastEnded({ work, items, features, only }, T) {
  const units = unitsOf(work)
  const ended = features
    .filter((f) => !f.open)
    .map((f) => ({ name: nameOf(f.id), project: f.project, at: f.b }))
    .concat(
      items
        .filter((it) => it.k !== 'fleet')
        .map((it) => ({
          name: it.title,
          project: work.ids[it.p],
          at: latest([...units.own(it), ...units.sent(it)].filter((u) => u.b <= T)),
        })),
    )
    .filter((x) => x.at && x.at <= T && (!only || x.project === only))
    .sort((x, y) => y.at - x.at)[0]
  return ended ? { name: ended.name, at: ended.at } : null
}

export const SPAN = 3 * HOUR // how far left of now is shown at first
const NOW_AT = 0.7 // where now is, as a share of the width

/** a moment's px on a width, with `span` ms left of T: { x(t), per: px a ms } */
export function scaleOf(width, T, span) {
  const per = (NOW_AT * width) / span
  return { x: (t) => NOW_AT * width - (T - t) * per, per }
}

/** the span after a turn of the wheel */
export const zoomed = (span, deltaY) => Math.min(24 * HOUR, Math.max(20 * MIN, span * Math.exp(deltaY * 0.0018)))

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 240, 480] // minutes
const APART = 70 // px between two times written

/** the moments from `from` to `to` to write the time of: round local times, far enough apart at `per` px a ms */
export function marksOf(from, to, per) {
  const step = STEPS.find((m) => m * MIN * per >= APART) ?? STEPS.at(-1)
  const marks = new Set() // a clock put forward makes two times of day one moment
  const day = new Date(from)
  day.setHours(0, 0, 0, 0)
  for (; day.getTime() <= to; day.setDate(day.getDate() + 1))
    for (let m = 0; m < 24 * 60; m += step) {
      const t = new Date(day).setHours(0, m)
      if (t >= from && t <= to) marks.add(t)
    }
  return [...marks]
}
