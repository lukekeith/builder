// The KPIs' figures, from the records (docs/specs/2026-12-29-kpi-panels-design.md). Those of this minute are
// agents/pace.mjs's.
// A KPI that has none is shown with its sample figure, and the tile says so.
//
//   kpisView(db, { now, commits, lasting })   { now, buckets, kpis: { id: { since, 1: figure, 7: …, 30: …, 90: … } } }
//       figure: { days, cur, prev, detail, before, look } — cur: over the buckets of the period, up to now; prev: over
//       as many before them, up to the same point of the last; or
//       null when the records do not reach back over all of it; detail and before: the line of each, a value for each
//       bucket
//       of the period (figureOf) — buckets: { 1: { by, at }, … }, when each began: by the hour, the day or the week
//
//   DEFINITIONS   each KPI: { id, reads, make } — reads: the names of the rows (rows.mjs) it is made of; make(those
//                 rows) → what figureOf takes, or null where there is nothing to say: then it is left out
//   ORDER         the ids, in the order of the answer
import { bucketsOf } from '../../../app/lib/buckets.js'
import { PERIODS as LENGTHS } from '../../../app/schema/units.js'
import { CODE } from './code.mjs'
import { COST } from './cost.mjs'
import { FEATURES } from './features.mjs'
import { figureOf, READING } from './math.mjs'
import { rowsOf } from './rows.mjs'
import { TASKS } from './tasks.mjs'
import { TIME } from './time.mjs'

const PERIODS = LENGTHS.map(([days]) => days)

/** @type {{ id: string, reads: string[], make: (rows: Record<string, any>) => any }[]} */
export const DEFINITIONS = [...TIME, ...COST, ...TASKS, ...FEATURES, ...CODE]

export const ORDER = [
  'active-time',
  'leverage',
  'spend',
  'features-landed',
  'lead-time',
  'tasks-done',
  'first-pass',
  'sessions',
  'agent-runs',
  'fleet-runs',
  'tool-calls',
  'active-days',
  'consistency',
  'peak-agents',
  'parallelism',
  'fix-rounds',
  'waiting',
  'response',
  'forecast',
  'cost-per-feature',
  'cost-per-task',
  'tasks-per-hour',
  'autonomy',
  'focus-share',
  'projects',
  'files-changed',
  'lines-added',
  'test-runs',
  'failed-steps',
  'switches',
  'commits',
  'lasting-code',
]

// the rows made from the steps in the transcripts (agents/tally.mjs): the first time, all of them have to be read again
// for these, and until then what is made of them is not read
const FROM_STEPS = ['tally', 'files', 'switches']

const DEFINED = new Map(DEFINITIONS.map((d) => [d.id, d]))

function kpis(db, given) {
  const rows = rowsOf(db, given),
    untallied = +(db.meta('untallied') ?? 0) > 0
  return ORDER.map((id) => {
    const { reads, make } = DEFINED.get(id)
    if (untallied && reads.some((name) => FROM_STEPS.includes(name))) return [id, READING]
    return [id, make(Object.fromEntries(reads.map((name) => [name, rows(name)])))]
  }).filter(([, k]) => k)
}

export function kpisView(db, { now = Date.now(), commits = null, lasting = null } = {}) {
  const buckets = Object.fromEntries(PERIODS.map((d) => [d, bucketsOf(d, now)]))
  return {
    now,
    buckets: Object.fromEntries(PERIODS.map((d) => [d, { by: buckets[d].by, at: buckets[d].at }])),
    kpis: Object.fromEntries(
      kpis(db, { now, commits, lasting }).map(([id, k]) => [
        id,
        { since: k.since, ...Object.fromEntries(PERIODS.map((d) => [d, figureOf(k, d, now, buckets[d])])) },
      ]),
    ),
  }
}
