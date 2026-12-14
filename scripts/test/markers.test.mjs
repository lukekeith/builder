import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listMarkers, listCapitals } from '../markers.mjs'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'markers-'))
  mkdirSync(join(root, 'skills', 'a'), { recursive: true })
  mkdirSync(join(root, 'skills', 'receiving-code-review'), { recursive: true })
  writeFileSync(join(root, 'skills', 'a', 'SKILL.md'), ['# A', '🔴 **Never** push', '```', '⛔ stop', '```', 'this MUST hold', ''].join('\n'))
  writeFileSync(join(root, 'skills', 'receiving-code-review', 'SKILL.md'), '**NEVER:** blindly agree\n')
  return root
}

test('listMarkers finds each glyph with its line and whether it sits in a code block', () => {
  const root = fixture()
  try {
    const m = listMarkers(root)
    assert.deepEqual(m.map((x) => [x.file, x.line, x.glyph, x.inCodeBlock]), [
      ['skills/a/SKILL.md', 2, '🔴', false],
      ['skills/a/SKILL.md', 4, '⛔', true],
    ])
    assert.equal(m[0].text, '🔴 **Never** push')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('listCapitals finds whole-word capitals and skips receiving-code-review', () => {
  const root = fixture()
  try {
    const c = listCapitals(root)
    assert.equal(c.length, 1)
    assert.deepEqual([c[0].file, c[0].line, c[0].word, c[0].text], ['skills/a/SKILL.md', 6, 'MUST', 'this MUST hold'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
