// The fleet — branches, worktrees, the lock and --status.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { FLEET, STUB, git, makeRepo, runFleet, archiveOf, assertLanded, HAPPY } from './fixtures/fleet-kit.mjs'

test('a feature already underway continues on its own branch, in the lane it is in', () => {
  const root = makeRepo(['u'])
  git(root, 'switch', '-q', '-c', 'feat/u')
  writeFileSync(join(root, 'docs/features/u/MANIFEST.md'), 'size: md\nstate: built\nready: yes 2026-09-26 abc\nbranch: feat/u\nnext: x\n')
  git(root, 'commit', '-qam', 'u built')
  git(root, 'switch', '-q', 'main')
  git(root, 'merge', '-q', '--ff-only', 'feat/u')
  const r = runFleet(root, ['u'], { u: ['verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.equal(assertLanded(r, 'u').branch, 'feat/u')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(u\)/)
  assert.equal(git(root, 'branch', '--list', 'feat/u'), '', 'a merged branch is deleted, whoever created it')
  assert.equal(r.calls.find((l) => l.startsWith('start')).split(' ')[2], 'walk', 'went straight to the walk lane')
})

test('a landed feature leaves no worktree and no branch, even with test output rewritten in its worktree', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, 'test-results'))
  writeFileSync(join(root, 'test-results/.last-run.json'), '{}\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'a tracked test artefact')
  const r = runFleet(root, ['a'], { a: [...HAPPY.slice(0, -1), 'TOUCH:test-results/.last-run.json:SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.equal(git(root, 'branch', '--list', 'builder/a'), '')
  assert.equal(git(root, 'stash', 'list'), '', 'test output is restored, not stashed')
  assert.doesNotMatch(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /was kept/)
})

test('FLEET_KEEP_WORKSPACES=1: a landed feature\'s build workspace is kept in .builder/kept/<feature> as its worktree goes; without it, it goes too', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['TOUCH:.builder/a/ledger.md:audited', ...HAPPY.slice(1)] }, { FLEET_KEEP_WORKSPACES: '1' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.ok(existsSync(join(root, '.builder/kept/a/ledger.md')), 'the workspace outlives the landing')
  const plain = makeRepo(['a'])
  const r2 = runFleet(plain, ['a'], { a: ['TOUCH:.builder/a/ledger.md:audited', ...HAPPY.slice(1)] }, { FLEET_KEEP_WORKSPACES: '' })
  assert.equal(r2.status, 0, r2.stderr)
  assert.equal(existsSync(join(plain, '.builder/kept/a')), false)
})

test('a real uncommitted change in a landed feature\'s worktree is stashed by name, then the worktree goes', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/code.js'), 'one\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'tracked code')
  const r = runFleet(root, ['a'], { a: [...HAPPY.slice(0, -1), 'TOUCH:app/code.js:SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.match(git(root, 'stash', 'list'), /builder: a leftovers \d{4}-\d{2}-\d{2}/)
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /a merged; uncommitted changes from its worktree are in stash "builder: a leftovers/)
})

test('a parked feature keeps its branch but not its worktree; picking it again carries on from the branch', () => {
  const root = makeRepo(['p'])
  const r = runFleet(root, ['p'], { p: ['audited', 'TOUCH:.builder/p/progress.md:BLOCK:later'] }, { FLEET_KEEP_STOPPED_WORKTREES: '' })
  assert.ok(existsSync(join(root, '.builder/kept/p/progress.md')), 'the build workspace outlives the worktree')
  assert.equal(r.fleet.features.p.status, 'parked')
  assert.equal(r.fleet.features.p.worktree, null)
  // Its progress is the worktree's last reading, not the root checkout's spec at 0%.
  assert.deepEqual(r.fleet.features.p.lastProgress, { pct: 10, label: 'audited' })
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /\| p \| parked \|[^\n]*10% · audited/)
  assert.equal(existsSync(`${root}-wt/p`), false, 'the worktree is removed at exit')
  assert.ok(git(root, 'branch', '--list', 'builder/p'), 'the branch holds the work')
  const r2 = runFleet(root, ['p'], { p: ['audited', 'BLOCK:later', ...HAPPY.slice(1)] }, { FLEET_KEEP_STOPPED_WORKTREES: '' })
  assert.equal(r2.status, 0, r2.stderr)
  assertLanded(r2, 'p')
  assert.equal(git(root, 'branch', '--list', 'builder/p'), '')
  assert.equal(existsSync(join(root, '.builder/kept/p')), false, 'handed back to the new worktree')
})

test('a planned feature joins the build lane where it is', () => {
  const root = makeRepo(['p'])
  writeFileSync(join(root, 'docs/features/p/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: auto (recommended) 2026-09-26\nnext: x\n')
  git(root, 'commit', '-qam', 'p planned')
  const r = runFleet(root, ['p'], { p: ['building', 'READY-PENDING', 'verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const p = assertLanded(r, 'p')
  assert.equal(p.branch, 'builder/p')
  assert.equal(p.runs, 4)
})

test('a manifest branch: before building is the spec branch, not a build branch', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: audited\nbranch: specs/batch\nnext: x\n')
  git(root, 'commit', '-qam', 'a audited on the spec branch')
  const r = runFleet(root, ['a', '--dry-run'], {})
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /✓ a → builder\/a/)
})

test("two features building on one branch: both refused — one feature can't take the shared branch", () => {
  const root = makeRepo(['p1', 'p2'])
  for (const f of ['p1', 'p2']) writeFileSync(join(root, `docs/features/${f}/MANIFEST.md`), 'size: md\nstate: building\nbranch: feat/shared\nnext: x\n')
  git(root, 'commit', '-qam', 'both building on one branch')
  git(root, 'branch', 'feat/shared')
  const r = runFleet(root, ['p1', 'p2', '--dry-run'], {})
  assert.match(r.stdout, /✗ p1 — docs\/features\/p1 is on feat\/shared with p2/)
  assert.match(r.stdout, /✗ p2 — docs\/features\/p2 is on feat\/shared with p1/)
})

test('a planned feature whose spec branch another feature is building on gets its own branch', () => {
  const root = makeRepo(['m', 'i'])
  writeFileSync(join(root, 'docs/features/m/MANIFEST.md'), 'size: md\nstate: built\nbranch: feat/shared\nnext: x\n')
  writeFileSync(join(root, 'docs/features/i/MANIFEST.md'), 'size: md\nstate: planned\nbranch: feat/shared\nnext: x\n')
  git(root, 'commit', '-qam', 'm built, i planned, both on feat/shared')
  git(root, 'branch', 'feat/shared')
  const r = runFleet(root, ['m', 'i', '--dry-run'], {})
  assert.match(r.stdout, /✓ m → feat\/shared/)
  assert.match(r.stdout, /✓ i → builder\/i/)
})

test('specs named while one holds the lock go to its inbox; naming nothing is refused', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/lock'), String(process.pid))
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify({ target: 'main', features: {} }))
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /↳ a — queued for the running fleet \(pid \d+\)/)
  assert.equal(JSON.parse(readFileSync(join(root, '.builder/fleet/inbox/a'), 'utf8')).waitsOn.length, 0)
  const bare = runFleet(root, [], { a: HAPPY })
  assert.equal(bare.status, 3)
  assert.match(bare.stderr, /Another fleet is running/)
})

test('a stale lock is taken over', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/lock'), '999999')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stderr, /stale fleet lock/)
  assert.equal(existsSync(join(root, '.builder/fleet/lock')), false, 'lock released at the end')
})

test('a stale lock takeover kills the process groups the dead fleet left behind', async () => {
  const root = makeRepo(['a'])
  const orphan = spawn('sleep', ['30'], { detached: true, stdio: 'ignore' })
  const gone = new Promise((r) => orphan.on('exit', (code, sig) => r(sig)))
  try {
    mkdirSync(join(root, '.builder/fleet'), { recursive: true })
    writeFileSync(join(root, '.builder/fleet/lock'), '999999')
    const row = { status: 'building', runs: 1, branch: 'builder/a', worktree: null, pr: null, reason: null, pgid: orphan.pid }
    writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify({ features: { a: row } }))
    const r = runFleet(root, [], { a: HAPPY })
    assert.equal(r.status, 0, r.stderr + r.stdout)
    const sig = await Promise.race([gone, new Promise((r) => setTimeout(() => r('still running'), 3000))])
    assert.equal(sig, 'SIGKILL', 'the orphaned group was killed')
    assertLanded(r, 'a') // the row, and the pgid it carried, left fleet.json with the landing
  } finally {
    try {
      process.kill(-orphan.pid, 'SIGKILL')
    } catch {}
  }
})

