import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { RULES } from './rules.mjs'

const APP = join(import.meta.dirname, '..', 'app')
const FILES = Object.fromEntries(
  readdirSync(APP, { recursive: true })
    .filter((f) => /\.(js|css|html|mjs)$/.test(f))
    .map((f) => [f, readFileSync(join(APP, f), 'utf8')]),
)

test('each rule catches a planted break', () => {
  for (const r of RULES) assert.notEqual(r.check(r.broken).length, 0, r.name)
})
for (const r of RULES) test(r.name, () => assert.deepEqual(r.check(FILES), [], r.why))
