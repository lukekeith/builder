import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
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

test('listCapitals finds STOP as emphasis', () => {
  const root = fixture()
  try {
    writeFileSync(join(root, 'skills', 'a', 'REF.md'), 'Then STOP — no recon\nstop here, STOPPED is not the word\n')
    const c = listCapitals(root).filter((x) => x.file === 'skills/a/REF.md')
    assert.deepEqual(c.map((x) => [x.line, x.word]), [[1, 'STOP']])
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

// ── The cap: emphasis markers don't creep back (docs/specs/2026-12-14-plain-rules-design.md §A) ──

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SPEC = 'docs/specs/2026-12-14-plain-rules-design.md'
const KEEP_RULE = `A 🔴/⛔ stays only on a line that protects a human gate, an irreversible or outward action, or the record's integrity — anything else is a plain sentence saying when the rule applies and why (${SPEC} §A).`

// The inventory's keep (42) + printed (10) + deferred (1) rows: docs/plans/2026-12-14-plain-rules-inventory.md.
const KEEP_MARKERS = 53

// Capitals that are not emphasis: a severity label, and the deferred SPEC-template line that is copied into every SPEC.
// [file, word, text on that line] — each entry exempts one line, not the whole file.
const CAPITALS_ALLOWED = [
  ['skills/resume/SURFACE-CHECK.md', 'CRITICAL', 'picker *membership*'],
  ['skills/resume/REFERENCE.md', 'NEVER', "quote the user's prompt"],
]

test('the emphasis markers stay within the keep count', () => {
  const m = listMarkers(ROOT)
  assert.ok(m.length <= KEEP_MARKERS + 5, `${m.length} 🔴/⛔ markers, over the cap of ${KEEP_MARKERS} + 5. ${KEEP_RULE}`)
})

test('no emphasis capitals outside the allowlist', () => {
  const left = listCapitals(ROOT)
    .filter((c) => !CAPITALS_ALLOWED.some(([f, w, t]) => c.file === f && c.word === w && c.text.includes(t)))
  assert.deepEqual(left.map((c) => `${c.file}:${c.line} ${c.word}`), [], `emphasis capitals (MUST, NEVER, CRITICAL, IMPORTANT, STOP) go with the markers. ${KEEP_RULE}`)
})

// ── The three craft skills: what, when, done and why (docs/specs/2026-12-14-plain-rules-design.md §B) ──

const CRAFT = [
  ['verification-before-completion', 40],
  ['test-driven-development', 90],
  ['systematic-debugging', 90],
]

for (const [name, max] of CRAFT) {
  test(`craft skill ${name}: under ${max} lines, no ritual, its name, attribution and reference links kept`, () => {
    const dir = join(ROOT, 'skills', name)
    const text = readFileSync(join(dir, 'SKILL.md'), 'utf8')
    const lines = text.split('\n').length
    assert.ok(lines < max, `skills/${name}/SKILL.md is ${lines} lines — the target is under ${max} (${SPEC} §B)`)
    assert.doesNotMatch(text, /Iron\sLaw|Red Flags|Rationaliz|Gate Function/i)
    assert.match(text, new RegExp(`^---\\nname: ${name}\\n`))
    assert.match(text, /^# .+\n\n> Adapted from superpowers \(MIT — see \[LICENSE-THIRD-PARTY\.md\]\(\.\.\/\.\.\/LICENSE-THIRD-PARTY\.md\)\)/m)
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'SKILL.md')) {
      assert.ok(text.includes(`](${f})`), `skills/${name}/SKILL.md links ${f}`)
    }
  })
}

test('verification-before-completion keeps its strength: a claim rests on a command run in this pass', () => {
  assert.match(readFileSync(join(ROOT, 'skills', 'verification-before-completion', 'SKILL.md'), 'utf8'), /run in this pass/)
})
