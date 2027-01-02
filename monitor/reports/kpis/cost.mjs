// The KPIs of cost (index.mjs says what a definition is).
import { DAY } from '../../../app/schema/units.js'
import { counted, earliest, ones, ratio } from './math.mjs'

export const COST = [
  // what headless runs recorded as their cost, and one still going an estimate until it does; a session at the keyboard
  // records one only when it ends, so none of them are in it
  {
    id: 'spend',
    reads: ['spend', 'from'],
    make: ({ spend, from }) => ({ sum: true, at: counted(spend), since: from(earliest(spend)) }),
  },
  // cost-per-feature · cost-per-task: what the fleet cost, for each feature it landed and each task it built
  {
    id: 'cost-per-feature',
    reads: ['paid', 'landed'],
    make: ({ paid, landed }) => ({
      at: ratio(ones(paid), ones(landed)),
      over: 7 * DAY,
      since: paid[0]?.t ?? null,
    }),
  },
  {
    id: 'cost-per-task',
    reads: ['paid', 'made', 'from'],
    make: ({ paid, made, from }) => ({
      at: ratio(ones(paid), ones(made)),
      over: 7 * DAY,
      since: from(paid[0]?.t ?? null),
    }),
  },
]
