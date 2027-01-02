// What is one row of work, and how one is picked: the `work` feed's stretches grouped into items, the run an item is
// picked as, and where the grid's clock goes for one. Used by the work list (views/worklist/draw.js) and Running now.
import { isWork } from './projects.js'
import { count } from './text.js'
import { HOUR } from '../schema/units.js'

// headless runs of one feature closer together than this are one agent run (as a fleet run is told:
// monitor/fleets/fleets.mjs)
const GAP = 20 * 60000

export const KINDS = [
  ['fleet', 'fleet run'],
  ['run', 'agent run'],
  ['session', 'session'],
]
export const kindName = Object.fromEntries(KINDS)

/** a feature's name as words: cart-totals-page → Cart totals page */
export const words = (slug) => {
  const s = slug.replace(/[-_]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** one item per fleet run and per agent run, newest first, each with the text a search looks in */
export function itemsOf(work) {
  const projects = work.projects ?? []
  const fleets = (work.fleets ?? []).map((f) => ({
    k: 'fleet',
    id: f.id,
    key: `fleet:${f.id}`,
    p: f.p,
    a: f.a,
    b: f.b,
    open: !!f.open,
    title: null,
    sub: [count(f.feats.length, 'feature'), ...(f.between ? ['between runs'] : [])],
    feats: f.feats,
    text: `${projects[f.p]} fleet run ${f.feats.join(' ')} ${f.feats.map(words).join(' ')}`.toLowerCase(),
  }))
  // a headless run inside a fleet run of its project, for a feature of that run, is a slice of it: not a row
  const slice = (u) =>
    fleets.some((f) => f.p === u.p && u.a < f.b + GAP && u.b > f.a - GAP && (!u.feature || f.feats.includes(u.feature)))
  const top = (work.units ?? [])
    .filter((u) => isWork(u) && u.k !== 'agent' && !(u.k === 'run' && slice(u)))
    .sort((x, y) => x.a - y.a) // an agent sent out by a run is a task of it: not a row
  // what is left of the headless runs: joined, per feature, into the agent run they were
  const units = [],
    open = new Map()
  for (const u of top) {
    const key = u.k === 'run' ? `${u.p}:${u.feature ?? ''}` : u.id ? `s:${u.id}` : null,
      last = key && open.get(key) // a session's stretches of work close together are one row too
    if (last && u.a <= last.b + GAP) {
      last.b = Math.max(last.b, u.b)
      last.n++
      if (u.id && !last.ids.includes(u.id)) last.ids.push(u.id)
      continue
    }
    const it = {
      k: u.k,
      ids: u.id ? [u.id] : [],
      key: `${u.k}:${u.id ?? ''}:${u.a}`,
      p: u.p,
      a: u.a,
      b: Math.max(u.b, u.a + 30000),
      n: 1,
      title: u.feature ? words(u.feature) : u.title || (u.k === 'run' ? 'Agent run' : 'Session'),
      sub: [kindName[u.k]],
      feats: null,
      text: `${projects[u.p]} ${kindName[u.k]} ${u.feature ?? ''} ${u.feature ? words(u.feature) : ''} ${u.title ?? ''}`.toLowerCase(),
    }
    units.push(it)
    if (key) open.set(key, it)
  }
  return units.concat(fleets).sort((x, y) => y.a - x.a)
}

/** what is picked when an item is (panel.context.run) */
export const asRun = (it) => (it.k === 'fleet' ? { kind: 'fleet', id: it.id } : { kind: it.k, ids: it.ids, at: it.a })

/** the item a picked run is, if it is among these */
export const itemOf = (items, run) =>
  run.kind === 'fleet'
    ? items.find((x) => x.k === 'fleet' && x.id === run.id)
    : (items.find((x) => x.k !== 'fleet' && x.a === run.at && x.ids.some((id) => run.ids?.includes(id))) ??
      items.find((x) => x.k !== 'fleet' && x.ids.some((id) => run.ids?.includes(id))))

/** the keys of the items the picked runs are: the first's, or null, and the others' */
export function marked(items, runs) {
  const [key = null, ...more] = runs.map((r) => itemOf(items, r)?.key ?? null)
  return { key, more: more.filter((k) => k && k !== key) }
}

/**
 * where the clock goes to show a run: its middle, up to now, and the end of the timelines' window round it — null
 * where that reaches the present
 */
export function middleOf(it, { now, live, span }) {
  const at = it.a + (Math.min(it.b, now) - it.a) / 2,
    end = Math.min(it.b + HOUR / 2, at + (span ?? 12 * HOUR) / 2)
  return { at, end: end >= live - 60000 ? null : end }
}

/**
 * where the clock must go for a fleet run to be the one drawn — the last of its project begun by now — or null where
 * it can stay
 */
export function turnTo(it, { items, now, live, span }) {
  if (it.k !== 'fleet') return null
  const drawn = it.a <= now && !items.some((x) => x.k === 'fleet' && x.p === it.p && x.a > it.a && x.a <= now)
  return drawn ? null : middleOf(it, { now, live, span })
}

/**
 * what a click on a row picks (views/running-now): { what, turn } — what: for panel.selection.set, always with the
 * row's own project · turn: where the clock has to go for it, or null — or null where there is nothing to pick.
 * row: { fleet, item, project } · fleetRun: the one picked before, kept with what has none of its own
 */
export function pickOf(row, items, { now, live, span, fleetRun }) {
  const it = row.fleet ? items.find((x) => x.k === 'fleet' && x.id === row.fleet) : row.item
  if (!it) return null
  const turn = turnTo(it, { items, now, live, span })
  return { what: { project: row.project, fleetRun: row.fleet ?? fleetRun, run: asRun(it), took: !!turn }, turn }
}
