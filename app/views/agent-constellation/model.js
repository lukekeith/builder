// One slice, flower or honeycomb: a feature on its way to main, or a session or agent run, which has no such way
// (alone). What is worked out of its records once, and how it stands at a moment.
import { climb, levelAt } from '../../lib/climb.js'
import {
  agentsOf,
  aheadOf,
  aliveAt,
  ALONE,
  besideAt,
  callsBy,
  callTimes,
  KEPT,
  stopAt,
} from '../../lib/constellation.js'
import { label } from '../../lib/forecast.js'
import { clamp } from '../../lib/num.js'
import { DAY, MINUTE } from '../../schema/units.js'

/**
 * f: as the fleet feed has it, or data.selection(). rows: the activity feed's of it. name: its own among all · label:
 * what it is called · read: when the records were · live: now · off: when the monitor was not running
 */
export function modelOf(f, rows, { name = f.name, label: called = f.name, project, color, read, live, off }) {
  const alone = !!f.alone,
    climbed = structuredClone(f)
  /** @type {(t: number) => number} */
  let level = () => (alone ? ALONE : 0)
  if (!alone && f.runs.length) {
    label(climbed)
    climb(climbed, { A: f.a, end: (Math.max(read, live) - f.a + 30 * DAY) / MINUTE, off })
    level = (t) => (t <= f.a ? 0 : clamp(levelAt(climbed, (t - f.a) / MINUTE), 0, 1))
  }
  const own = rows.find((x) => x.feature === f.name && !x.parent)
  return {
    f,
    alone,
    climbed,
    level,
    name,
    label: called,
    project,
    color,
    kind: own?.what === 'agent run' ? 'agent run' : 'session',
    calls: alone
      ? rows
          .filter((x) => x.feature === f.name && !x.parent)
          .flatMap(callTimes)
          .sort((p, q) => p - q)
      : [],
    agents: agentsOf(rows, f, read).map((x) => ({ ...x, id: `${name}/${x.id}`, feature: name, p: level(x.a) })),
  }
}

/** row: of lib/running-now.js, where everything that is running is on show. several: of more than one project */
export function standing(model, t, { stops, row = null, several }) {
  const { f, alone, climbed, level, agents, calls, ...rest } = model,
    ended = row ? row.state === 'over' : !f.open && f.b <= t,
    merged = ended && !alone,
    over = ended && alone,
    begun = f.a <= t,
    now = merged ? 1 : Math.min(level(t), 0.99),
    sent = agents
      .filter((x) => x.a <= t && (!alone || (x.b > t ? t : x.b) > t - KEPT))
      .map((x) => {
        const n = callsBy(x, t)
        return {
          ...x,
          p: alone ? besideAt(x.a, t) : x.p,
          n,
          live: aliveAt(x, t) && !ended,
          rate: n - callsBy(x, t - MINUTE),
          took: Math.min(x.b, t) - x.a,
        }
      }),
    m = (t - f.a) / MINUTE,
    word = alone ? (over ? 'done' : model.kind) : merged ? 'merged' : begun ? `${Math.round(now * 100)}%` : 'queued'
  return {
    ...rest,
    id: `feature ${model.name}`,
    team: true,
    alone,
    several,
    merged,
    over,
    begun,
    level: now,
    known: m >= climbed.planned,
    going: row && alone ? row.state === 'going' : f.runs.some((r) => r.a <= t && (r.open || t < r.b)),
    stop: !begun ? null : row?.state === 'asks' ? (stopAt(f, stops, t) ?? {}) : stopAt(f, stops, t),
    agents: sent,
    ahead: alone || merged || !begun ? [] : aheadOf(climbed, sent, now, m),
    rate: callsBy({ calls }, t) - callsBy({ calls }, t - MINUTE),
    took: (ended ? f.b : t) - f.a,
    word,
    line: several ? `${model.project} · ${word}` : word,
  }
}
