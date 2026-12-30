// scripts/test/changeset.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, next, section, withSection, pending } from '../changeset.mjs'
import { notesFor } from '../release-notes.mjs'

test('parse: an entry is its bump, its kind and its bullets', () => {
  assert.deepEqual(parse('---\nbump: patch\nkind: fixed\n---\n- one\n- two\n'), { bump: 'patch', kind: 'fixed', body: '- one\n- two' })
  assert.throws(() => parse('- one'), /---/)
  assert.throws(() => parse('---\nbump: huge\nkind: fixed\n---\n- one'), /bump/)
  assert.throws(() => parse('---\nbump: patch\nkind: new\n---\n- one'), /kind/)
  assert.throws(() => parse('---\nbump: patch\nkind: fixed\n---\nwords'), /bullets/)
})

test('next: a release is as big as its biggest entry', () => {
  assert.equal(next('6.5.0', ['patch', 'patch']), '6.5.1')
  assert.equal(next('6.5.3', ['patch', 'minor']), '6.6.0')
  assert.equal(next('6.5.3', ['minor', 'major']), '7.0.0')
  assert.equal(next('6.5.3', []), '6.5.3')
})

test('section: entries under Added, Changed and Fixed, first in the changelog, and readable as release notes', () => {
  const sec = section('1.0.1', [{ bump: 'patch', kind: 'fixed', body: '- a fix' }, { bump: 'patch', kind: 'added', body: '- a thing' }])
  assert.equal(sec, '## 1.0.1\n\nNothing to change in an existing `.claude/builder.md`.\n\n**Added:**\n- a thing\n\n**Fixed:**\n- a fix\n')
  const log = withSection('# Changelog\n\nintro\n\n## 1.0.0\n\nfirst\n', sec)
  assert.equal(log.indexOf('## 1.0.1') < log.indexOf('## 1.0.0'), true)
  assert.equal(notesFor(log, '1.0.1'), 'Nothing to change in an existing `.claude/builder.md`.\n\n**Added:**\n- a thing\n\n**Fixed:**\n- a fix')
  assert.equal(notesFor(log, '1.0.0'), 'first')
  assert.match(section('2.0.0', [{ bump: 'major', kind: 'changed', body: '- x' }]), /must act/)
})

test('pending: every entry in the folder but its README, and none where there is no folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'changeset-'))
  writeFileSync(join(dir, 'README.md'), 'how')
  writeFileSync(join(dir, 'b.md'), '---\nbump: minor\nkind: added\n---\n- b\n')
  writeFileSync(join(dir, 'a.md'), '---\nbump: patch\nkind: fixed\n---\n- a\n')
  assert.deepEqual(pending(dir).map((e) => [e.file, e.bump]), [['a.md', 'patch'], ['b.md', 'minor']])
  assert.deepEqual(pending(join(dir, 'none')), [])
})
