// The KPIs of features (index.mjs says what a definition is).
import { counted, earliest, hours, median, ones, ratio } from './math.mjs'

export const FEATURES = [
  // fleet features merged
  {
    id: 'features-landed',
    reads: ['landed'],
    make: ({ landed }) => ({ sum: true, at: ones(landed), since: landed[0]?.t ?? null }),
  },
  // from picked up to merged, the median, in minutes
  {
    id: 'lead-time',
    reads: ['landed'],
    make: ({ landed }) => ({
      at: median(landed.filter((f) => f.p != null && f.p <= f.t).map((f) => [f.t, (f.t - f.p) / 6e4])),
      since: landed.find((f) => f.p != null)?.t ?? null,
    }),
  },
  // minutes features stood stopped (parked or failed), one waiting now up to now; ignored ones left out
  {
    id: 'waiting',
    reads: ['waits', 'now'],
    make: ({ waits, now }) => {
      const stood = hours(waits.map(([a, b]) => [a, b ?? now]))
      return { sum: true, at: (a, b) => stood(a, b) * 60, since: earliest(waits) }
    },
  },
  // how long each stop had waited when the feature was taken up again: the median, in minutes
  {
    id: 'response',
    reads: ['waits'],
    make: ({ waits }) => ({
      at: median(waits.filter(([, b]) => b != null).map(([a, b]) => [b, (b - a) / 6e4])),
      since: earliest(waits),
    }),
  },
  // how near an estimate made when its plan was written came to a feature's merge (rows.mjs forecasts)
  {
    id: 'forecast',
    reads: ['forecasts'],
    make: ({ forecasts }) => ({
      at: ratio(counted(forecasts), counted(forecasts.map(([t]) => [t, 1])), 100),
      since: forecasts[0]?.[0] ?? null,
    }),
  },
]
