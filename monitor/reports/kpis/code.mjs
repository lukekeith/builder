// The KPIs of code: what git and the steps in the transcripts say (index.mjs says what a definition is). Those made
// from steps (agents/tally.mjs) say they are reading while those are being counted for the first time.
import { DAY } from '../../../app/schema/units.js'
import { counted, firstAfter, ratio, READING } from './math.mjs'

// git has all of it
const HALF_YEAR = 183 * DAY

export const CODE = [
  // the person's (git's user.email) in the projects on record, the same commit on two branches once (commits.mjs)
  {
    id: 'commits',
    reads: ['commits', 'now'],
    make: ({ commits, now }) =>
      commits ? { sum: true, at: counted(commits.map((t) => [t, 1])), since: now - HALF_YEAR } : null,
  },
  // of the code in the person's own commits, the share still there 14 days later: each commit counts the same, on the
  // day its 14 were up (lasting.mjs); n: how many commits that is. reading: not known yet
  {
    id: 'lasting-code',
    reads: ['lasting', 'now'],
    make: ({ lasting, now }) => {
      if (lasting === 'reading') return READING
      if (!lasting) return null
      const n = counted(lasting.map(([t]) => [t, 1]))
      return { at: ratio(counted(lasting), n, 100), n, since: now - HALF_YEAR }
    },
  },
  // files-changed · lines-added · test-runs · failed-steps: different files edited or created, and what the
  // transcripts' steps came to
  {
    id: 'files-changed',
    reads: ['files', 'talliedFrom'],
    make: ({ files, talliedFrom }) => {
      const at = files.map((f) => f.t),
        upTo = (t) => firstAfter(at, t)
      return {
        sum: true,
        at: (a, b) => new Set(files.slice(upTo(a), upTo(b)).map((f) => f.k)).size,
        since: talliedFrom,
      }
    },
  },
  {
    id: 'lines-added',
    reads: ['tally', 'talliedFrom'],
    make: ({ tally, talliedFrom }) => ({ sum: true, at: column(tally, 'added'), since: talliedFrom }),
  },
  {
    id: 'test-runs',
    reads: ['tally', 'talliedFrom'],
    make: ({ tally, talliedFrom }) => ({ sum: true, at: column(tally, 'tests'), since: talliedFrom }),
  },
  {
    id: 'failed-steps',
    reads: ['tally', 'talliedFrom'],
    make: ({ tally, talliedFrom }) => ({
      at: ratio(column(tally, 'failed'), column(tally, 'steps'), 100),
      since: talliedFrom,
    }),
  },
]

function column(tally, name) {
  return counted(tally.map((r) => [r.t, r[name]]))
}
