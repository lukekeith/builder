// What is happening this minute, for the real-time KPIs. The transcript reader puts the last minutes of every
// transcript being written into the live_ tables as it reads them; the figures are worked out from those tables alone.
// Only times, ids and token counts are kept, and only for as long as they can be shown. What writes is the owner's
// alone to call (index.mjs).
//
//   paceReader()                    a transcript, given a line at a time → what it did and when
//   writeLive(db, id, r, usd, now)  keep the last minutes of it · writeSessions(db, open) which sessions are at work
//   paceView(db, now) { now, step, end, values: { id: [value, …] } } — a value every `step` ms, the last at `end`
//
//   agents-now sessions and agents at work: from what they were asked to the end of their turn, less the time a
//   question
//                  of theirs waits on a person; one waiting on an agent it sent out is still at work
//   calls-rate     tool calls made in the minute before
//   tokens-rate    output tokens of the replies that landed in the minute before, over 60. A reply's tokens are written
//                  down once, when it is whole, so this moves as replies land
//   spend-rate what those replies come to in dollars, times 60: an estimate at the rates of ratesFor, and unlike the
//                  Spend KPI it has the sessions at the keyboard in it
//   longest-step minutes the oldest tool call still without a result has been going. One that waits on a person or on
//   an
//                  agent it sent out is not a step: that agent's own steps are
import { weigh } from './spend.mjs'
import { MINUTE } from '../../app/schema/units.js'

export const STEP = 2000,
  POINTS = 184 // six minutes, and a little for the chart to be behind by
const KEEP = STEP * POINTS + 2 * MINUTE + 3 * MINUTE // and what the agents at work wrote in ten minutes (tokens.mjs)
const FRESH = 60 * MINUTE,
  // what a transcript has open is kept this long · one no open session answers for is over after this
  QUIET = 10 * MINUTE
const APART = new Set(['Agent', 'Task']),
  ASKS = new Set(['AskUserQuestion', 'ExitPlanMode'])

