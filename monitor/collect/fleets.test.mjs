import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fleetRuns, fleetRoots, readFeatures, openRun } from './fleets.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  at = (min) => new Date(T0 + min * 60000).toISOString()
const run = (a, b) => ({ start: at(a), end: at(b) })

test('runs with no gap over twenty minutes are one fleet run, whichever feature they are of', () => {
  const { runs, untimed } = fleetRuns([
    { feature: 'one', timing: [run(0, 10), run(25, 40)] },
    { feature: 'two', timing: [run(5, 30)] },
    { feature: 'three', timing: [run(100, 120)] },
  ])
  assert.equal(untimed, 0)
  assert.deepEqual(runs, [
    { a: T0, b: T0 + 40 * 60000, feats: ['one', 'two'] },
    { a: T0 + 100 * 60000, b: T0 + 120 * 60000, feats: ['three'] },
  ])
})

test('a feature with no timed run is counted, and a run without an end is left out', () => {
  const { runs, untimed } = fleetRuns([
    { feature: 'old' },
    { feature: 'half', timing: [{ start: at(0) }] },
    { feature: 'ok', timing: [run(0, 5)] },
  ])
  assert.equal(untimed, 2)
  assert.deepEqual(
    runs.map((r) => r.feats),
    [['ok']],
  )
})

test('projects are found beside the ones already known, and their in-flight features are read with the landed ones', () => {
  const www = mkdtempSync(join(tmpdir(), 'fleets-'))
  for (const p of ['seen', 'beside']) mkdirSync(join(www, p, '.builder', 'fleet'), { recursive: true })
  mkdirSync(join(www, 'plain'))
  writeFileSync(
    join(www, 'seen', '.builder', 'fleet', 'archive.jsonl'),
    JSON.stringify({ feature: 'landed', timing: [run(0, 5)] }) + '\n',
  )
  writeFileSync(
    join(www, 'seen', '.builder', 'fleet', 'fleet.json'),
    JSON.stringify({ features: { flying: { timing: [run(6, 9)] } } }),
  )
  writeFileSync(join(www, 'beside', '.builder', 'fleet', 'archive.jsonl'), '')
  assert.deepEqual(fleetRoots([join(www, 'seen')]), [join(www, 'beside'), join(www, 'seen')])
  assert.deepEqual(
    readFeatures(join(www, 'seen')).map((f) => f.feature),
    ['landed', 'flying'],
  )
  assert.deepEqual(readFeatures(join(www, 'beside')), [])
})

test('a project whose first fleet has landed nothing yet is found by its features in flight', () => {
  const www = mkdtempSync(join(tmpdir(), 'fleets-')),
    d = join(www, 'fresh', '.builder', 'fleet')
  mkdirSync(d, { recursive: true })
  assert.deepEqual(fleetRoots([join(www, 'fresh')]), []) // a folder with neither file is not a fleet's
  writeFileSync(join(d, 'fleet.json'), JSON.stringify({ features: { cart: { status: 'building' } } }))
  assert.deepEqual(fleetRoots([join(www, 'fresh')]), [join(www, 'fresh')])
})

test('a run going now is an open run to now; one that has ended, or whose process is gone, is not', () => {
  const now = T0 + 60 * 60000,
    f = { status: 'building', runStartedAt: at(30), pgid: 7, timing: [run(0, 20)] }
  assert.deepEqual(
    openRun(f, now, () => true),
    { n: 2, lane: 'build', start: at(30), end: at(60), open: true },
  )
  assert.equal(
    openRun(f, now, () => false),
    null,
  )
  assert.equal(
    openRun({ ...f, status: 'parked' }, now, () => true),
    null,
  )
  assert.equal(
    openRun({ ...f, timing: [run(0, 20), run(30, 40)] }, now, () => true),
    null,
  )
  const { runs } = fleetRuns([{ feature: 'one', timing: [run(0, 20), openRun(f, now, () => true)] }])
  assert.deepEqual(runs, [{ a: T0, b: now, feats: ['one'], open: true }])
})
