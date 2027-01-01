import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { ownersOf } from '../web/owners.mjs'
import { NOW, line, machine } from '../testing.mjs'
import { Transcripts } from './transcripts.mjs'

test('a reader that is stopped reads no more, and stopping is safe at any time', async () => {
  const m = machine(),
    o = ownersOf(new Store(':memory:')),
    t = new Transcripts(o, { configDir: m.config })
  t.stop()
  t.read(NOW)
  t.start(() => {})
  appendFileSync(join(m.sess, 'aaaa0000-1.jsonl'), line(50, m.proj))
  t.stop()
  const seq = o.store.lastSeq()
  await new Promise((r) => setTimeout(r, 900))
  assert.equal(o.store.lastSeq(), seq)
})

test('a session opened in detail is read then, and one whose transcript is gone is said to be', () => {
  const m = machine(),
    o = ownersOf(new Store(':memory:')),
    t = new Transcripts(o, { configDir: m.config })
  t.read(NOW)
  o.store.run('delete from call')
  assert.equal(t.detail('aaaa0000-1', NOW), true)
  assert.equal(o.store.get("select count(*) n from call where agent_id = 'aaaa0000-1'").n, 3)
  assert.equal(t.detail('nobody', NOW), false)
})
