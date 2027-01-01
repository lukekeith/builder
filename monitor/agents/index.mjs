// The agents: transcripts and open sessions as they are kept. Others ask here for what is to be written of them: this
// is the one that writes an agent and all that is kept of it. Nothing here deletes an agent.
import { callsMoved } from './calls.mjs'
import { writeSteps } from './detail.mjs'
import { writeLive, writeSessions, trimLive } from './pace.mjs'
import { writeTally } from './tally.mjs'
import { writeTokens, foldTokens } from './tokens.mjs'

// as the database names them, in the order activity.mjs numbers them
const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think']

export class Agents {
  /** the open sessions as they were last written */
  #told = null

  /**
   * @param {import('../core/store.mjs').Store} store
   * @param {import('../projects/index.mjs').Projects} projects
   */
  constructor(store, projects) {
    this.store = store
    this.projects = projects
  }

  /** which run a fleet transcript belongs to: its id, and the run's or null. Worked out, not recorded */
  ranIn(id, run) {
    const { store } = this
    // the agents it sent out go with it — those it has sent since the last look too
    store.run('update agent set run_id = ? where parent_id = ? and run_id is not ?', run, id, run)
    // one that has this run is left as it is: how that came to be known stays
    const had = store.get('select run_id from agent where id = ?', id)
    if (had && had.run_id !== run) store.put('agent', { id, run_id: run, conf: 'inferred' })
  }

  /**
   * an agent and what was read of it, in place of what was kept: its stretches, and where it was read in detail its
   * tool calls, tokens, steps and what they come to
   */
  save(id, row, r) {
    const { store } = this
    store.tx(() => {
      // what it is about: its own title, else (read in detail) the first thing it was asked
      const title =
        r.w.title ??
        (r.did?.items
          .find((it) => it.kind === 'ask' && it.text[0] !== '/')
          ?.text.split('\n')[0]
          .slice(0, 120) ||
          null)
      store.put('agent', { id, ...row, a: r.a, b: r.b, calls: r.calls, ...(title ? { title } : null) })
      const from = r.x && !r.x.first ? r.x.f.work.fresh() : (r.x?.f.work.fresh(), 0)
      store.run('delete from stretch where agent_id = ? and idx >= ?', id, from)
      r.w.stretches
        .slice(from)
        .forEach((s, i) =>
          store.run(
            'insert into stretch (agent_id, idx, a, b, n, bins) values (?, ?, ?, ?, ?, ?)',
            id,
            from + i,
            s.a,
            s.b,
            s.n,
            JSON.stringify(s.bins),
          ),
        )
      if (!r.x) return // the rest of it is read later (transcripts.mjs keep)
      const c = r.x.f.call.fresh(),
        at = r.x.f.did.fresh()
      if (r.x.first) {
        store.run('delete from call where agent_id = ?', id)
        store.run('delete from call_minute where agent_id = ?', id)
      } else if (c) store.run('delete from call where agent_id = ? and at >= ?', id, c.from)
      for (const [t, band, ms] of c?.calls ?? [])
        store.run('insert into call (agent_id, at, band, ms) values (?, ?, ?, ?)', id, t, BANDS[band], ms)
      if (r.x.first || c) callsMoved(store, id)
      writeTokens(store, id, r.x.f.tokens, r.x.first)
      if (r.did) {
        writeSteps(store, id, r.did, r.x.first ? 0 : at)
        writeTally(store, id, r.did, r.x.first ? 0 : at)
      } // what it did, step by step (detail.mjs), and what that comes to (tally.mjs)
    })
  }

  /**
   * what a session cost, in place of what was kept. work() → { cells: [[step, role, model, usd]], priced }, asked once
   * the old rows are gone: the rates it works out are read from them, and must not find this session's own
   */
  spent(id, work) {
    const { store } = this
    store.tx(() => {
      store.run('delete from spend where agent_id = ?', id)
      const { cells, priced } = work()
      for (const [step, role, model, usd] of cells)
        store.run(
          'insert into spend (agent_id, step, role, model, usd) values (?, ?, ?, ?, ?)',
          id,
          step,
          role,
          model,
          usd,
        )
      store.put('agent', { id, priced })
    })
  }

  /** the last minutes of a transcript being written · pace: its reader · usd(row): what a reply comes to */
  live(id, pace, usd, now) {
    this.store.tx(() => writeLive(this.store, id, pace, usd, now))
  }

  title(id, title) {
    this.store.put('agent', { id, title })
  }

  /** its steps are to be read again */
  again(id) {
    this.store.run('update agent set steps = null where id = ?', id)
  }

  /** what of a session and those it sent out was not read in full, and no longer can be */
  lost(sid) {
    this.store.run(
      'update agent set lost = 1, tallied = coalesce(tallied, 0) where steps is null and (id = ? or substr(id, 1, ?) = ?)',
      sid,
      sid.length + 1,
      `${sid}/`,
    )
  }

  /** one read for its tokens alone · tokens: its reader, or null where there was nothing to read */
  counted(id, tokens, now) {
    const { store } = this
    store.tx(() => {
      if (tokens) writeTokens(store, id, tokens, true, now)
      store.run('update agent set counted = coalesce(counted, 0) where id = ?', id)
    })
  }

  /** open: as openSessions gives it. Written only when it has moved */
  open(open) {
    const text = JSON.stringify(open?.sessions ?? {})
    if (this.#told === text) return
    writeSessions(this.store, open)
    this.#told = text
  }

  /** let go of the live records too old to be shown */
  trimLive(now) {
    trimLive(this.store, now)
  }

  /** old minutes of tokens become tens of minutes */
  fold(now) {
    foldTokens(this.store, now)
  }

  /** individual tool calls older than `days` become a count per minute; returns how many were let go */
  rollup(days = +(this.store.meta('rollup_days') ?? 90), now = Date.now()) {
    const { store } = this,
      before = now - days * 86400000
    return store.tx(() => {
      store.run(
        `insert into call_minute (agent_id, minute, band, n, ms) select agent_id, at / 60000, band, count(*), sum(ms) from call where at < ? group by 1, 2, 3
            on conflict (agent_id, minute, band) do update set n = n + excluded.n, ms = ms + excluded.ms`,
        before,
      )
      const gone = store.run('delete from call where at < ?', before).changes
      if (gone) callsMoved(store)
      return gone
    })
  }
}
