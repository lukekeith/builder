// The fleet — the environment a walk runs in.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { FLEET, STUB, git, makeRepo, runFleet, assertLanded, HAPPY, freePort, alive, walkEnvRepo, FAST } from './fixtures/fleet-kit.mjs'

test('setup never sees agent_walk.env', () => {
  const root = makeRepo(['a'], { lines: ['setup: echo "${WALK_MARK:-unset}" > setup-env', 'env: WALK_MARK=x-{feature}'] })
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  assert.equal(readFileSync(join(r.fleet.features.a.worktree, 'setup-env'), 'utf8'), 'unset\n')
})

test('env reaches the hooks', () => {
  const root = makeRepo(['a'], { reset: `sh -c 'echo $WALK_MARK > reset-env'`, lines: ['env: WALK_MARK=x-{feature}'] })
  const r = runFleet(root, ['a'], { a: ['READY-PENDING', 'BLOCK:stop here so the worktree stays'] })
  assert.equal(readFileSync(join(r.fleet.features.a.worktree, 'reset-env'), 'utf8'), 'x-a\n')
})

test('reset, start, smoke and stop fill {feature} into the command, as setup does; a command without it is unchanged', async () => {
  const root = makeRepo(['a'], {
    reset: 'echo "reset {feature}" >> hooks.log',
    stop: 'echo "stop {feature}" >> hooks.log; echo plain >> plain.log',
    lines: ['start: echo "start {feature}" >> hooks.log; sleep 30', 'smoke: echo "smoke {feature}" >> hooks.log; test -f hooks.log'],
  })
  const r = runFleet(root, ['a'], { a: ['READY-PENDING', 'BLOCK:walked'] })
  const wt = r.fleet.features.a.worktree
  const log = readFileSync(join(wt, 'hooks.log'), 'utf8')
  for (const w of ['reset a', 'start a', 'smoke a', 'stop a']) assert.match(log, new RegExp(`^${w}$`, 'm'), `${w} was filled in`)
  assert.doesNotMatch(log, /\{feature\}/)
  assert.equal(readFileSync(join(wt, 'plain.log'), 'utf8'), 'plain\n')
})

test('start and smoke bring up a walk env for the walk, and it is gone afterwards', async () => {
  const { root, pidFile } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: HAPPY }, FAST)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 's')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.equal(alive(pid), false, 'the start process is gone')
  assert.ok(existsSync(join(root, '.builder/fleet/logs/_archive/s/s-start.log')), 'start output is logged')
})

test('with a walk env of its own, verify runs in the pool even one walk at a time — never beside the env', async () => {
  const { root } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: HAPPY }, { ...FAST, FLEET_WALK_BATCH: '1' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 's')
  const lanes = r.calls.filter((l) => l.startsWith('start')).map((l) => l.split(' ')[2])
  // readiness and the walk in the walk lane; the sign-off hands verify and ship to the pool.
  assert.deepEqual(lanes, ['build', 'build', 'build', 'build', 'walk', 'walk', 'build', 'build'])
})

test('the walk env is proved once at launch, in a throwaway worktree that is gone afterwards; a failure is a note', async () => {
  const ok = await walkEnvRepo('s')
  const r = runFleet(ok.root, ['s'], { s: HAPPY }, FAST)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /walk env launch check: start and smoke pass on main/)
  assert.ok(existsSync(join(ok.root, '.builder/fleet/logs/_envcheck-start.log')), 'its start output is logged')
  assert.ok(!git(ok.root, 'worktree', 'list').includes('_envcheck'), 'the check worktree is removed')
  const skipped = await walkEnvRepo('s')
  runFleet(skipped.root, ['s', '--no-env-check'], { s: HAPPY }, FAST)
  assert.equal(skipped.starts(), 1, '--no-env-check: only the walk starts the env')
  const bad = await walkEnvRepo('s', { smoke: 'exit 1' })
  const b = runFleet(bad.root, ['s'], { s: ['audited'] }, { ...FAST, FLEET_SMOKE_TIMEOUT_MS: '800' })
  assert.ok(b.fleet.notes.some((n) => /walk env launch check failed on main: start\/smoke failed/.test(n)), JSON.stringify(b.fleet.notes))
})

