// The KPIs of time and of attention (index.mjs says what a definition is).
import { startOf } from '../../../app/lib/buckets.js'
import { DAY } from '../../../app/schema/units.js'
import { daysOf, hours, midnight, middle, most, ones, ratio } from './math.mjs'

/** how many of the days from a to b had any work */
const active = (busy, a, b) => daysOf(a, b).filter(([x, y]) => busy(x, y) > 0).length

export const TIME = [
  // hours in which anything was at work: overlapping work counts once
  {
    id: 'active-time',
    reads: ['work'],
    make: ({ work }) => ({ sum: true, at: work.busy, since: work.seen }),
  },
  // hours of headless runs and agents, for each hour of the person's own sessions
  {
    id: 'leverage',
    reads: ['work'],
    make: ({ work }) => ({ at: ratio(hours(work.spans.work), hours(work.spans.session)), since: work.seen }),
  },
  // sessions · agent-runs · fleet-runs · tool-calls: how many were started, or made
  {
    id: 'sessions',
    reads: ['started', 'work'],
    make: ({ started, work }) => ({
      sum: true,
      at: ones(started.filter((r) => r.k === 'session')),
      since: work.seen,
    }),
  },
  {
    id: 'agent-runs',
    reads: ['started', 'work'],
    make: ({ started, work }) => ({
      sum: true,
      at: ones(started.filter((r) => r.k !== 'session')),
      since: work.seen,
    }),
  },
  {
    id: 'fleet-runs',
    reads: ['fleetRuns'],
    make: ({ fleetRuns }) => ({ sum: true, at: ones(fleetRuns), since: fleetRuns[0]?.t ?? null }),
  },
  {
    id: 'tool-calls',
    reads: ['calls', 'work'],
    make: ({ calls, work }) => ({ sum: true, at: ones(calls), since: work.seen }),
  },
  // active-days · consistency: of the days of the period, those with any work: how many, and what share (of those on
  // record)
  {
    id: 'active-days',
    reads: ['work'],
    make: ({ work }) => ({ at: (a, b) => active(work.busy, a, b), over: 0, since: work.seen }),
  },
  {
    id: 'consistency',
    reads: ['work'],
    make: ({ work }) => ({
      at: (a, b) => {
        const t = Math.max(a, Math.min(work.seen ?? a, b - DAY)),
          of = daysOf(midnight(a) ? startOf('day', t + 1) : t, b).length
        return Math.min(1, active(work.busy, a, b) / of) * 100
      },
      over: 7 * DAY,
      since: work.seen,
    }),
  },
  // peak-agents · parallelism: sessions and agents at work at once: the most, and on average while anything was
  {
    id: 'peak-agents',
    reads: ['work'],
    make: ({ work }) => ({ at: most(work.every), over: 0, since: work.seen }),
  },
  {
    id: 'parallelism',
    reads: ['work'],
    make: ({ work }) => ({ at: ratio(hours(work.every), work.busy), over: 0, since: work.seen }),
  },
  // focus-share · projects: active time by project: the share of the one with the most, and how many had any
  {
    id: 'focus-share',
    reads: ['shares', 'work'],
    make: ({ shares, work }) => ({
      at: (a, b) => {
        const s = shares(a, b)
        return s.length ? (Math.max(...s) / s.reduce((x, y) => x + y, 0)) * 100 : null
      },
      since: work.seen,
    }),
  },
  {
    id: 'projects',
    reads: ['shares', 'work'],
    make: ({ shares, work }) => ({ at: (a, b) => shares(a, b).length, over: 0, since: work.seen }),
  },
  // times what a person asked for was in another project than what they asked for before it: the median day
  {
    id: 'switches',
    reads: ['switches', 'work', 'talliedFrom'],
    make: ({ switches, work, talliedFrom }) => {
      const moved = ones(switches)
      return {
        at: (a, b) =>
          middle(
            daysOf(a, b)
              .filter(([x, y]) => work.busy(x, y) > 0)
              .map(([x, y]) => moved(x, y)),
          ),
        since: talliedFrom,
      }
    },
  },
]