test('SIGHUP stops the fleet: children killed, the walk stop hook run, the lock released', async () => {
  const root = makeRepo(['h'], { stop: 'touch stop-ran' })
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ h: ['READY-PENDING', 'HANG'] }))
  const fleet = spawn('node', [FLEET, 'h'], {
    cwd: root,
    stdio: 'ignore',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, FLEET_CLAUDE: STUB, STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub') },
  })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  const calls = join(root, '.stub/calls.log')
  const deadline = Date.now() + 10000
  while (!(existsSync(calls) && / h walk .* HANG /.test(readFileSync(calls, 'utf8')))) {
    assert.ok(Date.now() < deadline, 'the walk run never started')
    await new Promise((r) => setTimeout(r, 50))
  }
  const stub = Number(/ h walk .* HANG pid=(\d+) /.exec(readFileSync(calls, 'utf8'))[1])
  fleet.kill('SIGHUP')
  assert.equal(await exited, 129)
  const alive = () => {
    try {
      process.kill(stub, 0)
      return true
    } catch {
      return false
    }
  }
  for (let i = 0; i < 160 && alive(); i++) await new Promise((r) => setTimeout(r, 50))
  assert.equal(alive(), false, 'the hung walk run was killed')
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.ok(existsSync(join(fj.features.h.worktree, 'stop-ran')), 'agent_walk.stop ran for the walking feature')
  assert.equal(existsSync(join(root, '.builder/fleet/lock')), false, 'lock released')
})

