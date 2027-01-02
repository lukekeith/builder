import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Store } from '../core/store.mjs'
import { ownersOf } from '../web/owners.mjs'
import { OpenSessions } from './sessions.mjs'

test('the open sessions are told with whether they are at work, and nothing else of them', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-sessions-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const owners = ownersOf(new Store(':memory:')),
    open = (isAlive) => new OpenSessions(owners, { configDir: dir, isAlive }).now()
  assert.equal(open(), null)
  mkdirSync(join(dir, 'sessions'))
  const put = (pid, s) =>
    writeFileSync(
      join(dir, 'sessions', `${pid}.json`),
      typeof s === 'string' ? s : JSON.stringify({ pid, cwd: '/x', name: 'n', ...s }),
    )
  put(1, '{"half')
  put(2, { sessionId: 'old' }) // from a Claude Code that writes no status
  assert.equal(
    open(() => true),
    null,
  )
  put(3, { sessionId: 'a', status: 'busy', statusUpdatedAt: 5 })
  put(4, { sessionId: 'b', status: 'idle', statusUpdatedAt: 6 })
  put(5, { sessionId: 'c', status: 'busy', statusUpdatedAt: 7 }) // its process has died
  put(6, { sessionId: 'd', status: 'shell', statusUpdatedAt: 8 }) // its turn is over; a command it started still runs
  assert.deepEqual(
    open((pid) => pid !== 5),
    {
      sessions: { a: { busy: true, since: 5 }, b: { busy: false, since: 6 }, d: { busy: false, since: 8 } },
    },
  )
})

test('a session that waits for an answer says so', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-sessions-'))
  t.after(() => rmSync(dir, { recursive: true }))
  mkdirSync(join(dir, 'sessions'))
  for (const status of ['waiting', 'busy', 'idle', 'shell'])
    writeFileSync(
      join(dir, 'sessions', `${status}.json`),
      JSON.stringify({ pid: 1, sessionId: status, status, statusUpdatedAt: 5, waitingFor: 'a question' }),
    )
  const open = new OpenSessions(ownersOf(new Store(':memory:')), { configDir: dir, isAlive: () => true })
  assert.deepEqual(open.now().sessions, {
    waiting: { busy: true, since: 5, asks: true },
    busy: { busy: true, since: 5 },
    idle: { busy: false, since: 5 },
    shell: { busy: false, since: 5 },
  })
})
