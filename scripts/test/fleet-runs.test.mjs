// The fleet — one run after another: parks, retries, timeouts, flags and refusals.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { FLEET, git, makeRepo, runFleet, assertLanded, HAPPY, STUB_WINDOW_MS, reached } from './fixtures/fleet-kit.mjs'

test('a blocked spec parks with its reason and the fleet exits 1', () => {
  const root = makeRepo(['b'])
  const r = runFleet(root, ['b'], { b: ['audited', 'BLOCK:plan wants to split'] })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.b.status, 'parked')
  assert.equal(r.fleet.features.b.reason, 'plan wants to split')
  const out = readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8')
  assert.match(out, /^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}Z\] ⛔ b parked$/m)
  // Every park says what a person can do, and its record is read from the branch (the worktree goes).
  assert.match(out, /^  why: +plan wants to split\n  next: +\/builder:agent — naming it again unparks it and retries\n  choices:\n    1\. Retry it with agents — \/builder:agent --path docs\/features\/b\n    2\. Dig in yourself, in a session — \/builder:resume --path docs\/features\/b\n    3\. Leave it for now\n  record: git show builder\/b:docs\/features\/b\/PARKED\.md$/m)
})

test('a run that changes nothing parks as no progress', () => {
  const root = makeRepo(['c'])
  const r = runFleet(root, ['c'], { c: ['NOOP'] })
  assert.equal(r.fleet.features.c.status, 'parked')
  assert.match(r.fleet.features.c.reason, /no progress/)
})

test('one run with no progress runs again; the feature carries on', () => {
  const root = makeRepo(['c2'])
  const r = runFleet(root, ['c2'], { c2: ['NOOP', ...HAPPY] })
  assertLanded(r, 'c2')
})

test('a run that keeps talking outlives the idle timeout; a silent one does not', () => {
  const root = makeRepo(['t1', 't2'])
  const env = { FLEET_IDLE_TIMEOUT_MS: String(STUB_WINDOW_MS) }
  const r = runFleet(root, ['t1', 't2'], { t1: [`CHATTY:${STUB_WINDOW_MS * 1.5}:audited`, ...HAPPY.slice(1)], t2: ['HANG', 'HANG'] }, env)
  const t1 = assertLanded(r, 't1')
  assert.equal(t1.timing[0].turns, 3, `run 1 was not the chatty run that finished: ${JSON.stringify(t1.timing[0])}`)
  assert.equal(r.fleet.features.t2.status, 'failed')
  assert.match(r.fleet.features.t2.reason, /timed out twice — both no output for \d+ s \(the idle timeout\)/, 'the cause is kept')
  // A killed run says why in its log, so an empty-looking log is never mistaken for a lost one.
  assert.match(readFileSync(join(root, '.builder/fleet/logs/t2-01.log'), 'utf8'), /\[fleet\] killed: no output for \d+ s \(the idle timeout\)/)
  assert.equal(reached(r, 't2', 'HANG'), 2, 'both silent runs started and hung, rather than dying while starting')
  // A run killed by the timeout has no result event: wall-clock ms, turns null.
  const hung = r.fleet.features.t2.timing
  assert.equal(hung.length, 2)
  assert.ok(hung.every((t) => t.turns === null && t.ms >= STUB_WINDOW_MS), JSON.stringify(hung))
  const log = readFileSync(join(root, '.builder/fleet/logs/_archive/t1/t1-01.log'), 'utf8')
  assert.match(log, /· still working/)
  assert.match(log, /did audited/)
  assert.equal(log.match(/did audited/g).length, 1, 'the result repeating the last assistant text is printed once')
  // The raw stream of a landed feature goes once its archive row holds the meter read from it.
  assert.ok(!existsSync(join(root, '.builder/fleet/logs/_archive/t1/t1-01.jsonl')), 'a landed feature keeps its .log, not its .jsonl')
  assert.ok(t1.timing[0].meter.orchestrator.turns >= 1, 'the meter read the stream before it went')
})

