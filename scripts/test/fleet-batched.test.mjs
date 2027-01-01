// The fleet — batched walks, --wait and --detach.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { FLEET, git, makeRepo, runFleet, archiveOf, assertLanded, HAPPY, walkEnvRepo, FAST, staleRepo } from './fixtures/fleet-kit.mjs'

// ---- 5.2: batched walks ------------------------------------------------------------------------

test('batched walks: two features walk together — one walk branch, one env, one session per step — then verify and ship in the pool', async () => {
  // both already built, so both wait for the walk lane when it starts: one batch
  const { root, starts } = await walkEnvRepo(['a', 'b'], { manifest: ['state: built', 'tests: slice=own end=risk review=end'] })
  const r = runFleet(root, ['a', 'b'], { a: ['signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const batches = r.calls.filter((l) => l.startsWith('batch '))
  assert.ok(batches.length >= 1, r.calls.join('\n'))
  assert.ok(batches.every((l) => / cwd=_walk walk_port=set$/.test(l)), batches.join('\n'))
  assert.ok(batches.some((l) => /^batch (a,b|b,a) /.test(l)), 'both walked in one batch: ' + batches.join('\n'))
  // verify (signed-off) and ship (verified) ran in the pool — build lane, no env — not in the walk lane
  assert.ok(r.calls.some((l) => /^start a build .* verified /.test(l)), r.calls.join('\n'))
  assert.ok(r.calls.some((l) => /^start b build .* verified /.test(l)), r.calls.join('\n'))
  // the env came up once for the launch check and once for the batch (none per feature)
  assert.equal(starts(), 2, `env starts: ${starts()}`)
  // the walk worktree and its branch are gone when the fleet is
  assert.equal(git(root, 'branch', '--list', 'builder/_walk'), '')
})

test('batched walks: agent_walk.batch 1 walks one feature at a time, as before', async () => {
  const { root, starts } = await walkEnvRepo(['a', 'b'], { extra: ['batch: 1'], manifest: ['state: built', 'tests: slice=own end=risk review=end'] })
  const r = runFleet(root, ['a', 'b'], { a: ['signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.equal(r.calls.filter((l) => l.startsWith('batch ')).length, 0)
  assert.equal(starts(), 3, 'the launch check, then one env per feature')
})

test('batched walks: a walk that finds problems sends the fixes to the pool, and the feature rejoins a later walk', async () => {
  const { root } = await walkEnvRepo(['a', 'b'], { manifest: ['state: built', 'tests: slice=own end=risk review=end'] })
  // a: the batch's walk finds problems — an open ## Fixes row, the state untouched; the pool works it
  // and sets ready pending again; a later walk signs it off.
  const r = runFleet(root, ['a', 'b'], { a: ['FIXES', 'FIXED', 'signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST)
  assert.equal(r.status, 0, r.stderr + r.calls.join('\n'))
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.ok(r.calls.some((l) => /^start a build .* FIXED /.test(l)), 'the fix ran in the pool: ' + r.calls.join('\n'))
})

test('batched walks: two built features that each conflict with the target are synced by an agent, then walk together', async () => {
  const { root } = await staleRepo(['a', 'b'])
  const r = runFleet(root, ['a', 'b'], { a: ['signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST, { timeout: 300000 })
  assert.equal(r.signal, null, 'the fleet never finished — the walk lane spun:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, r.stderr + r.calls.join('\n'))
  assert.ok(r.calls.includes('resolve a RESOLVE') && r.calls.includes('resolve b RESOLVE'), 'an agent resolved each conflict with the target: ' + r.calls.join('\n'))
  assert.ok(r.calls.some((l) => /^batch (a,b|b,a) /.test(l)), 'both walked in one batch once synced: ' + r.calls.join('\n'))
  // The merge voided each one's `ready: yes <sha>`: back to building, ready pending, for the batch's readiness.
  for (const x of ['a', 'b']) assert.match(git(root, 'log', '--format=%s', 'main'), new RegExp(`chore\\(${x}\\): ${x} — main merged in, walk readiness again`))
  assertLanded(r, 'a')
  assertLanded(r, 'b')
})

test('batched walks: a built feature whose conflict with the target no agent resolves parks, and is never walked; the other walks', async () => {
  const { root } = await staleRepo(['a', 'b'], { stale: ['a'] })
  const r = runFleet(root, ['a', 'b'], { 'a:resolve': ['NOOP', 'NOOP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST, { timeout: 300000 })
  assert.equal(r.signal, null, 'the fleet never finished — the walk lane spun:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, 'a parked: ' + r.stderr + r.calls.join('\n'))
  assert.equal(r.fleet.features.a.status, 'parked', JSON.stringify(r.fleet.features.a))
  assert.match(r.fleet.features.a.reason, /conflicted and two agent runs could not resolve it/)
  assert.ok(!r.calls.some((l) => /^start a walk /.test(l) || /^batch .*\ba\b/.test(l)), 'a was never walked: ' + r.calls.join('\n'))
  assert.doesNotMatch(git(root, 'log', '--format=%s', 'feat/a'), /walk readiness again/, 'no readiness reset after a failed sync')
  assertLanded(r, 'b')
})

test('--wait with no fleet running prints exactly what --status prints, but leaves it unseen', () => {
  const root = makeRepo(['a'])
  runFleet(root, ['a'], { a: HAPPY })
  const status = runFleet(root, ['--status'], {})
  rmSync(join(root, '.builder/fleet/seen'), { force: true })
  const r = runFleet(root, ['--wait'], {}, { FLEET_WAIT_GRACE_MS: '0' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.equal(r.stdout, status.stdout)
  assert.equal(existsSync(join(root, '.builder/fleet/seen')), false, 'only opening /builder:fleet:status marks it seen')
})

test('--wait gives a lock a grace to appear: a fleet that has not taken it yet is waited for, not mistaken for the last run', async () => {
  const root = makeRepo(['a'])
  runFleet(root, ['a'], { a: HAPPY })
  const holder = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' })
  try {
    const t = Date.now()
    setTimeout(() => writeFileSync(join(root, '.builder/fleet/lock'), String(holder.pid)), 3000)
    setTimeout(() => process.kill(holder.pid), 5000)
    const r = await new Promise((res) => {
      const c = spawn('node', [FLEET, '--wait'], { cwd: root, env: { ...process.env, FLEET_WAIT_GRACE_MS: '5000', FLEET_WAIT_POLL_MS: '200' } })
      let out = ''
      c.stdout.on('data', (d) => (out += d))
      c.on('close', (code) => res({ code, out }))
    })
    assert.equal(r.code, 0)
    assert.ok(Date.now() - t >= 4900, `returned while the fleet held the lock (${Date.now() - t} ms)`)
    assert.match(r.out, /# builder fleet/)
  } finally {
    try { process.kill(holder.pid) } catch {}
  }
})

test('--detach prints its line only once the child holds the lock', async () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--detach'], { a: HAPPY.map((s) => `SLOW:${s}`) })
  const pid = Number(/pid (\d+)/.exec(r.stdout)[1])
  assert.equal(readFileSync(join(root, '.builder/fleet/lock'), 'utf8').trim(), String(pid), 'the lock was already taken when the line printed')
  for (let i = 0; i < 2400 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
})

test('--detach whose child exits before taking the lock says so, with the tail of fleet.out', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--into', 'no-such-branch', '--detach'], {})
  assert.doesNotMatch(r.stdout, /fleet started detached/)
  assert.notEqual(r.status, 0)
  assert.match(r.stdout + r.stderr, /fleet exited at once/)
  assert.match(r.stdout + r.stderr, /no-such-branch/, 'the tail of fleet.out is shown')
})
