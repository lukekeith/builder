import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readWork, projectOf, BIN } from './work.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  at = (s) => new Date(T0 + s * 1000).toISOString()
const use = (n) => Array.from({ length: n }, (_, i) => ({ type: 'tool_use', id: 't' + i, name: 'Read', input: {} }))
const line = (s, o) => JSON.stringify({ cwd: '/Users/x/www/app', entrypoint: 'cli', ...o, timestamp: at(s) })
const buf = (...lines) => Buffer.from(lines.join('\n') + '\n')

test('a transcript is one stretch while its lines keep coming, with its tool calls counted per half minute', () => {
  const t = readWork(
    buf(
      line(0, { type: 'user', message: { content: 'hi' } }),
      line(5, { type: 'assistant', message: { model: 'claude-opus-5-6', content: use(2) } }),
      line(20, { type: 'assistant', message: { content: use(1) } }),
      line(70, { type: 'assistant', message: { content: use(3) } }),
    ),
  )
  assert.equal(t.stretches.length, 1)
  const s = t.stretches[0]
  assert.deepEqual([s.a, s.b, s.n], [T0, T0 + 70000, 6])
  assert.deepEqual(s.bins, [0, 3, Math.floor(70000 / BIN), 3])
  assert.deepEqual([t.cwd, t.entry, t.model], ['/Users/x/www/app', 'cli', 'opus-5-6'])
})

test('more than ten quiet minutes ends a stretch; the next line starts another', () => {
  const t = readWork(
    buf(
      line(0, { type: 'assistant', message: { content: use(1) } }),
      line(60, { type: 'user' }),
      line(60 + 601, { type: 'assistant', message: { content: use(4) } }),
    ),
  )
  assert.deepEqual(
    t.stretches.map((s) => [s.a - T0, s.b - T0, s.n]),
    [
      [0, 60000, 1],
      [661000, 661000, 4],
    ],
  )
  assert.deepEqual(t.stretches[1].bins, [0, 4])
})

test('text that only mentions a tool call is not counted, and a line with no time is passed over', () => {
  const t = readWork(
    buf(
      line(0, { type: 'user', message: { content: 'the docs say {"type":"tool_use"} goes here' } }),
      '{"type":"summary"}',
      'not json at all',
    ),
  )
  assert.equal(t.stretches.length, 1)
  assert.equal(t.stretches[0].n, 0)
  assert.deepEqual(readWork(Buffer.from('')).stretches, [])
})

test('a session is filed under the project it ran in, and under its feature in a worktree', () => {
  assert.deepEqual(projectOf('/Users/x/www/shop'), { project: 'shop', feature: null })
  assert.deepEqual(projectOf('/Users/x/www/shop.fleet/cart-totals'), { project: 'shop', feature: 'cart-totals' })
  assert.deepEqual(projectOf('/Users/x/www/blog/.worktrees/chat/src'), { project: 'blog', feature: 'chat' })
  assert.deepEqual(projectOf('/Users/x/www/docs-site/.claude/worktrees/admin-roles'), {
    project: 'docs-site',
    feature: 'admin-roles',
  })
  assert.deepEqual(projectOf(null), { project: 'unknown', feature: null })
})

test('a session is named by the title Claude Code gave it: the latest one, escapes and all', async () => {
  const { titleOf } = await import('./work.mjs')
  assert.equal(
    titleOf(
      Buffer.from(
        '{"type":"ai-title","aiTitle":"First"}\n{"x":1}\n{"type":"ai-title","aiTitle":"Cart \\"totals\\" page"}\n',
      ),
    ),
    'Cart "totals" page',
  )
  assert.equal(titleOf(Buffer.from('{"type":"summary","summary":"An older one"}\n')), 'An older one')
  assert.equal(titleOf(Buffer.from('{"type":"user"}\n')), null)
})
