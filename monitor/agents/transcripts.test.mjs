import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, renameSync } from 'node:fs'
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

/** a reader started while there is no projects/ folder; make() puts the folder there, its transcripts already in it */
const beforeItsFolder = () => {
  const m = machine(),
    o = ownersOf(new Store(':memory:')),
    root = join(m.config, 'projects'),
    away = join(m.config, 'away')
  renameSync(root, away)
  const t = new Transcripts(o, { configDir: m.config })
  t.start(() => {})
  return { m, o, t, make: () => renameSync(away, root) }
}
const callsOf = (o) => o.store.get("select count(*) n from call where agent_id = 'aaaa0000-1'").n
/** wait for it, up to ms; true if it came */
const within = async (ms, said) => {
  for (const end = Date.now() + ms; Date.now() < end && !said();) await new Promise((r) => setTimeout(r, 20))
  return said()
}

test('a transcript is read as it grows when projects/ is made after the start', async () => {
  const { m, o, t, make } = beforeItsFolder()
  try {
    await new Promise((r) => setTimeout(r, 300))
    make()
    assert.ok(await within(5000, () => callsOf(o) > 0), 'what was in the folder when it was made is read')
    const had = callsOf(o)
    appendFileSync(join(m.sess, 'aaaa0000-1.jsonl'), line(50, m.proj))
    assert.ok(await within(5000, () => callsOf(o) > had), 'and what is added to it after')
  } finally {
    t.stop()
  }
})

test('a reader stopped before projects/ is made does not go on trying to watch it', async () => {
  const { o, t, make } = beforeItsFolder()
  t.stop()
  make()
  await new Promise((r) => setTimeout(r, 1800))
  assert.equal(callsOf(o), 0)
  assert.ok(!process.getActiveResourcesInfo().some((r) => /FSEvent/i.test(r)))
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
