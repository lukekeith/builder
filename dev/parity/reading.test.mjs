import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { machine } from './machine.mjs'
import { tablesOf, unlike } from './reading.mjs'
import { T0, PROJECTS } from './serve.mjs'
import { roomsFor } from './trees.mjs'

const made = (sessions) => {
  const folder = mkdtempSync(join(tmpdir(), 'parity-machine-')),
    m = machine(folder, sessions)
  /** every file of it: path → [text, time of writing] */
  const files = () =>
    Object.fromEntries(
      readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => join(d.parentPath, d.name))
        .sort()
        .map((f) => [relative(folder, f), [readFileSync(f, 'utf8'), statSync(f).mtimeMs]]),
    )
  return { folder, m, files, gone: () => rmSync(folder, { recursive: true, force: true }) }
}
const transcripts = (files) => Object.keys(files).filter((f) => f.endsWith('.jsonl') && f.startsWith('config'))
const archive = (files) =>
  Object.entries(files)
    .find(([f]) => f.endsWith('archive.jsonl'))[1][0]
    .trim()
    .split('\n')

test('two readings are compared row by row, all but when the first was', () => {
  const a = {
    meta: [
      { key: 'first_read', value: '1' },
      { key: 'schema', value: '12' },
    ],
    call: [{ at: 1 }, { at: 2 }],
  }
  assert.deepEqual(unlike(a, { meta: [{ key: 'schema', value: '12' }], call: a.call }), [])
  assert.deepEqual(
    unlike(a, { ...a, call: [{ at: 2 }, { at: 1 }] }).map(([t]) => t),
    ['call'],
  )
})
test('a difference names the first row that differs, and a table only one side has differs', () => {
  assert.deepEqual(unlike({ call: [{ at: 1 }, { at: 2 }] }, { call: [{ at: 1 }, { at: 3 }], tally: [] }), [
    ['call', { row: 1, was: { at: 2 }, is: { at: 3 } }],
    ['tally', { row: 0, was: undefined, is: undefined }],
  ])
})
test('the tables of a database are its rows, in the order the table gives them', () => {
  const folder = mkdtempSync(join(tmpdir(), 'parity-tables-')),
    file = join(folder, 'a.db'),
    db = new DatabaseSync(file)
  db.exec('create table b (n integer); create table a (n integer); insert into b values (2), (1)')
  db.close()
  assert.deepEqual(tablesOf(file), { a: [], b: [{ n: 2 }, { n: 1 }] })
  rmSync(folder, { recursive: true, force: true })
})
test('a machine holds the invented projects, its files timed from T0', () => {
  const a = made()
  assert.deepEqual(a.m.names, PROJECTS)
  // none after T0, and none so old that a first reading leaves it
  for (const [f, [, at]] of Object.entries(a.files())) assert.ok(at <= T0 && at > T0 - 35 * 86400000, f)
  assert.ok(transcripts(a.files()).some((f) => f.includes('/subagents/')))
  assert.ok(transcripts(a.files()).some((f) => f.includes('-shop-fleet-')))
  a.gone()
})
test('a machine made twice in one place is the same to the byte and the time', () => {
  const a = made(),
    first = a.files()
  machine(a.folder)
  assert.deepEqual(a.files(), first)
  a.gone()
})
test('more sessions are more transcripts', () => {
  const few = made(),
    many = made(20)
  assert.equal(transcripts(many.files()).length - transcripts(few.files()).length, 14)
  few.gone()
  many.gone()
})
test("growing adds to a person's and a fleet's transcript, adds a new one, and lands a feature", () => {
  const a = made(),
    was = a.files()
  a.m.grow()
  const is = a.files(),
    grown = transcripts(was).filter((f) => is[f][0].length > was[f][0].length)
  assert.ok(grown.some((f) => f.includes('-fleet-')))
  assert.ok(grown.some((f) => !f.includes('-fleet-')))
  for (const f of grown) assert.ok(is[f][0].startsWith(was[f][0]) && is[f][1] > was[f][1], f)
  assert.equal(transcripts(is).length, transcripts(was).length + 1)
  assert.equal(archive(is).length, archive(was).length + 1)
  a.gone()
})
test('the records of a reading never lie inside a worktree, where every path would name the wrong project', () => {
  assert.equal(roomsFor('/src/builder', 'reading'), join('/src/builder', '.builder', 'parity'))
  for (const repo of ['/src/builder.fleet/x', '/src/builder/.claude/worktrees/x', '/src/builder/.worktrees/x']) {
    assert.doesNotMatch(roomsFor(repo, 'reading'), /\.fleet\/|worktrees|-fleet-/)
    assert.equal(roomsFor(repo, 'tests'), join(repo, '.builder', 'parity'))
  }
})
