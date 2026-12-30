// What the pages are told of as it changes, in place of asking for it: a state is a view of the database with a name. A
// page hears one over the socket (live.mjs) — the whole of it on subscribing, then again when it has moved — and each is
// also there to be read once, at its path of the API (api.mjs).
//
//   statesOf(db)   { topic: { path, make(now): what it is, clock?: ms, parts?: the key whose entries are sent one by one } }
//       keep: ms it stands once worked out, whatever changes meanwhile: for one that takes a while
//       clock: it moves with time alone, so it is worked out this often while anyone hears it; the rest when the records
//       change (at most every five seconds) and once a minute, for a period ends now, and now moves
import { kpisView, commitsBy, focusOf } from './kpis.mjs'
import { lastingNow } from './lasting.mjs'
import { paceView, STEP } from './pace.mjs'
import { tokensView, tokensNow, agentsNow } from './tokens.mjs'
import { waitsView } from './waits.mjs'
import { problemsView } from './problems.mjs'

export function statesOf(db) {
  const states = {
    kpis: { path: '/api/kpis', parts: 'kpis', async make() { const c = await commitsBy(db); return kpisView(db, { commits: c?.map(([t]) => t) ?? null, lasting: lastingNow(db) }) } },
    'kpis:focus': { path: '/api/kpis/focus', keep: 20000, async make() { return focusOf(db, { commits: await commitsBy(db) }) } },
    'kpis:now': { path: '/api/kpis/now', clock: STEP, make: () => paceView(db) },
    'kpis:agents': { path: '/api/kpis/agents', clock: 5000, make: () => agentsNow(db) },
    tokens: { path: '/api/tokens', make: () => tokensView(db) },
    'tokens:now': { path: '/api/tokens/now', clock: STEP, make: () => tokensNow(db) },
    waits: { path: '/api/waits', make: () => waitsView(db) },
    problems: { path: '/api/problems', clock: 5000, make: () => problemsView(db) },
  }
  // built once for as long as nothing has changed, and never older than five seconds (a clock's: half a step)
  for (const s of Object.values(states)) {
    let had = null
    const make = s.make
    s.make = () => { const seq = db.lastSeq(), now = Date.now(); if (!had || now - had.at > (s.clock ? s.clock / 2 : s.keep ?? 5000) || (!s.clock && !s.keep && had.seq !== seq)) { const made = (async () => make())(); had = { seq, at: now, made }; made.catch(() => { had = null }) } return had.made }
    s.stale = () => { had = null }
  }
  return states
}
