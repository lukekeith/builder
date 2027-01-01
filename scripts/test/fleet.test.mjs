// The fleet — from a spec to merged: the lanes, the sign-offs and what lands.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { git, makeRepo, runFleet, assertLanded, HAPPY, withVerify, RED_CHECK, walkEnvRepo, FAST, BUILT } from './fixtures/fleet-kit.mjs'

test('the archive row carries the plan’s size and the test plan (an old profile mapped, kept beside it), though the ship removes both files', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: spec\nprofile: rush\nnext: x\n')
  writeFileSync(join(root, 'docs/features/a/PLAN.md'), '# Plan\n\n## Phases\n\n| # | App | Goal |\n|---|---|---|\n| 1 | app | x |\n\n### Task 1: one\n\n### Task 2: two\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'plan')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const a = assertLanded(r, 'a')
  assert.equal(a.size.tasks, 2)
  assert.equal(a.profile, 'rush')
  assert.equal(a.tests, 'walk=none review=end models=economy persist=low')
  assert.equal(existsSync(join(root, 'docs/features/_archive/a/PLAN.md')), false, 'the ship removed the plan')
})

test('a spec committed off the target is brought into the worktree', () => {
  const root = makeRepo([])
  git(root, 'checkout', '-q', '-b', 'work')
  mkdirSync(join(root, 'docs/features/a'), { recursive: true })
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: t 2026-10-03\nnext: x\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'spec on work')
  const r = runFleet(root, ['a'], { a: HAPPY.slice(HAPPY.indexOf('building')) })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.match(git(root, 'log', 'main', '--oneline'), /spec and plan from work/)
  assert.match(git(root, 'log', '-p', '--full-history', 'main', '--', 'docs/features/a/MANIFEST.md'), /\+go-ahead: t 2026-10-03/, 'the manifest content came from work')
})

test('an older copy of the folder on the target is replaced by HEAD\u2019s', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, 'docs/features/a/OLD.md'), 'only on main\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'old extra file')
  git(root, 'checkout', '-q', '-b', 'work')
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: t 2026-10-03\nprofile: rush\nnext: x\n')
  git(root, 'rm', '-q', 'docs/features/a/OLD.md')
  git(root, 'commit', '-qam', 'plan on work')
  const r = runFleet(root, ['a'], { a: HAPPY.slice(HAPPY.indexOf('building')) })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.equal(assertLanded(r, 'a').tests, 'walk=none review=end models=economy persist=low')
  assert.match(git(root, 'log', 'main', '--oneline'), /spec and plan from work/)
})

test('a feature with an open PR is taken on to merged, not refused', () => {
  const root = makeRepo(['o'])
  writeFileSync(join(root, 'docs/features/o/MANIFEST.md'), 'size: md\nstate: verified\nverify: READY 2026-09-26\nwalk: agent-pass 2026-09-26 abc\npr: #5\nbranch: builder/o\nnext: x\n')
  git(root, 'commit', '-qam', 'o has a draft PR')
  const r = runFleet(root, ['o'], { o: ['SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'o')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(o\): agent-verified, not human-tested/)
  assert.match(r.calls[0], /^start o build /, 'the ship lane, without the dev env')
})

test('a spec goes from spec to merged through the build, walk and ship lanes', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const a = assertLanded(r, 'a')
  assert.equal(a.runs, 8)
  // Every run's time and turns, from the result event the stub prints (STUB_DURATION_MS, default 1000).
  assert.equal(a.timing.length, 8)
  const { start, end, ...first } = a.timing[0]
  assert.deepEqual(first, { n: 1, lane: 'build', ms: 1000, turns: 3, tokens: { input: 1000, output: 100, cacheRead: 500, cacheCreation: 0, costUsd: 0.05, byModel: {} }, meter: { orchestrator: { turns: 0, startCtx: 0, peakCtx: 0, sumCtx: 0 }, dispatches: [] } })
  assert.ok(Date.parse(start) <= Date.parse(end), 'each run records its wall-clock start and end')
  // The stage timeline, read from the branch's commits before the merge deleted it.
  assert.ok(a.wallMs >= 0 && a.stages && typeof a.stages === 'object', 'wall-clock and stages recorded')
  assert.ok('walkRounds' in a && 'parks' in a)
  assert.deepEqual(a.lanes, { build: 6000, walk: 2000 }, 'signed off hands to the ship lane: verify is optional, the pool runs the quick check')
  assert.equal(a.target, 'main')
  assert.equal(a.profile, null, 'the fixture manifest has no profile:')
  assert.equal(a.tests, 'walk=full review=slice', 'a go-ahead\'d feature with neither line: the thorough mapping')
  assert.equal(a.size, null, 'the fixture has no PLAN.md')
  assert.equal(a.tokens.input, 1000 * a.runs)
  assert.ok(a.costUsd > 0)
  assert.equal(r.fleet.archived, 1)
  // The stub reports a --no-dev-env run as 'build': the ship lane runs without the dev env too.
  const lanes = r.calls.filter((l) => l.startsWith('start')).map((l) => l.split(' ')[2])
  assert.deepEqual(lanes, ['build', 'build', 'build', 'build', 'walk', 'walk', 'build', 'build'])
  // The ship lane ran the quick check (a script, no session) before shipping; its gaps (the stub writes
  // no sign-off header) are a note, never a park.
  assert.ok((r.fleet.notes ?? []).some((n) => /^a: QUICK CHECK: GAPS \(\d+\) — shipped anyway/.test(n)), JSON.stringify(r.fleet.notes))
  assert.ok(r.calls.filter((l) => l.startsWith('end')).every((l) => l.endsWith('into=main')), 'every run is told the target')
  // Landed on the branch the fleet ran from, as one merge commit; the worktree and branch are gone.
  assert.equal(git(root, 'branch', '--show-current'), 'main')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(a\): agent-verified, not human-tested/)
  assert.match(readFileSync(join(root, 'docs/features/_archive/a/SPEC.md'), 'utf8'), /SHIPPED/)
  assert.equal(existsSync(join(root, 'docs/features/a')), false, 'the ship moved the folder into the archive')
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.equal(git(root, 'branch', '--list', 'builder/a'), '')
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /^1 archived \(last: a, just now\)/m)
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /^- repo: clean$/m, 'nothing left behind, and the report says so')
  assert.match(readFileSync(join(root, '.builder/fleet/logs/_archive/a/a-01.log'), 'utf8'), /did audited/, 'its logs moved with it, written in full')
  assert.equal(existsSync(join(root, '.builder/fleet/logs/a-01.log')), false)
})