test('a walk run that ends with the env dead is not believed: its verdict is dropped, the env restarts, the walk runs again', async () => {
  const port = await freePort()
  const scratch = mkdtempSync(join(tmpdir(), 'fleet-env-'))
  const server = join(scratch, 'server.mjs')
  writeFileSync(server, `import { createServer } from 'node:net'\nconst s = createServer((c) => c.end()).listen(${port}, '127.0.0.1')\nprocess.on('SIGTERM', () => s.close(() => process.exit(0)))\n`)
  const probe = join(scratch, 'smoke.mjs')
  writeFileSync(probe, `import { connect } from 'node:net'\nconnect(${port}, '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))\n`)
  // The env is "dead" while ../env-dead exists beside the worktree; a (re)start clears it.
  const root = makeRepo(['s'], {
    lines: [`start: rm -f ../env-dead; echo up >> ${join(scratch, 'starts')}; exec node ${server}`, `smoke: test ! -f ../env-dead && node ${probe}`],
    manifest: ['state: built', 'tests: slice=own end=risk review=end'],
  })
  const r = runFleet(root, ['s', '--no-env-check'], { s: ['TOUCH:../env-dead:FIXES', 'signed-off', 'verified', 'SHIP'] }, FAST)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const a = assertLanded(r, 's')
  assert.ok(r.fleet.notes.some((n) => /s: the walk env stopped answering during a walk run — its verdict was dropped, the env is restarted/.test(n)), JSON.stringify(r.fleet.notes))
  assert.equal(readFileSync(join(scratch, 'starts'), 'utf8').trim().split('\n').length, 2, 'started, then restarted once')
  assert.ok(a.runs >= 4)
})

test('start is killed even when the walk parks', async () => {
  const { root, pidFile } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: ['READY-PENDING', 'BLOCK:agent walk failed twice'] }, FAST)
  assert.equal(r.fleet.features.s.status, 'parked')
  assert.equal(r.fleet.features.s.reason, 'agent walk failed twice')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.equal(alive(pid), false, 'the start process is gone')
})

test('a smoke that never passes gets one agent fix run, then parks and skips the walk', async () => {
  const { root, pidFile } = await walkEnvRepo('s', { smoke: 'exit 1' })
  const r = runFleet(root, ['s'], { s: HAPPY }, { ...FAST, FLEET_SMOKE_TIMEOUT_MS: '1500' })
  assert.equal(r.fleet.features.s.status, 'parked')
  assert.match(r.fleet.features.s.reason, /^the walk env would not start \(walk env didn't come up — see .*s-start\.log\) and an agent run could not fix it — next: run agent_walk\.start in /)
  assert.equal(r.calls.filter((l) => l === 'envfix s NOOP').length, 1, 'one fix run')
  assert.equal(r.calls.filter((l) => l.split(' ')[2] === 'walk').length, 0, 'no walk-lane run')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.equal(alive(pid), false, 'the start process is gone')
})

test('the walk-env fix run and its park name reset, start and smoke with {feature} filled in', () => {
  const root = makeRepo(['s'], { reset: 'test -f reset-ok-{feature}', lines: ['start: echo up-{feature}; sleep 30', 'smoke: test -f smoke-ok-{feature}'] })
  const r = runFleet(root, ['s'], { s: HAPPY }, { ...FAST, FLEET_SMOKE_TIMEOUT_MS: '1500' })
  assert.equal(r.fleet.features.s.status, 'parked')
  assert.match(r.fleet.features.s.reason, /agent_walk\.reset failed: test -f reset-ok-s\b/)
  const prompt = readFileSync(join(root, '.stub', 's.envfix-prompt.txt'), 'utf8')
  for (const x of ['reset `test -f reset-ok-s`', 'start `echo up-s; sleep 30`', 'smoke `test -f smoke-ok-s`']) assert.ok(prompt.includes(x), x)
  assert.doesNotMatch(prompt + r.fleet.features.s.reason, /\{feature\}/)
})

test('a walk env the agent fix run repairs comes up, and the walk goes on', () => {
  const root = makeRepo(['s'], { lines: ['start: test -f walk-env-fixed && sleep 30', 'smoke: test -f walk-env-fixed'] })
  const r = runFleet(root, ['s'], { s: HAPPY, 's:env': ['FIX'] }, { ...FAST, FLEET_SMOKE_TIMEOUT_MS: '3000' })
  assertLanded(r, 's')
  assert.ok(r.calls.includes('envfix s FIX'))
})

test('a walk that needs the env restarted gets it restarted by the fleet, not parked', async () => {
  const { root, pidFile } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: ['READY-PENDING', 'BLOCK:walk env needs a restart — a new dependency', 'built', 'signed-off', 'verified', 'SHIP'] }, FAST)
  assertLanded(r, 's')
  assert.match(git(root, 'log', '--format=%s', 'main'), /walk env restarted by the fleet/)
  assert.equal(alive(Number(readFileSync(pidFile, 'utf8'))), false, 'the restarted env is gone afterwards')
})