test('--status renders the table live, with progress read from each feature', () => {
  const root = makeRepo(['a', 'b'])
  runFleet(root, ['a'], { a: HAPPY })
  const r = runFleet(root, ['--status'], {})
  // a landed, so it is archived, not a row — but it is this run's, so the run reads 1 merged, 100%; b never joined.
  assert.match(r.stdout, /# builder fleet — 1 feature\(s\): 1 merged this run · ▓▓▓▓▓▓▓▓▓▓ 100%/)
  assert.match(r.stdout, /^1 archived \(last: a, just now\) · \/builder:fleet:status --archived for the latest 20$/m)
  assert.doesNotMatch(r.stdout, /\| a \|/)
  // Progress is read at --status time, not from the saved file: edit the manifest, the table follows.
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify({ target: 'main', features: { b: { status: 'building', runs: 1, branch: 'builder/b', worktree: null, pr: null, reason: null } } }))
  writeFileSync(join(root, 'docs/features/b/MANIFEST.md'), 'size: md\nstate: audited\nnext: x\n')
  const r2 = runFleet(root, ['--status'], {})
  assert.match(r2.stdout, /\| Tests \|/)
  assert.match(r2.stdout, /\| b \| building \| — \| ▓░░░░░░░░░ 10% · audited \| 1 \|/, 'no facts yet, no go-ahead: no plan')
  writeFileSync(join(root, 'docs/features/b/MANIFEST.md'), 'size: md\nstate: audited\ntests: slice=own end=risk review=end\nnext: x\n')
  assert.match(runFleet(root, ['--status'], {}).stdout, /\| b \| building \| risk · end \|/, 'no facts yet: the manifest\'s tests:')
})

test('--status says when the fleet process is gone with features mid-run, and how to resume', () => {
  const root = makeRepo(['b', 'c'])
  // A fleet killed from outside: rows still in flight, no lock.
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify({ target: 'main', features: {
    b: { status: 'building', runs: 1, branch: 'builder/b', worktree: null, pr: null, reason: null },
    c: { status: 'parked', runs: 2, branch: 'builder/c', worktree: null, pr: null, reason: 'a decision' },
  } }))
  const r = runFleet(root, ['--status'], {})
  assert.match(r.stdout, /^⚠ fleet stopped — its process is gone with 1 feature mid-run \(b\)\. Resume: node \S+fleet\.mjs --detach b$/m)
  // A live lock: no warning.
  writeFileSync(join(root, '.builder/fleet/lock'), String(process.pid))
  assert.doesNotMatch(runFleet(root, ['--status'], {}).stdout, /fleet stopped/)
})

