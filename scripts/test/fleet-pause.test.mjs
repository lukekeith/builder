// The fleet — pauses, refusals and migrations.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { HERE, FLEET, git, makeRepo, runFleet, assertLanded, HAPPY, walkEnvRepo, FAST, ENV, until, wtFile, readinessRepo } from './fixtures/fleet-kit.mjs'

test('--pause parks a feature at its next run with a reason starting revising', async () => {
  const root = makeRepo(['a'])
  const scenario = { a: ['audited', 'SLOW:planned', 'building'] }
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const fleet = spawn('node', [FLEET, 'a'], { cwd: root, stdio: 'ignore', env: ENV(root, { STUB_SLOW_MS: '2500', FLEET_KEEP_STOPPED_WORKTREES: '1' }) })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  const calls = join(root, '.stub/calls.log')
  await until(() => existsSync(calls), 'a never started')
  const p = runFleet(root, ['--pause', 'a'], scenario, { STUB_SLOW_MS: '2500' })
  assert.equal(p.status, 0, p.stderr)
  assert.match(p.stdout, /pause requested: a/)
  assert.equal(existsSync(join(root, '.builder/fleet/requests/a.pause')), true)
  await exited
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.equal(fj.features.a.status, 'parked')
  assert.match(fj.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  const steps = readFileSync(calls, 'utf8').trim().split('\n').filter((l) => l.startsWith('start'))
  assert.ok(steps.length <= 2, `runs stopped before building: ${steps.length} starts`)
  assert.match(readFileSync(wtFile({ fleet: fj }, 'a', 'PARKED.md'), 'utf8'), /^kind: human-step$/m)
})

test('--pause on a feature that is not in the fleet says so and writes nothing', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['--pause', 'zzz'], {})
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /nothing to pause/)
  assert.equal(existsSync(join(root, '.builder/fleet/requests/zzz.pause')), false)
  const bad = runFleet(root, ['--pause', '../x'], {})
  assert.notEqual(bad.status, 0)
})

test('naming a paused feature again deletes the request and carries it to merged', () => {
  const root = makeRepo(['a'])
  const first = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stuck — next: x'] })
  assert.equal(first.fleet.features.a.status, 'parked')
  const p = runFleet(root, ['--pause', 'a'], {})
  assert.match(p.stdout, /pause requested: a/)
  const req = join(root, '.builder/fleet/requests/a.pause')
  assert.equal(existsSync(req), true)
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.equal(existsSync(req), false, 'the request is gone')
  assertLanded(r, 'a')
})

test('a pause filed while the feature heads for the walk lane parks it before reset, start or stop', async () => {
  const root = makeRepo(['a'], { reset: 'touch reset-ran', stop: 'touch stop-ran', lines: ['start: touch start-ran; sleep 30', 'smoke: test -f start-ran'] })
  const scenario = { a: ['SLOW:READY-PENDING', 'BLOCK:walked'] }
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const fleet = spawn('node', [FLEET, 'a'], { cwd: root, stdio: 'ignore', env: ENV(root, { STUB_SLOW_MS: '2500', FLEET_KEEP_STOPPED_WORKTREES: '1' }) })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  await until(() => existsSync(join(root, '.stub/calls.log')), 'a never started')
  const p = runFleet(root, ['--pause', 'a'], scenario)
  assert.match(p.stdout, /pause requested: a$/m)
  await exited
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.equal(fj.features.a.status, 'parked')
  assert.match(fj.features.a.reason, /^revising/)
  const wt = fj.features.a.worktree
  for (const f of ['reset-ran', 'start-ran', 'stop-ran']) assert.equal(existsSync(join(wt, f)), false, `${f} never ran`)
  assert.equal(readFileSync(join(root, '.stub/calls.log'), 'utf8').trim().split('\n').filter((l) => l.startsWith('start')).length, 1, 'one run only')
})

test('--pause with no fleet running says so; an inherited name is not a feature', () => {
  const root = makeRepo(['a'])
  runFleet(root, ['a'], { a: ['audited', 'BLOCK:stuck — next: x'] })
  const p = runFleet(root, ['--pause', 'a'], {})
  assert.match(p.stdout, /pause requested: a — no fleet is running; it parks when the fleet next runs it/)
  const c = runFleet(root, ['--pause', 'constructor'], {})
  assert.match(c.stdout, /nothing to pause/)
})

// ---- 4.9.0 final review ------------------------------------------------------------------------