test('the verifier lands it: the one held merge tier requested at walk start carries the ship commit', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: HAPPY }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.match(git(root, 'log', '-1', '--format=%s'), /^merge\(a\): agent-verified, not human-tested$/)
  const reqs = readdirSync(join(root, '.builder/verify/requests')).map((n) => JSON.parse(readFileSync(join(root, '.builder/verify/requests', n), 'utf8')))
  const merge = reqs.filter((q) => q.tier === 'merge')
  assert.equal(merge.length, 1, 'one merge-tier run: sign-off, verify and the ship only touch the registry')
  assert.equal(merge[0].verdict.landed, git(root, 'rev-parse', 'main'))
  assert.ok(merge[0].verdict.carried, 'landed by carry, not a second run')
  assert.match(git(root, 'log', '--format=%s', 'main'), /^stub: a SHIP$/m, 'main carries the ship commit')
})

test('a merge tier that goes red at landing parks, naming the failing check', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  // Code (outside the registry) committed after the walk-start run: that result can't carry.
  const steps = HAPPY.map((s) => (s === 'verified' ? 'COMMIT:app/RED:verified' : s))
  const r = runFleet(root, ['a'], { a: steps }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /the merge tier went red on main as it is now: check::no-red/)
  assert.doesNotMatch(git(root, 'log', '-1', '--format=%s', 'main'), /merge\(a\)/)
})

test('code committed after an agent sign-off is walked again by agents, signed off again, then ships and lands — no park', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: [...BUILT, 'SIGNOFF', 'COMMIT:app/fix.js:verified', 'SIGNOFF', 'verified', 'SHIP'] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.ok((r.fleet.notes ?? []).some((n) => /^a changed since its agent sign-off at [0-9a-f]{7} \(app\/fix\.js\) — agents walk it again \(1 of 2\)$/.test(n)), JSON.stringify(r.fleet.notes))
  assert.match(git(root, 'log', '--format=%s', 'main'), /— changed since its agent sign-off \(app\/fix\.js\), walked again/)
  assert.ok(existsSync(join(root, 'app/fix.js')), 'the re-walked fix landed')
})