export function paceReader() {
  const seen = new Set(),
    s = { replies: [], calls: [], spans: [], open: new Map(), from: null, last: null }
  const rest = (at) => {
    if (s.from != null) s.spans.push([s.from, at])
    s.from = null
    s.open.clear()
  }
  s.take = (o) => {
    const at = Date.parse(o.timestamp),
      m = o.message
    if (!Number.isFinite(at) || !(o.type === 'user' || o.type === 'assistant' || o.type === 'system')) return
    if (o.type === 'system') {
      if (o.subtype === 'turn_duration') {
        s.last = at
        rest(at)
      }
      return
    }
    s.last = at
    if (o.type === 'user') {
      if (o.isMeta) return
      const parts = Array.isArray(m?.content) ? m.content : [{ type: 'text', text: m?.content }]
      for (const c of parts) if (c.type === 'tool_result') s.open.delete(c.tool_use_id)
      if (parts.some((c) => c.type === 'text' && /^\[Request interrupted/.test(c.text ?? ''))) return rest(at)
      s.from ??= at
      return
    }
    if (m?.usage && m.model && !seen.has(m.id ?? at)) {
      seen.add(m.id ?? at)
      s.replies.push({
        at,
        id: m.id ?? `${at}`,
        out: m.usage.output_tokens ?? 0,
        row: [at, m.model, weigh(m.usage), m.usage.cache_read_input_tokens ?? 0],
      })
    }
    s.from ??= at
    let asks = false
    for (const c of Array.isArray(m?.content) ? m.content : [])
      if (c.type === 'tool_use') {
        s.calls.push(at)
        if (ASKS.has(c.name)) asks = true
        else if (!APART.has(c.name)) s.open.set(c.id, at)
      }
    // its turn is over, or it is a person's: their answer starts it again
    if (asks || m?.stop_reason === 'end_turn') rest(at)
  }
  s.trim = (before) => {
    s.replies = s.replies.filter((r) => r.at > before)
    s.calls = s.calls.filter((t) => t > before)
    s.spans = s.spans.filter((x) => x[1] > before)
  }
  return s
}

/** usd(row): what a reply comes to in dollars */
export function writeLive(db, id, r, usd, now) {
  r.trim(now - KEEP)
  db.run('delete from live_reply where agent_id = ?', id)
  db.run('delete from live_call where agent_id = ?', id)
  db.run('delete from live_turn where agent_id = ?', id)
  db.run('delete from live_step where agent_id = ?', id)
  if (r.last == null || now - r.last > FRESH) {
    db.run('delete from live_agent where id = ?', id)
    return
  }
  for (const x of r.replies)
    db.run('insert or replace into live_reply values (?, ?, ?, ?, ?)', id, x.id, x.at, x.out, usd(x.row))
  for (const at of r.calls)
    db.run('insert into live_call values (?, ?, 1) on conflict (agent_id, at) do update set n = n + 1', id, at)
  for (const [a, b] of r.spans) db.run('insert or replace into live_turn values (?, ?, ?)', id, a, b)
  if (r.from != null) db.run('insert or replace into live_turn values (?, ?, null)', id, r.from)
  for (const [use, at] of r.open) db.run('insert or replace into live_step values (?, ?, ?)', id, use, at)
  db.run('insert or replace into live_agent values (?, ?, ?)', id, id.split('/')[0], r.last)
}
/** open: as openSessions gives it, or null where Claude Code keeps no such record */
export function writeSessions(db, open) {
  db.tx(() => {
    db.run('delete from live_session')
    for (const [id, s] of Object.entries(open?.sessions ?? {}))
      db.run('insert into live_session values (?, ?, ?)', id, s.busy ? 1 : 0, Math.round(s.since))
  })
}
/** what is too old to be shown is let go of */
export function trimLive(db, now = Date.now()) {
  db.run('delete from live_reply where at < ?', now - KEEP)
  db.run('delete from live_call where at < ?', now - KEEP)
  db.run('delete from live_turn where b < ?', now - KEEP)
  const gone = db.all(
    'select id from live_agent where heard < ? and session not in (select id from live_session where busy = 1)',
    now - FRESH,
  )
  for (const { id } of gone) {
    db.run('delete from live_turn where agent_id = ?', id)
    db.run('delete from live_step where agent_id = ?', id)
    db.run('delete from live_agent where id = ?', id)
  }
}

/**
 * (agent id) => is it at work? Its session says it is, or none answers for it (a headless run, or one that ended
 * without a word) and it was heard from just now
 */
export function aliveOf(db, now, agents = new Map(db.all('select * from live_agent').map((a) => [a.id, a]))) {
  const on = new Map(db.all('select id, busy from live_session').map((s) => [s.id, !!s.busy])),
    heard = new Map()
  for (const a of agents.values()) heard.set(a.session, Math.max(heard.get(a.session) ?? 0, a.heard))
  return (id) => {
    const s = agents.get(id)?.session
    return on.has(s) ? on.get(s) : now - (heard.get(s) ?? 0) < QUIET
  }
}

export function paceView(db, now = Date.now()) {
  const end = Math.floor(now / STEP) * STEP
  const agents = new Map(db.all('select * from live_agent').map((a) => [a.id, a])),
    alive = aliveOf(db, now, agents)
  // a session taken up again starts with a copy of what it was
  const said = db.all('select max(at) at, max(out) out, max(usd) usd from live_reply group by id')
  const calls = db.all('select at, n from live_call'),
    turns = db
      .all('select agent_id id, a, b from live_turn')
      .map((t) => [t.a, t.b ?? (alive(t.id) ? Infinity : (agents.get(t.id)?.heard ?? t.a))])
  const open = db
    .all('select agent_id id, min(at) at from live_step group by 1')
    .filter((s) => alive(s.id))
    .map((s) => s.at)
  const values = { 'agents-now': [], 'calls-rate': [], 'tokens-rate': [], 'spend-rate': [], 'longest-step': [] },
    sum = (xs, k) => xs.reduce((n, x) => n + x[k], 0)
  for (let i = POINTS - 1; i >= 0; i--) {
    const t = end - i * STEP,
      minute = (x) => x.at > t - MINUTE && x.at <= t,
      of = said.filter(minute),
      old = open.filter((at) => at <= t)
    values['agents-now'].push(turns.filter(([a, b]) => a <= t && b > t).length)
    values['calls-rate'].push(sum(calls.filter(minute), 'n'))
    values['tokens-rate'].push(Math.round(sum(of, 'out') / 6) / 10)
    values['spend-rate'].push(Math.round(sum(of, 'usd') * 6000) / 100)
    values['longest-step'].push(old.length ? Math.round((t - Math.min(...old)) / 600) / 100 : 0)
  }
  return { now, step: STEP, end, values }
}