test('a start that exits at once parks promptly', () => {
  const root = makeRepo(['s'], { lines: ['start: echo bye', 'smoke: exit 1'] })
  const t0 = Date.now()
  const r = runFleet(root, ['s'], { s: HAPPY }, { FLEET_SMOKE_TIMEOUT_MS: '60000' })
  assert.equal(r.fleet.features.s.status, 'parked')
  assert.match(r.fleet.features.s.reason, /walk env didn't come up/)
  assert.match(readFileSync(join(root, '.builder/fleet/logs/s-start.log'), 'utf8'), /bye/)
  assert.ok(Date.now() - t0 < 15000, `took ${Date.now() - t0}ms`)
})

test('SIGHUP mid-walk kills the start group before running stop', async () => {
  const { root, pidFile } = await walkEnvRepo('h')
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ h: ['READY-PENDING', 'HANG'] }))
  const fleet = spawn('node', [FLEET, 'h'], {
    cwd: root,
    stdio: 'ignore',
    env: { ...process.env, ...FAST, FLEET_CLAUDE: STUB, STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub') },
  })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  const calls = join(root, '.stub/calls.log')
  const deadline = Date.now() + 10000
  while (!(existsSync(calls) && / h walk .* HANG /.test(readFileSync(calls, 'utf8')))) {
    assert.ok(Date.now() < deadline, 'the walk run never started')
    await new Promise((r) => setTimeout(r, 50))
  }
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.equal(alive(pid), true, 'the walk env is up during the walk')
  fleet.kill('SIGHUP')
  assert.equal(await exited, 129)
  assert.equal(alive(pid), false, 'the start process is gone')
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.equal(fj.features.h.startPgid, undefined)
})

test('a new fleet run shows only its own notes: an earlier run\'s go, the wrap-up\'s move to wrapNotes', () => {
  const root = makeRepo(['a'])
  const sw = 'memo merged into feature/memo while main was checked out here — switch to feature/memo to test it'
  const old = 'text-activity failed; uncommitted changes from its worktree are in stash "builder: text-activity leftovers 2026-11-08" — git stash list'
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify({ features: {}, target: 'main', notes: [old, sw, 'walk env launch check failed on main: start/smoke failed'] }))
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.ok(!r.fleet.notes.some((n) => n === old || n === sw || /launch check failed on main/.test(n)), JSON.stringify(r.fleet.notes))
  assert.deepEqual(r.fleet.wrapNotes, [sw])
  const status = readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8')
  assert.doesNotMatch(status, /text-activity|feature\/memo/)
})

test('env cannot put CLAUDE_PROJECT_DIR back; the fleet notes it was ignored', () => {
  const root = makeRepo(['a'], { lines: ['env: CLAUDE_PROJECT_DIR=/tmp/nope WALK_MARK=x'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.endsWith('project_dir=-')), starts.join('\n'))
  const walk = starts.filter((l) => l.startsWith('start a walk '))
  assert.ok(walk.length > 0 && walk.every((l) => l.includes(' walk_mark=x ')), walk.join('\n'))
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /agent_walk\.env may not set CLAUDE_PROJECT_DIR.*ignored/)
})
