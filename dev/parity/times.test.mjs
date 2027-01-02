import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { used, verdict } from './times.mjs'
import { roomsFor } from './trees.mjs'

test('the median decides, and a tenth is allowed', () => {
  assert.deepEqual(verdict([10, 10, 10, 90, 10], [11, 11, 11, 1, 11]), { was: 10, is: 11, ratio: 1.1, slower: false })
  assert.equal(verdict([10], [12]).slower, true)
})
test('the records that are timed never lie inside a worktree', () => {
  assert.equal(roomsFor('/src/builder', 'times'), join('/src/builder', '.builder', 'parity'))
  assert.doesNotMatch(roomsFor('/src/builder.fleet/x', 'times'), /\.fleet\//)
})
test('a command is measured by the processor time it used, not by the clock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'times-'))
  try {
    const waits = "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); console.log('waited')"
    const r = used(['--import', join(import.meta.dirname, 'preload.mjs'), '-e', waits], {
      env: { PATH: '/usr/bin:/bin', PARITY_AT: '0' },
      cwd: dir,
      file: join(dir, 'used'),
    })
    assert.equal(r.said, 'waited\n')
    assert.ok(r.ms > 0 && r.ms < 4000, `${r.ms} ms`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