test('a landing conflict an agent resolved after the agent sign-off: the ship is undone, agents walk it again, and it lands — no park', () => {
  const root = makeRepo(['u'])
  writeFileSync(join(root, 'shared.txt'), 'base\n')
  git(root, 'add', 'shared.txt')
  git(root, 'commit', '-qm', 'shared')
  withVerify(root, RED_CHECK)
  // While the ship run is underway main edits the same file, so the landing's merge conflicts.
  writeFileSync(join(root, '.stub/switch.sh'), `cd ${root} && printf 'ours\\n' > shared.txt && git commit -qam 'main edits shared'\n`)
  const r = runFleet(root, ['u'], { u: [...BUILT.slice(0, 4), 'COMMIT:shared.txt:built', 'SIGNOFF', 'verified', 'SWITCH-THEN-SHIP', 'SIGNOFF', 'verified', 'SHIP'] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'u')
  assert.ok(r.calls.includes('resolve u RESOLVE'), JSON.stringify(r.calls))
  assert.ok((r.fleet.notes ?? []).some((n) => /^u changed since its agent sign-off at [0-9a-f]{7} \(shared\.txt\) — agents walk it again \(1 of 2\)$/.test(n)), JSON.stringify(r.fleet.notes))
  assert.match(git(root, 'log', '--format=%s', 'main'), /^Revert "stub: u SHIP"$/m, 'the ship was undone to walk it again')
  assert.match(readFileSync(join(root, 'shared.txt'), 'utf8'), /ours/)
})

test('code that keeps changing after each agent re-walk parks once it has been walked again 2 times', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const churn = [1, 2, 3, 4].flatMap((n) => ['SIGNOFF', `COMMIT:app/f${n}.js:verified`])
  const r = runFleet(root, ['a'], { a: [...BUILT, ...churn] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^a changed again after 2 agent re-walks since its sign-off \(now app\/f3\.js\) — the fixes keep moving it — next: /)
  assert.doesNotMatch(git(root, 'log', '--format=%s', 'main'), /merge\(a\)/)
})

test('F4: an agent sign-off written with readiness pending goes back to building in the walk lane — readiness, the walk again, then it ships', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['audited', 'planned', 'building', 'READY-PENDING', 'SIGNOFF-UNREADY', 'built', 'SIGNOFF', 'verified', 'SHIP'] })
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  const starts = r.calls.filter((l) => l.startsWith('start a '))
  // The run after the early sign-off is the walk lane's, on a folder set back to building.
  assert.match(starts[5], /^start a walk \d+ built /, starts.join('\n'))
  assert.ok((r.fleet.notes ?? []).includes('a was signed off before its walk readiness settled — back to the walk lane: readiness, then the agent walk again'), JSON.stringify(r.fleet.notes))
  assert.match(git(root, 'log', '--format=%s', 'main'), /— signed off before its walk readiness settled, back to the walk lane/)
})

test('F4 in a batched walk: two features signed off with readiness pending go back to building in the batch — readiness, the walk again, then they ship', async () => {
  const { root } = await walkEnvRepo(['a', 'b'], { manifest: ['state: signed-off', 'walk: agent-pass 2026-09-26', 'ready: pending "dev env (fleet walk lane)"', 'tests: slice=own end=risk review=end'] })
  const steps = ['built', 'SIGNOFF', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: steps, b: steps }, FAST, { timeout: 300000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const first = r.calls.find((l) => l.startsWith('batch '))
  assert.match(first, /^batch (a,b|b,a) /, r.calls.join('\n'))
  // Each one's first walk-lane run is on a folder set back to building: the batch's readiness step.
  for (const x of ['a', 'b']) {
    assert.match(r.calls.find((l) => l.startsWith(`start ${x} walk `)), new RegExp(`^start ${x} walk \\d+ built `), r.calls.join('\n'))
    assert.ok((r.fleet.notes ?? []).includes(`${x} was signed off before its walk readiness settled — back to the walk lane: readiness, then the agent walk again`), JSON.stringify(r.fleet.notes))
  }
})

test('F4: a human sign-off written with readiness pending is never shipped or replaced — it parks as your walk again', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['audited', 'planned', 'building', 'READY-PENDING', 'HUMAN-SIGNOFF-UNREADY', 'verified', 'SHIP'] })
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.equal(r.fleet.features.a.reason, 'needs your walk again: a was signed off with its walk readiness still pending (pending "dev env (fleet walk lane)") — next: /builder:resume --path docs/features/a (it runs walk readiness, then your walk)')
  assert.ok(!r.calls.some((l) => /^start a \S+ \d+ (verified|SHIP) /.test(l)), r.calls.join('\n'))
  assert.doesNotMatch(git(root, 'log', '--format=%s', 'main'), /merge\(a\)/)
})

test('code committed after a human sign-off is not walked by agents: it parks as a human step with the choice to walk it or hand it to agents', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: [...BUILT, 'HUMAN-SIGNOFF', 'COMMIT:app/fix.js:verified', 'SHIP'] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^needs your walk again: a changed since you signed it off at [0-9a-f]{7} \(app\/fix\.js\) — next: \/builder:resume --path docs\/features\/a$/)
  const out = readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8')
  assert.match(out, /Walk it again yourself, then sign off/)
  assert.match(out, /Hand the re-walk to agents — their sign-off replaces yours, marked not human-tested[\s\S]*fleet\.mjs a --rewalk-by-agents --detach/)
  assert.doesNotMatch(git(root, 'log', '--format=%s', 'main'), /merge\(a\)/)
  // The person hands it to agents: walked again, signed off by the agent, landed.
  const again = runFleet(root, ['a', '--rewalk-by-agents'], { a: [...BUILT, 'HUMAN-SIGNOFF', 'COMMIT:app/fix.js:verified', 'SIGNOFF', 'verified', 'SHIP'] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(again.status, 0, again.stderr)
  assertLanded(again, 'a')
  assert.ok(existsSync(join(root, 'app/fix.js')))
})

test('a signed-off feature with only registry commits since its sign-off ships and lands', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: HAPPY.map((s) => (s === 'signed-off' ? 'SIGNOFF' : s)) }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
})
