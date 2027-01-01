import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { Projects } from '../projects/index.mjs'
import { readTranscripts } from './transcripts.mjs'
import { tallyOf, keep } from './tally.mjs'

const T = 600000 * 100
test('steps, failures, test runs, lines and files by ten minutes', () => {
  const t = tallyOf({
    items: [
      { at: T, kind: 'ask', text: 'go' },
      { at: T + 1, kind: 'say', text: 'ok' },
      { at: T + 2, kind: 'read', files: ['a.js'] },
      { at: T + 3, kind: 'edit', file: 'a.js', added: 5 },
      { at: T + 4, kind: 'edit', file: 'a.js', added: 2 },
      { at: T + 5, kind: 'edit', file: 'b.js', added: 9, failed: true },
      { at: T + 6, kind: 'tests', failed: true },
      { at: T + 600000, kind: 'shell', files: [{ file: 'c.js', added: 1 }] },
    ],
  })
  assert.deepEqual(t, {
    cells: [
      [100, 5, 2, 1, 7],
      [101, 1, 0, 0, 1],
    ],
    touched: [
      [100, 'a.js'],
      [101, 'c.js'],
    ],
    asked: [T],
  })
})

test('every transcript is read in full once, and what was read outlasts it', () => {
  const dir = mkdtempSync(join(homedir(), '.builder-keep-')),
    db = new Store(':memory:'),
    projects = new Projects(db),
    p = join(dir, 'projects', '-home-me-shop'),
    now = Date.now(),
    at = now - 5 * 86400000
  try {
    mkdirSync(p, { recursive: true })
    const line = (o) => JSON.stringify({ cwd: '/home/me/shop', timestamp: new Date(at).toISOString(), ...o }) + '\n'
    for (const id of ['s', 'gone']) {
      writeFileSync(
        join(p, `${id}.jsonl`),
        line({ type: 'user', message: { content: 'go' } }) +
          line({
            type: 'assistant',
            message: {
              id: 'a',
              model: 'm',
              usage: { output_tokens: 10 },
              content: [{ type: 'tool_use', id: 'x', name: 'Bash', input: { command: 'npm test' } }],
            },
          }) +
          line({ type: 'cost-state', modelUsage: { m: { costUSD: 2 } } }),
      )
      utimesSync(join(p, `${id}.jsonl`), at / 1000, at / 1000)
    }
    readTranscripts(db, projects, dir, { now })
    assert.deepEqual(
      db.all('select steps from agent').map((r) => r.steps),
      [null, null],
    ) // a first reading is only of when they were at work
    rmSync(join(p, 'gone.jsonl'))
    assert.equal(keep(db, projects, { ms: 5000 }), 0)
    const rows = () => [
      db.all('select id, steps, tallied, lost from agent order by id'),
      db.all('select steps, tests from tally'),
      db.all('select usd from spend'),
      db.get('select count(*) n from step').n,
    ]
    const want = [
      [
        { id: 'gone', steps: null, tallied: 0, lost: 1 },
        { id: 's', steps: 2, tallied: 1, lost: null },
      ],
      [{ steps: 1, tests: 1 }],
      [{ usd: 2 }],
      2,
    ]
    assert.deepEqual(rows(), want)
    rmSync(join(p, 's.jsonl'))
    db.meta('steps', 4) // deleted, and then the monitor learns a new way to read steps
    readTranscripts(db, projects, dir, { now })
    keep(db, projects, { ms: 5000 })
    assert.deepEqual(rows(), want)
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