test('a run that prints more than one result event is timed by the last', () => {
  const root = makeRepo(['c'])
  // CHATTY prints its own result event (1 turn), then the stub's finish prints another (3 turns).
  const r = runFleet(root, ['c'], { c: ['CHATTY:100:audited', ...HAPPY.slice(1)] })
  const c = assertLanded(r, 'c')
  const { start, end, meter, ...first } = c.timing[0]
  assert.deepEqual(first, { n: 1, lane: 'build', ms: 1000, turns: 3, tokens: { input: 1000, output: 100, cacheRead: 500, cacheCreation: 0, costUsd: 0.05, byModel: {} } })
  // CHATTY's own assistant lines are the orchestrator's turns, as the meter counts them from the stream.
  assert.ok(meter.orchestrator.turns >= 1 && Array.isArray(meter.dispatches), JSON.stringify(meter))
})

test('a run that fails twice fails, naming the log', () => {
  const root = makeRepo(['d'])
  const r = runFleet(root, ['d'], { d: ['FAIL', 'FAIL'] })
  assert.equal(r.fleet.features.d.status, 'failed')
  assert.match(r.fleet.features.d.reason, /failed \(exit 3\) twice — see .*d-02\.log/)
})

test('a run that fails once is retried and carries on', () => {
  const root = makeRepo(['d'])
  const r = runFleet(root, ['d'], { d: ['FAIL', ...HAPPY] })
  assertLanded(r, 'd')
})

test('a hung run times out twice and fails', () => {
  const root = makeRepo(['e'])
  const r = runFleet(root, ['e'], { e: ['HANG', 'HANG'] }, { FLEET_RUN_TIMEOUT_MS: String(STUB_WINDOW_MS) })
  assert.equal(r.fleet.features.e.status, 'failed')
  assert.match(r.fleet.features.e.reason, /timed out twice — both still running after \d+ s \(the run timeout\)/, 'the run cap, not the idle timeout')
  // Detached, nothing in a session hears it: fleet.out says what stopped, why and what next.
  assert.match(readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8'), /\] ⛔ e failed\n  why: +run timed out twice — both still running after [^\n]+\n  next: +\/builder:agent to retry\n/)
  assert.equal(reached(r, 'e', 'HANG'), 2, 'both runs started and hung, rather than dying while starting')
})

test('a hung run with a grandchild holding stdout still times out and fails', () => {
  const root = makeRepo(['e2'])
  const start = Date.now()
  const r = runFleet(root, ['e2'], { e2: ['HANG-CHILD', 'HANG-CHILD'] }, { FLEET_RUN_TIMEOUT_MS: String(STUB_WINDOW_MS) })
  const elapsed = Date.now() - start
  assert.equal(r.fleet.features.e2.status, 'failed')
  assert.match(r.fleet.features.e2.reason, /timed out twice/)
  assert.equal(reached(r, 'e2', 'HANG-CHILD'), 2, 'both runs reached the step that leaves a grandchild holding stdout')
  // The grandchild holds stdout for 60 s: two windows and room to start are well short of waiting for it.
  assert.ok(elapsed < STUB_WINDOW_MS * 2 + 20000, `fleet run took ${elapsed}ms — a grandchild holding stdout kept it from settling`)
})

test('an unknown flag refuses with exit 2 and creates nothing', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--dryrun'], { a: HAPPY })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /--dryrun/)
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.equal(r.calls.length, 0)
})

test('--parallel must be a positive integer', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--parallel', '0'], { a: HAPPY })
  assert.equal(r.status, 2)
})

test('--archived must be a positive integer, and implies --status', () => {
  const root = makeRepo(['a'])
  for (const bad of ['-3', '0', 'x']) {
    const r = runFleet(root, ['--status', '--archived', bad], {})
    assert.equal(r.status, 2, bad)
    assert.match(r.stderr, /--archived must be a positive integer/)
  }
  const r = runFleet(root, ['--archived', '5'], {})
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /No feature has landed from this fleet yet\./)
  assert.doesNotMatch(r.stderr, /Name the specs/)
})