test('every run is told where the fleet keeps its requests: BUILDER_FLEET_DIR, which agent_walk.env cannot move', () => {
  const root = makeRepo(['a'], { lines: ['env: BUILDER_FLEET_DIR=/nope'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.ok(starts.some((l) => / walk /.test(l)), 'a walk-lane run was checked')
  for (const l of starts) {
    const dir = / fleet_dir=(\S+)/.exec(l)?.[1]
    assert.ok(dir === join(root, '.builder/fleet') || dir === join(realpathSync(root), '.builder/fleet'), l)
  }
})

test('every run gets BUILDER_DIR, the builder root, so a skill never resolves <builder> itself', () => {
  const root = makeRepo(['a'], { lines: ['env: BUILDER_DIR=/nope'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.ok(starts.some((l) => / walk /.test(l)) && starts.some((l) => / build /.test(l)))
  const want = realpathSync(join(HERE, '..', '..'))
  for (const l of starts) assert.equal(/ builder_dir=(\S+)/.exec(l)?.[1], want, l)
})

test('a pause filed while a shipped feature waits to merge parks it as revising; it does not land', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, 'docs/features/_archive/a'), { recursive: true })
  writeFileSync(join(root, 'docs/features/_archive/a/SPEC.md'), 'my local edit\n')
  const first = runFleet(root, ['a'], { a: HAPPY })
  assert.match(first.fleet.features.a.reason, /^needs you: your uncommitted changes overlap this feature — 1 file: docs\/features\/_archive\/a\/SPEC\.md/)
  unlinkSync(join(root, 'docs/features/_archive/a/SPEC.md'))
  assert.match(runFleet(root, ['--pause', 'a'], {}).stdout, /pause requested: a/)
  const second = runFleet(root, [], { a: HAPPY })
  assert.equal(second.fleet.features.a.status, 'parked')
  assert.match(second.fleet.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  assert.equal(second.archived.a, undefined, 'not landed')
  assert.doesNotMatch(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\)/)
})

test('a feature that already landed on the target is refused, naming the merge that brings it in', () => {
  const root = makeRepo(['a'])
  git(root, 'checkout', '-q', '-b', 'work')
  assertLanded(runFleet(root, ['a'], { a: HAPPY }), 'a')
  assert.ok(existsSync(join(root, 'docs/features/a/MANIFEST.md')), 'work still holds the live copy')
  const dry = runFleet(root, ['a', '--dry-run'], {})
  assert.match(dry.stdout, /✗ a — a already landed on main — merge main into this branch to pick up the shipped spec/)
})

test('a feature archive.jsonl says landed is refused even when the target holds no archived folder', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/archive.jsonl'), JSON.stringify({ feature: 'a', target: 'main', merged: 'abc1234' }) + '\n')
  const dry = runFleet(root, ['a', '--dry-run'], {})
  assert.match(dry.stdout, /✗ a — a already landed on main — merge main into this branch/)
})

test('a go-ahead whose target is not this run’s is refused, naming the --into that runs it', () => {
  const root = makeRepo(['a'], { manifest: ['target: release'] })
  git(root, 'branch', 'release')
  const dry = runFleet(root, ['a', '--dry-run'], {})
  assert.match(dry.stdout, /✗ a — a's go-ahead lands it on release — run with --into release/)
  const into = runFleet(root, ['a', '--into', 'release', '--dry-run'], {})
  assert.match(into.stdout, /✓ a → builder\/a/)
  const none = makeRepo(['b'], { manifest: ['target: none'] })
  assert.match(runFleet(none, ['b', '--dry-run'], {}).stdout, /✓ b → builder\/b/)
})

test('a feature waiting for your walk keeps its worktree when the fleet ends', () => {
  const root = makeRepo(['a'], { manifest: ['profile: thorough-you'] })
  const reason = 'waiting for your walk — next: /builder:resume --path docs/features/a'
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:' + reason] }, { FLEET_KEEP_STOPPED_WORKTREES: '0' })
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.ok(r.fleet.features.a.worktree && existsSync(r.fleet.features.a.worktree), 'the worktree your walk runs in stays')
  const other = makeRepo(['b'])
  const s = runFleet(other, ['b'], { b: ['audited', 'BLOCK:stuck — next: x'] }, { FLEET_KEEP_STOPPED_WORKTREES: '0' })
  assert.equal(s.fleet.features.b.worktree, null, 'any other park still loses its worktree')
})

test('a landing that brings a migration applies it here under apply_mode agent, then regenerates', () => {
  const root = readinessRepo('agent')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assertLanded(r, 'a')
  assert.ok(existsSync(join(root, 'applied.txt')), 'apply ran in the main checkout')
  assert.ok(existsSync(join(root, 'regenerated.txt')), 'regenerate ran after it')
  assert.ok(r.fleet.notes.some((n) => /a: applied 1 new migration to the dev DB here/.test(n)), JSON.stringify(r.fleet.notes))
})

test('apply_mode ask leaves a note naming the command; a drop is never run under agent', () => {
  const ask = readinessRepo('ask')
  const r = runFleet(ask, ['a'], { a: HAPPY })
  assertLanded(r, 'a')
  assert.ok(!existsSync(join(ask, 'applied.txt')))
  assert.ok(r.fleet.notes.some((n) => /⚠ a: 1 new migration landed — the dev DB may be behind: if it lacks them, run/.test(n)), JSON.stringify(r.fleet.notes))
  const drop = readinessRepo('agent', 'DROP TABLE "a";')
  const d = runFleet(drop, ['a'], { a: HAPPY })
  assertLanded(d, 'a')
  assert.ok(!existsSync(join(drop, 'applied.txt')))
  assert.ok(d.fleet.notes.some((n) => /may drop or rewrite data going forward, so nothing was applied/.test(n)), JSON.stringify(d.fleet.notes))
})

// ---- agents never take a feature a session is building, or one branch several features share ----
test('a feature a session is building is refused; one only specced in a session is not', () => {
  const root = makeRepo(['a', 's'])
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: building\ngo-ahead: x\nnext: x\n')
  git(root, 'commit', '-qam', 'building')
  for (const f of ['a', 's']) {
    mkdirSync(join(root, '.builder', f), { recursive: true })
    writeFileSync(join(root, '.builder', f, 'ledger.md'), 'x\n')
  }
  const r = runFleet(root, ['a', 's', '--dry-run'], {})
  assert.match(r.stdout + r.stderr, /docs\/features\/a is being built in a session right now/)
  assert.doesNotMatch(r.stdout + r.stderr, /docs\/features\/s is being built/)
})

test('a built feature on a branch other unfinished features share is refused, naming them', () => {
  const root = makeRepo(['a', 'b'])
  git(root, 'branch', 'feat/x')
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: built\nbranch: feat/x\nnext: x\n')
  writeFileSync(join(root, 'docs/features/b/MANIFEST.md'), 'size: md\nstate: building\nbranch: feat/x\nnext: x\n')
  git(root, 'commit', '-qam', 'shared')
  const r = runFleet(root, ['a', '--dry-run'], {})
  assert.match(r.stdout + r.stderr, /docs\/features\/a is on feat\/x with b — .* merge feat\/x into main first/)
})

test('a new fleet run counts only what it merges: the last run\'s landings leave its total', () => {
  const root = makeRepo(['a', 'b'])
  runFleet(root, ['a'], { a: HAPPY })
  runFleet(root, ['b'], { b: HAPPY })
  const fleet = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.deepEqual(fleet.landedThisRun, ['b'])
  assert.match(runFleet(root, ['--status'], {}).stdout, /# builder fleet — 1 feature\(s\): 1 merged this run · ▓▓▓▓▓▓▓▓▓▓ 100%/)
})

// ---- 5.2: the walk env and the gates ---------------------------------------------------------

test('each run knows its lane: the walk lane gets agent_walk.env over worktree_env, the build lane worktree_env only', () => {
  const root = makeRepo(['a'], { lines: ['worktree_env: WT_MARK=db-{feature}', 'env: WALK_MARK=x-{feature} WT_MARK=walkdb'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  const walk = starts.filter((l) => l.startsWith('start a walk '))
  const build = starts.filter((l) => l.startsWith('start a build '))
  assert.ok(walk.length && build.length, starts.join('\n'))
  // walk: WT_MARK is the walk db while the run goes; build: the worktree's own db, and no walk env
  assert.ok(walk.every((l) => l.includes(' walk_mark=x-a ') && l.includes(' wt_mark=walkdb ')), walk.join('\n'))
  assert.ok(build.every((l) => l.includes(' walk_mark=- ') && l.includes(' wt_mark=db-a ')), build.join('\n'))
})

test('a restart mid-walk skips the reset — the walk database keeps its migrations', async () => {
  const { root } = await walkEnvRepo('s')
  // walkEnvRepo writes no reset; add one that counts its runs in the main checkout
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/^agent_walk:\n/m, `agent_walk:\n  reset: echo x >> ${join(root, 'reset-count')}\n`))
  git(root, 'commit', '-qam', 'reset hook')
  const r = runFleet(root, ['s'], { s: ['READY-PENDING', 'BLOCK:walk env needs a restart — broken by the web — fast gates', 'built', 'signed-off', 'verified', 'SHIP'] }, FAST)
  assertLanded(r, 's')
  assert.equal(readFileSync(join(root, 'reset-count'), 'utf8').trim().split('\n').length, 1, 'reset ran once, before the walk — not again on the restart')
})

test('a branch that changes .claude/builder.md parks as a human step and never lands the change', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['audited', 'planned', 'building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'CONFIG:SHIP'] })
  const f = r.fleet.features.a
  assert.equal(f.status, 'parked')
  assert.match(f.reason, /^config change needed — builder\/a changes \.claude\/builder\.md, which is yours to change — next: read git diff main\.\.\.builder\/a -- \.claude\/builder\.md/)
  assert.doesNotMatch(readFileSync(join(root, '.claude/builder.md'), 'utf8'), /loosened by an agent/, 'main never got it')
  // A human step: the fleet's auto-unpark never retries it — no run beyond the eight that got it there.
  assert.equal(r.calls.filter((l) => l.startsWith('start a ')).length, 8, r.calls.join('\n'))
})
