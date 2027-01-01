import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { paceReader, paceView, STEP, POINTS } from './pace.mjs'
import { Transcripts } from './transcripts.mjs'
import { Store } from '../core/store.mjs'
import { ownersOf } from '../web/owners.mjs'

const NOW = Date.parse('2026-12-30T12:00:00.000Z'),
  S = 1000,
  at = (s) => new Date(NOW + s * S).toISOString()
const asked = (s) => JSON.stringify({ type: 'user', timestamp: at(s), message: { content: 'go' } })
const result = (s, id) =>
  JSON.stringify({ type: 'user', timestamp: at(s), message: { content: [{ type: 'tool_result', tool_use_id: id }] } })
const reply = (s, id, out, content = [{ type: 'text', text: 'x' }], stop = 'tool_use') =>
  JSON.stringify({
    type: 'assistant',
    timestamp: at(s),
    message: { id, model: 'm', stop_reason: stop, usage: { output_tokens: out }, content },
  })
const use = (id, name = 'Bash') => [{ type: 'tool_use', id, name }]
/** the figures of transcripts { id: lines }; on: the open sessions, and whether each is busy */
function figures(agents, on = null, now = NOW) {
  const db = new Store(':memory:'),
    { agents: owner } = ownersOf(db)
  try {
    for (const [id, ls] of Object.entries(agents)) {
      const r = paceReader()
      for (const l of ls) r.take(JSON.parse(l))
      owner.live(id, r, (row) => row[2] * 0.001, NOW)
    }
    if (on)
      owner.open({
        sessions: Object.fromEntries(Object.entries(on).map(([id, busy]) => [id, { busy, since: 0 }])),
      })
    owner.trimLive(now)
    return paceView(db, now)
  } finally {
    db.close()
  }
}
const last = (f, back = 0) =>
  Object.fromEntries(Object.entries(f.values).map(([k, v]) => [k, v.at(-1 - (back * S) / STEP)]))

test('a reply counts once however many lines it is on, for the minute after it lands', () => {
  const ls = [
      asked(-100),
      reply(-90, 'a', 600),
      reply(-30, 'b', 300),
      reply(-29, 'b', 300, use('t1')),
      reply(-20, 'c', 60, use('t2')),
    ],
    f = figures({ s: ls })
  assert.equal(f.values['tokens-rate'].length, POINTS)
  // forty seconds back only the first had landed
  assert.deepEqual([last(f)['tokens-rate'], last(f, 40)['tokens-rate'], last(f)['calls-rate']], [6, 10, 2])
  assert.equal(last(f)['spend-rate'], 108) // 360 tokens at five weights each, a tenth of a cent a weight, by the hour
  // a session taken up again starts with a copy of what it was
  assert.equal(last(figures({ s: ls, again: ls }))['tokens-rate'], 6)
})

test('at work from being asked to the end of its turn; the oldest step still open', () => {
  const done = [asked(-100), reply(-50, 'a', 1, undefined, 'end_turn')],
    on = [asked(-300), reply(-240, 'b', 1, use('t1')), reply(-120, 'c', 1, use('t2')), result(-60, 't2')],
    both = figures({ done, on })
  assert.deepEqual([last(both)['agents-now'], last(both, 60)['agents-now'], last(both)['longest-step']], [1, 2, 4])
  assert.deepEqual(
    ['agents-now', 'longest-step'].map((k) => last(figures({ on }, { on: false }))[k]),
    [0, 0],
  ) // its session is at rest: nothing is still going
  // at work, and has not written a line for twenty minutes
  assert.equal(last(figures({ on }, { on: true }, NOW + 20 * 60 * S))['longest-step'], 24)
  // no session answers for it: it is over
  assert.equal(last(figures({ on }, null, NOW + 20 * 60 * S))['longest-step'], 0)
  const asks = figures({ s: [asked(-300), reply(-240, 'b', 1, use('q', 'AskUserQuestion'))] }),
    sent = figures({ s: [asked(-300), reply(-240, 'b', 1, use('q', 'Agent'))] })
  assert.deepEqual(
    [last(asks)['agents-now'], last(asks)['longest-step'], last(sent)['agents-now'], last(sent)['longest-step']],
    [0, 0, 1, 0],
  )
})

test('a transcript is followed as it is written, half a line and all, and its rows are those of one whole read', () => {
  const dir = mkdtempSync(join(homedir(), '.builder-pace-')),
    now = Date.now(),
    t = (s) => new Date(now + s * S).toISOString(),
    grown = new Store(':memory:'),
    whole = new Store(':memory:'),
    reading = (db) => new Transcripts(ownersOf(db), { configDir: dir }),
    ofGrown = reading(grown),
    ofWhole = reading(whole)
  try {
    const p = join(dir, 'projects', '-home-me-shop'),
      file = join(p, 's.jsonl'),
      line = (s, type, message) => JSON.stringify({ type, cwd: '/home/me/shop', timestamp: t(s), message }) + '\n'
    mkdirSync(p, { recursive: true })
    const said = (s, id, content) =>
      line(s, 'assistant', { id, model: 'm', stop_reason: 'tool_use', usage: { output_tokens: 60 }, content })
    const text =
      line(-1000, 'user', { content: 'go' }) +
      said(
        -990,
        'a',
        use('x').map((c) => ({ ...c, input: { command: 'npm test' } })),
      ) +
      line(-20, 'user', { content: [{ type: 'tool_result', tool_use_id: 'x', is_error: true }] }) +
      said(-10, 'b', [{ type: 'thinking' }]) +
      said(-9, 'b', [{ type: 'tool_use', id: 'y', name: 'Read', input: { file_path: 'a.js' } }]) +
      said(-4, 'c', [{ type: 'tool_use', id: 'z', name: 'Read', input: { file_path: 'b.js' } }])
    for (let i = 0; i < text.length; i += 170) {
      appendFileSync(file, text.slice(i, i + 170))
      ofGrown.look(file, { now })
    }
    ofWhole.look(file, { now })
    for (const table of [
      'agent',
      'stretch',
      'call',
      'step',
      'tally',
      'touched',
      'asked',
      'live_reply',
      'live_turn',
      'live_step',
      'live_call',
      'live_agent',
    ]) {
      // a project's id is made at random
      const rows = (db) => db.all(`select * from ${table}`).map((r) => ({ ...r, project_id: null }))
      assert.deepEqual(rows(grown), rows(whole), table)
    }
    assert.equal(grown.all('select * from step').length, 3) // asked, the tests, and the two reads in a row as one
    assert.equal(paceView(grown, now).values['tokens-rate'].at(-1), 2)
    assert.equal(ofGrown.look(file, { now }), false) // nothing new: nothing read
  } finally {
    grown.close()
    whole.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
