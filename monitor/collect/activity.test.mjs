import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BANDS, band, roleOf, readTranscript, collect, readStops } from './activity.mjs'

const line = (ts, content) =>
  JSON.stringify({ type: 'assistant', timestamp: ts, message: { model: 'claude-opus-5-6', content } })
const use = (name, input = {}, id) => ({ type: 'tool_use', name, input, id })
const done = (ts, id) =>
  JSON.stringify({
    type: 'user',
    timestamp: ts,
    message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'secret output' }] },
  })

test('bands are fixed and in order', () =>
  assert.deepEqual(BANDS, ['read', 'edit', 'shell', 'tests', 'dispatch', 'think']))

test('band classifies a tool call', () => {
  assert.equal(band('Read'), 0)
  assert.equal(band('Write'), 1)
  assert.equal(band('Bash', { command: 'ls' }), 2)
  assert.equal(band('Bash', { command: 'cd web && npx vitest run' }), 3)
  assert.equal(band('Agent'), 4)
  assert.equal(band('ToolSearch'), null)
})

test('roleOf reads role and task from the meta file', () => {
  assert.deepEqual(roleOf({ agentType: 'builder:reviewer', description: 'Review Task 3 (spec + quality)' }), {
    role: 'review',
    task: 'T3',
  })
  assert.deepEqual(roleOf({ agentType: 'general-purpose', description: 'Audit spec: web' }), {
    role: 'audit',
    task: null,
  })
  assert.deepEqual(
    roleOf({ agentType: 'builder:implementer-skills', description: 'Implement Task 2: Change the setting' }),
    { role: 'implement', task: 'T2' },
  )
  assert.deepEqual(roleOf(undefined), { role: 'other', task: null })
})

test('readTranscript keeps times, bands and how long each call ran, skips bad lines', () => {
  const text = [
    line('2026-12-26T04:00:00.000Z', [use('Read', {}, 'a')]),
    done('2026-12-26T04:00:02.000Z', 'a'),
    'not json',
    line('2026-12-26T04:00:05.000Z', [{ type: 'thinking', thinking: 'secret' }, use('Bash', { command: 'npm test' })]),
  ].join('\n')
  const r = readTranscript(text)
  // thinking runs from the line before it: the 3 s since the Read came back
  assert.deepEqual(r.ev, [0, 0, 2, 2, 5, 3, 5, 3, 0])
  assert.equal(r.b - r.a, 5000)
  assert.equal(r.model, 'opus-5-6')
  assert.equal(readTranscript('not json\n'), null)
})

test('collect assigns transcripts to the run they overlap, subagents under their run', () => {
  const cfg = mkdtempSync(join(tmpdir(), 'act-')),
    dir = join(cfg, 'projects', '-p-my-app-fleet-feat-a')
  mkdirSync(join(dir, 'abc', 'subagents'), { recursive: true })
  writeFileSync(
    join(dir, 'abc.jsonl'),
    line('2026-12-26T04:00:10.000Z', [use('Agent')]) +
      '\n' +
      line('2026-12-26T04:09:00.000Z', [use('Bash', { command: 'git status' })]),
  )
  writeFileSync(
    join(dir, 'abc', 'subagents', 'agent-x1.jsonl'),
    line('2026-12-26T04:01:00.000Z', [use('Edit')]) + '\n' + line('2026-12-26T04:02:00.000Z', [use('Read')]),
  )
  const t = (s) => Date.parse(`2026-12-26T${s}Z`)
  const sessions = [
    { features: [] },
    { features: [{ name: 'feat-a', runs: [{ n: 2, lane: 'build', a: t('04:00:00'), b: t('04:10:00') }] }] },
  ]
  const out = collect('/p/my.app', sessions, cfg)
  assert.deepEqual(Object.keys(out), ['1'])
  const [orch, sub] = out[1]
  assert.equal(orch.role, 'orchestrator')
  assert.equal(orch.what, 'build run #2')
  assert.equal(orch.feature, 'feat-a')
  assert.equal(orch.parent, null)
  assert.equal(sub.role, 'other')
  assert.equal(sub.parent, orch.id)
  assert.deepEqual(sub.ev, [0, 1, 0, 60, 0, 0])
  assert.ok(!JSON.stringify(out).includes('git status'))
  assert.ok(!JSON.stringify(readTranscript(done('2026-12-26T04:00:02.000Z', 'a'))).includes('secret'))
})

test('readStops takes each park or failure the fleet logged: when, which feature, and why', () => {
  const out = [
    '[fleet] something else',
    '',
    '[2026-10-27 17:23Z] ⛔ feat-a parked',
    '  why:    the cover screen is not built yet [F1]',
    '  next:   build it, then /builder:agent',
    '  choices:',
    '    1. See it',
    '',
    '- feat-a parked; uncommitted changes are in a stash',
    '[2026-10-27 18:09Z] ⛔ feat-b failed',
    '  why:    no progress in 3 runs',
    '',
  ].join('\n')
  assert.deepEqual(readStops(out), [
    {
      feature: 'feat-a',
      at: Date.parse('2026-10-27T17:23:00Z'),
      status: 'parked',
      why: 'the cover screen is not built yet [F1]',
      next: 'build it, then /builder:agent',
    },
    {
      feature: 'feat-b',
      at: Date.parse('2026-10-27T18:09:00Z'),
      status: 'failed',
      why: 'no progress in 3 runs',
      next: null,
    },
  ])
  assert.deepEqual(readStops(''), [])
})
