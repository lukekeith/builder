// The agents of a fleet run as views/agent-constellation has them: each feature works its way in from the rim to main,
// and an agent stays where the feature was when it was sent out. What can be worked out without drawing is here.
//
//   agentsOf(rows, { runs, name }, read)   the agents one feature's runs sent out, in order
//   callTimes(row)           the moments of its calls
//   besideAt(a, t)           where an agent of a session is, which has no way to go: further out the longer ago it
//                            was sent
//   keyOf(row)               an agent, the same in every feed
//   amountBy(bins, step, agent, t)   how much of a measure it had come to by then (the `measure` feed)
//   callsBy(agent, t)        how many calls it had made by then
//   aliveAt(agent, t)        it is at work then
//   stopAt(feature, stops, t)   what it has stopped for and not gone on from, or null
//   aheadOf(climbed, agents, level, m)   what is known to come: [{ role, p }…], nearest first
//   seats(ps, room)          where each dot goes beside the line, so that none covers another
//   usually(agents, t)       how long each kind of agent has taken, of those that had ended by then
import { HOUR, MINUTE } from '../schema/units.js'
import { median } from './num.js'

const QUIET = 2.5 * MINUTE // an open run's agent with a record this recent, when they were read, is still at work
const THINK = 5 // of the kinds of work in a call: no call

/** the side of the line it is on: what builds on one, what checks on the other */
export const sideOf = (role) => (role === 'implement' || role === 'fix' || role === 'other' ? -1 : 1)
const taskOf = (what) => /\bT(\d+)\b/.exec(what ?? '')?.[1] ?? null

export function callTimes({ a, ev }) {
  const calls = []
  for (let i = 0; i < ev.length; i += 3) if (ev[i + 1] !== THINK) calls.push(a + Math.max(0, ev[i]) * 1000)
  return calls.sort((p, q) => p - q)
}

/** the feeds have an agent's id, and its parent's, in full or cut short */
const last = (id) => id.slice(id.lastIndexOf('/') + 1).replace(/^agent-/, '')
export const keyOf = ({ id, parent }) => `${(parent ?? id).slice(0, 8)}/${parent ? last(id) : ''}`

/** bins: [place, how much, …], each `step` ms long, counted from 1970. Of one it is in the middle of, its share */
export function amountBy(bins, step, { a, b }, t) {
  let sum = 0
  for (let i = 0; i < (bins?.length ?? 0); i += 2) {
    const from = Math.max(a, bins[i] * step),
      to = Math.max(from + 1, Math.min(b, (bins[i] + 1) * step))
    sum += bins[i + 1] * Math.min(1, Math.max(0, (t - from) / (to - from)))
  }
  return sum
}

/** where a session is drawn, 0 the rim to 1 main: it is not on its way anywhere, so it stays */
export const ALONE = 0.5
/** how long an agent of a session stays on show */
export const KEPT = 2 * HOUR
export const besideAt = (a, t) => ALONE * Math.max(0, 1 - (t - a) / KEPT)

/** rows: of the activity feed's sessions. An agent's id is its own only under the one that sent it out */
export function agentsOf(rows, { name, runs }, read) {
  const going = runs.some((r) => r.open)
  return rows
    .filter((x) => x.feature === name && x.parent)
    .map((x) => {
      const role = x.role || 'other',
        task = taskOf(x.what)
      return {
        id: `${name}/${x.parent}/${x.id}`,
        key: keyOf(x),
        feature: name,
        role,
        task,
        name: task ? `${role} T${task}` : role === 'other' ? x.what || 'agent' : role,
        what: x.what || role,
        model: x.model,
        a: x.a,
        b: going && read - x.b < QUIET ? Infinity : (x.b ?? x.a),
        calls: callTimes(x),
      }
    })
    .sort((p, q) => p.a - q.a)
}

export function callsBy({ calls }, t) {
  let lo = 0,
    hi = calls.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (calls[mid] <= t) lo = mid + 1
    else hi = mid
  }
  return lo
}
export const aliveAt = (x, t) => x.a <= t && t < x.b

/** f: as the fleet feed has it. It goes on when a run of it begins after the stop */
export function stopAt(f, stops, t) {
  if (!f.open && f.b <= t) return null
  const last = stops.filter((s) => s.feature === f.name && s.at <= t && s.at >= f.a).sort((p, q) => q.at - p.at)[0]
  return last && !f.runs.some((r) => r.a > last.at && r.a <= t) ? last : null
}

const BUILT = 0.8 // how far in the last task is, about: then the final review and the walk
/**
 * climbed: a feature with its climb (lib/climb.js), whose planned is when its tasks were known. m: minutes from its
 * start. agents: those sent out by then. Places are a guess, between where it is and main
 */
export function aheadOf({ planned, size }, agents, level, m) {
  if (!(m >= planned) || !size?.tasks || level >= 1) return []
  const walked = agents.some((x) => x.role === 'walk'),
    begun = new Set(agents.filter((x) => x.role === 'implement' && x.task).map((x) => x.task)).size,
    tasks = walked ? 0 : Math.max(0, size.tasks - begun),
    last = []
  if (!walked && !agents.some((x) => /final review/i.test(x.what))) last.push('review')
  if (!walked) last.push('walk')
  const all = [...Array(tasks).fill('implement'), ...last]
  if (level > BUILT - 0.04)
    return all.map((role, i) => ({
      role,
      p: level + ((0.98 - level) * (i + 1)) / (all.length + 1),
    }))
  return all.map((role, i) => ({
    role,
    p: i < tasks ? level + ((BUILT - level) * (i + 1)) / (tasks + 1) : BUILT + 0.05 * (i - tasks + 1),
  }))
}

/**
 * ps: [{ side, r }…] in the order they were sent out, r: px from the middle of the circle. room(r) → { gap, most }:
 * px between two beside each other at that distance, and how many there is room for. near: px apart along the line that
 * is enough.
 * → for each { n, from }: its place counted from the line, 1 the nearest, and the place its twig starts at, 0 the line
 * itself. Only what came before it says where one goes, so none moves when another is sent out.
 */
export function seats(ps, { room, near }) {
  const taken = { '-1': [], 1: [] }
  return ps.map(({ side, r }) => {
    const on = taken[side],
      { most } = room(r),
      apart = (n) => Math.min(Infinity, ...on.filter((x) => x.n === n).map((x) => Math.abs(x.r - r)))
    let n = 1
    while (n <= most && apart(n) < near) n++
    if (n > most) {
      n = 1
      for (let k = 2; k <= most; k++) if (apart(k) > apart(n)) n = k
    }
    const from = Math.max(0, ...on.filter((x) => Math.abs(x.r - r) < 0.5 && x.n < n).map((x) => x.n))
    on.push({ n, r })
    return { n, from }
  })
}

const ENOUGH = 3 // of a kind, before it is said what is usual
/** amount(agent): what each came to, or how long it took → { role: the middle one } */
export function usually(agents, t, amount = (x) => x.b - x.a) {
  const took = {}
  for (const x of agents) if (x.b <= t) (took[x.role] ??= []).push(amount(x))
  return Object.fromEntries(
    Object.entries(took)
      .filter(([, l]) => l.length >= ENOUGH)
      .map(([role, l]) => [role, median(l)]),
  )
}