test('walk lane runs one feature at a time', () => {
  const root = makeRepo(['w1', 'w2', 'w3'])
  const slow = ['READY-PENDING', 'SLOW:built', 'SLOW:verified', 'SHIP']
  const r = runFleet(root, ['w1', 'w2', 'w3', '--parallel', '3'], { w1: slow, w2: slow, w3: slow })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const walk = []
  for (const line of r.calls) {
    const [kind, feature, lane, ts] = line.split(' ')
    if (lane !== 'walk') continue
    if (kind === 'start') walk.push({ feature, start: Number(ts) })
    else walk.findLast((w) => w.feature === feature).end = Number(ts)
  }
  walk.sort((x, y) => x.start - y.start)
  for (let i = 1; i < walk.length; i++) assert.ok(walk[i].start >= walk[i - 1].end, `walk runs overlap: ${JSON.stringify(walk)}`)
})

test('child runs never see CLAUDE_PROJECT_DIR', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.ok(r.calls.filter((l) => l.startsWith('start')).every((l) => l.endsWith('project_dir=-')), r.calls.join('\n'))
})

test('reset and stop run around each walk, even on park', () => {
  const root = makeRepo(['f'], { reset: 'touch reset-ran', stop: 'touch stop-ran' })
  const r = runFleet(root, ['f'], { f: ['READY-PENDING', 'BLOCK:agent walk failed twice'] })
  const wt = r.fleet.features.f.worktree
  assert.equal(r.fleet.features.f.status, 'parked')
  assert.ok(existsSync(join(wt, 'reset-ran')), 'reset ran')
  assert.ok(existsSync(join(wt, 'stop-ran')), 'stop ran')
})

test('without reset, the summary says dev-DB state accumulates', () => {
  const root = makeRepo(['a'])
  runFleet(root, ['a'], { a: HAPPY })
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /dev-DB state accumulates/)
})

test('re-running resumes and retries a cleared park', () => {
  const root = makeRepo(['a'])
  const scenario = { a: ['audited', 'BLOCK:plan wants to split', 'planned', 'READY-PENDING', 'verified', 'SHIP'] }
  const first = runFleet(root, ['a'], scenario)
  assert.equal(first.fleet.features.a.status, 'parked')
  const mfPath = join(first.fleet.features.a.worktree, 'docs/features/a/MANIFEST.md')
  // A still-blocked feature is not retried.
  const idle = runFleet(root, [], scenario)
  assert.equal(idle.fleet.features.a.status, 'parked')
  assert.equal(idle.calls.length, first.calls.length, 'no run while still blocked')
  writeFileSync(mfPath, readFileSync(mfPath, 'utf8').replace(/^blocked:.*\n/m, ''))
  const second = runFleet(root, [], scenario)
  assert.equal(second.status, 0, second.stderr)
  const a = assertLanded(second, 'a')
  assert.equal(a.runs, 6, 'run count continues across fleet runs')
  assert.equal(a.runsThisTime, 4, 'the cap counts this fleet run only')
})

test('a feature parked at the run cap gets a fresh cap on the next fleet run', () => {
  const root = makeRepo(['a'])
  const churn = Array.from({ length: 14 }, (_, i) => (i % 2 ? 'planned' : 'audited'))
  const scenario = { a: [...churn, 'building', 'READY-PENDING', 'verified', 'SHIP'] }
  const first = runFleet(root, ['a'], scenario)
  assert.equal(first.fleet.features.a.status, 'parked')
  assert.match(first.fleet.features.a.reason, /run cap \(14\) reached/)
  const second = runFleet(root, [], scenario)
  assert.equal(second.status, 0, second.stderr)
  const a = assertLanded(second, 'a')
  assert.equal(a.runs, 18, 'lifetime runs for the table')
  assert.equal(a.runsThisTime, 4)
})

