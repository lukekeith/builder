// What the pages are told of as it changes, in place of asking for it: a state is a view of the database with a name. A
// page hears one over the socket (live.mjs) — the whole of it on subscribing, then again when it has moved — and each
// is also there to be read once, at its path of the API (api.mjs).
//
//   STATES { topic: { path, about, make(db, from): what it is, clock?: ms, keep?: ms, parts?: the key whose entries
//   are sent one by one } }
//   new Feed(STATES[topic], { store, agents, sessions })   that state of one database: make() and stale();
//       agents: the one that writes them (agents/index.mjs); sessions(): those open now
//   feedsOf(store, { agents, sessions })   topic → Feed, every one of STATES
//       keep: ms it stands once worked out, whatever changes meanwhile: for one that takes a while
//       clock: it moves with time alone, so it is worked out this often while anyone hears it; the rest when the
//       records change (at most every five seconds) and once a minute, for a period ends now, and now moves
import { commitsBy } from '../reports/commits.mjs'
import { focusOf } from '../reports/focus.mjs'
import { kpisView } from '../reports/kpis/index.mjs'
import { hoursOf } from '../reports/hours.mjs'
import { lastingNow } from '../reports/lasting.mjs'
import { paceView, STEP } from '../agents/pace.mjs'
import { tokensView, tokensNow, agentsNow } from '../reports/tokens.mjs'
import { testsView } from '../testruns/tests.mjs'
import { waitsView } from '../fleets/waits.mjs'
import { problemsView } from '../core/problems.mjs'

/**
 * @type {Record<string, { path: string, about: string, make(db: any, from?: any): any, clock?: number, keep?: number,
 *   parts?: string }>}
 */
export const STATES = {
  kpis: {
    path: '/api/kpis',
    about: "the KPIs' figures, for each period",
    parts: 'kpis',
    async make(db) {
      const c = await commitsBy(db)
      return kpisView(db, { commits: c?.map(([t]) => t) ?? null, lasting: lastingNow(db) })
    },
  },
  'kpis:focus': {
    path: '/api/kpis/focus',
    about: 'where the time, spend, tokens, lines, tool calls and the like went, for each period',
    keep: 20000,
    async make(db, { agents }) {
      return focusOf(db, { agents, commits: await commitsBy(db) })
    },
  },
  'kpis:hours': {
    path: '/api/kpis/hours',
    about: 'when things happen: 91 days by the hour, for every figure that adds up over them',
    keep: 20000,
    async make(db) {
      return hoursOf(db, { commits: await commitsBy(db) })
    },
  },
  'kpis:now': {
    path: '/api/kpis/now',
    about: 'the real-time KPIs: the last six minutes, every two seconds',
    clock: STEP,
    make: (db) => paceView(db),
  },
  'kpis:agents': {
    path: '/api/kpis/agents',
    about: 'the agents at work now, and what they wrote in the last ten minutes',
    clock: 5000,
    make: (db) => agentsNow(db),
  },
  tokens: {
    path: '/api/tokens',
    about: 'tokens written, for each period, by project, kind of work and model',
    make: (db) => tokensView(db),
  },
  'tokens:now': {
    path: '/api/tokens/now',
    about: 'tokens a second, over the last six minutes',
    clock: STEP,
    make: (db) => tokensNow(db),
  },
  'tests:now': {
    path: '/api/tests',
    about: 'the test runs waiting, going and lately over, and the step each is at',
    clock: 1000,
    make: (db) => testsView(db),
  },
  'sessions:now': {
    path: '/api/sessions',
    about: 'the Claude sessions open now, and which are at work',
    clock: 2000,
    make: (_, { sessions }) => sessions(),
  },
  waits: { path: '/api/waits', about: 'what is waiting on a person, and its choices', make: (db) => waitsView(db) },
  problems: {
    path: '/api/problems',
    about: 'what the monitor could not read, and fleets whose records it cannot find',
    clock: 5000,
    make: (db) => problemsView(db),
  },
}

/** one state of one database, and the last answer it gave */
export class Feed {
  #def
  #from
  #had = null

  /**
   * @param {typeof STATES[string]} def
   * @param {{ store: any, agents?: any, sessions?: () => any }} from
   */
  constructor(def, { store, agents, sessions = () => null }) {
    this.#def = def
    this.#from = { store, agents, sessions }
    this.path = def.path
    this.about = def.about
    this.clock = def.clock
    this.keep = def.keep
    this.parts = def.parts
  }

  /** built once for as long as nothing has changed, and never older than five seconds (a clock's: half a step) */
  make() {
    const { store, agents, sessions } = this.#from,
      seq = store.lastSeq(),
      now = Date.now(),
      had = this.#had
    if (
      !had ||
      now - had.at > (this.clock ? this.clock / 2 : (this.keep ?? 5000)) ||
      (!this.clock && !this.keep && had.seq !== seq)
    ) {
      const made = (async () => this.#def.make(store, { agents, sessions }))()
      this.#had = { seq, at: now, made }
      made.catch(() => {
        this.#had = null
      })
      return made
    }
    return had.made
  }

  /** the next make() works it out again */
  stale() {
    this.#had = null
  }
}

/** @returns {Record<string, Feed>} */
export function feedsOf(store, { agents, sessions = () => null }) {
  return Object.fromEntries(
    Object.entries(STATES).map(([topic, def]) => [topic, new Feed(def, { store, agents, sessions })]),
  )
}