test('--status warns about a running feature with no commit or ledger tick for 45 minutes', () => {
  const root = makeRepo(['b'])
  const wt = mkdtempSync(join(tmpdir(), 'fleet-stall-'))
  const old = (Date.now() - 50 * 60 * 1000) / 1000
  mkdirSync(join(wt, '.builder/b'), { recursive: true })
  writeFileSync(join(wt, '.builder/b/progress.md'), '- Task 1: dispatched\n')
  utimesSync(join(wt, '.builder/b/progress.md'), old, old)
  utimesSync(join(wt, '.builder/b'), old, old)
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  const row = (min) => JSON.stringify({ target: 'main', features: { b: { status: 'building', runs: 3, branch: 'builder/b', worktree: wt, runStartedAt: new Date(Date.now() - min * 60 * 1000).toISOString() } } })
  writeFileSync(join(root, '.builder/fleet/fleet.json'), row(80))
  writeFileSync(join(root, '.builder/fleet/lock'), String(process.pid))
  assert.match(runFleet(root, ['--status'], {}).stdout, /^⚠ b running 1h20m with no commit or ledger tick since \d{2}:\d{2}$/m)
  writeFileSync(join(root, '.builder/fleet/fleet.json'), row(20))
  assert.doesNotMatch(runFleet(root, ['--status'], {}).stdout, /⚠ b running/, 'a run 20 minutes old has not been quiet for 45')
})

test('--detach starts the fleet in its own session and returns at once; the fleet carries on', async () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--detach'], { a: HAPPY.map((s) => `SLOW:${s}`) })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /^fleet started detached \(pid (\d+)\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status$/m)
  const pid = Number(/pid (\d+)/.exec(r.stdout)[1])
  // Its own session: a process-group leader, so the shell or agent that ran the launch can end
  // without taking the fleet with it.
  assert.equal(execFileSync('ps', ['-o', 'pgid=', '-p', String(pid)], { encoding: 'utf8' }).trim(), String(pid))
  // The launch returned before the fleet took its lock: wait for the landing itself.
  for (let i = 0; i < 2400 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(archiveOf(root).a, `a did not land: ${readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').slice(-800)}`)
})

test('F1: on macOS a detached fleet is kept awake by caffeinate until it ends — and says so; BUILDER_CAFFEINATE=0 does not', { skip: process.platform !== 'darwin' }, async () => {
  const root = makeRepo(['a'])
  // Out of node --test's reach (NODE_TEST_CONTEXT), as a person's fleet is; no desktop notices from a test.
  const env = { NODE_TEST_CONTEXT: '', BUILDER_NOTIFY: '0' }
  const r = runFleet(root, ['a', '--detach'], { a: HAPPY.map((s) => `SLOW:${s}`) }, env)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /^fleet started detached \(pid (\d+)\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status · kept awake by caffeinate until it ends$/m)
  const pid = Number(/pid (\d+)/.exec(r.stdout)[1])
  const awake = () => execFileSync('ps', ['-Ao', 'args='], { encoding: 'utf8' }).split('\n').some((l) => l.trim() === `/usr/bin/caffeinate -is -w ${pid}`)
  for (let i = 0; i < 200 && !awake(); i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(awake(), '/usr/bin/caffeinate -is -w <fleet pid> runs beside the fleet')
  assert.ok((JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).notes ?? []).includes('the fleet keeps the Mac awake (caffeinate) until it ends'))
  for (let i = 0; i < 2400 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(archiveOf(root).a, `a did not land: ${readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').slice(-800)}`)
  for (let i = 0; i < 200 && awake(); i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(!awake(), 'caffeinate ends with the fleet')
  assert.ok(!(JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).notes ?? []).some((n) => /caffeinate/.test(n)), 'the note goes when the fleet ends')

  const off = makeRepo(['b'])
  const q = runFleet(off, ['b', '--detach'], { b: HAPPY }, { ...env, BUILDER_CAFFEINATE: '0' })
  assert.equal(q.status, 0, q.stderr)
  assert.match(q.stdout, /^fleet started detached \(pid \d+\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status$/m)
})