test('a worktree on another branch is refused, the rest proceed', () => {
  const root = makeRepo(['a', 'g'])
  git(root, 'worktree', 'add', '-q', '-b', 'other', `${root}-wt/g`)
  const r = runFleet(root, ['a', 'g'], { a: HAPPY })
  assert.match(r.stderr, /g — .*exists on branch 'other'/)
  assert.equal(r.fleet.features.g, undefined)
  assertLanded(r, 'a')
})

test('--dry-run creates nothing', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--dry-run'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /merges/i)
  assert.match(r.stdout, /✓ a → builder\/a/)
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.equal(r.calls.length, 0)
})

test('a feature name outside letters, digits, dot, dash and underscore is refused where the fleet takes it — named, --all, --land, --pause', () => {
  const root = makeRepo(['a', 'b c', 'd$(x)'])
  for (const args of [['b c', '--dry-run'], ['docs/features/d$(x)/', '--dry-run'], ['a', '..', '--dry-run']]) {
    const r = runFleet(root, args, {})
    assert.equal(r.status, 2, `${args.join(' ')}: ${r.stderr}${r.stdout}`)
    assert.match(r.stderr, /isn't a feature name the fleet can take — a name uses only letters, digits, "\.", "-" and "_"/)
    assert.match(r.stderr, /nothing was started/)
    assert.equal(r.calls.length, 0)
  }
  // --all takes the folders it can and says which it left out.
  const all = runFleet(root, ['--all', '--dry-run'], {})
  assert.equal(all.status, 0, all.stderr)
  assert.match(all.stdout, /✓ a → builder\/a/)
  assert.doesNotMatch(all.stdout, /b c|d\$\(x\)/)
  assert.match(all.stderr, /--all left out 2 folders whose names the fleet can't take: "b c", "d\$\(x\)"/)
  for (const args of [['--land', 'b c', '--set-aside'], ['--pause', 'd$(x)']]) {
    const r = runFleet(root, args, {})
    assert.equal(r.status, 2, `${args.join(' ')}: ${r.stderr}${r.stdout}`)
    assert.match(r.stderr, /isn't a feature name the fleet can take/)
  }
  assert.equal(existsSync(join(root, '.builder/fleet/requests')), false, 'no pause request written')
})

test('every {feature} the fleet fills in goes through fill() — no inline replaceAll beside it', () => {
  const src = readFileSync(FLEET, 'utf8')
  const inline = src.split('\n').filter((l) => l.includes("replaceAll('{feature}'") && !/^const fill = /.test(l))
  assert.deepEqual(inline, [])
})

test('refusals: uncommitted, already shipped; a feature whose branch is the target gets a builder/ branch', () => {
  const root = makeRepo(['a', 'h', 'k'])
  git(root, 'rm', '-q', 'docs/features/h/MANIFEST.md')
  mkdirSync(join(root, 'docs/features/h'), { recursive: true })
  writeFileSync(join(root, 'docs/features/h/SPEC.md'), '# h — spec\n> ✅ SHIPPED 2026-09-01 — PR #3 · none\n')
  git(root, 'add', '-A')
  writeFileSync(join(root, 'docs/features/k/MANIFEST.md'), 'size: md\nstate: building\nbranch: feat/k\nnext: x\n')
  git(root, 'commit', '-qam', 'h shipped, k underway')
  git(root, 'switch', '-q', '-c', 'feat/k')
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: audited\nnext: x\n')
  const r = runFleet(root, ['a', 'h', 'k', '--dry-run'], {})
  assert.match(r.stdout, /✗ a — .*uncommitted changes/)
  assert.match(r.stdout, /✗ h — .*already shipped/)
  // The target is merge_into (main), so k's own branch is what it builds on — and it is checked out here.
  assert.match(r.stdout, /✗ k — feat\/k is checked out in this folder/)
  assert.match(r.stdout, /merges into: main \(merge_into\)/)
  // A feature whose branch IS the target still gets a fresh builder/ branch.
  const into = runFleet(root, ['k', '--into', 'feat/k', '--dry-run'], {})
  assert.match(into.stdout, /✓ k → builder\/k/)
  assert.match(into.stdout, /merges into: feat\/k \(--into\)/)
})
