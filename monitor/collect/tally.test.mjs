import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { open } from '../store.mjs'
import { tallyOf, backfill } from './tally.mjs'

const T = 600000 * 100
test('steps, failures, test runs, lines and files by ten minutes', () => {
  const t = tallyOf({ items: [
    { at: T, kind: 'ask', text: 'go' }, { at: T + 1, kind: 'say', text: 'ok' }, { at: T + 2, kind: 'read', files: ['a.js'] },
    { at: T + 3, kind: 'edit', file: 'a.js', added: 5 }, { at: T + 4, kind: 'edit', file: 'a.js', added: 2 }, { at: T + 5, kind: 'edit', file: 'b.js', added: 9, failed: true },
    { at: T + 6, kind: 'tests', failed: true }, { at: T + 600000, kind: 'shell', files: [{ file: 'c.js', added: 1 }] },
  ] })
  assert.deepEqual(t, { cells: [[100, 5, 2, 1, 7], [101, 1, 0, 0, 1]], touched: [[100, 'a.js'], [101, 'c.js']], asked: [T] })
})

test('transcripts read before there were tallies are counted, once; one that is gone is not looked for again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tally-')), db = open(':memory:'), file = join(dir, 's.jsonl')
  try {
    writeFileSync(file, JSON.stringify({ type: 'assistant', timestamp: new Date(T).toISOString(), message: { content: [{ type: 'tool_use', id: 'x', name: 'Bash', input: { command: 'npm test' } }] } }) + '\n')
    db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
    for (const id of ['s', 'gone']) db.put('agent', { id, project_id: 'p', kind: 'session', a: T, b: T })
    db.run("insert into source_pos (path, sig) values (?, 'x')", file)
    assert.equal(backfill(db, { ms: 5000 }), 0)
    assert.deepEqual(db.all('select steps, tests from tally'), [{ steps: 1, tests: 1 }])
    assert.deepEqual(db.all('select tallied from agent order by id').map((r) => r.tallied), [0, 1])
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }) }
})
