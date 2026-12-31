import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rmSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, realpathSync, chmodSync, unlinkSync, utimesSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const FLEET = join(HERE, '..', 'fleet.mjs')
const STUB = join(HERE, 'fixtures', 'stub-claude.mjs')
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim()
// Every fleet these tests spawn inherits it: the verifier service a landing starts exits a second
// after its queue empties, not ten minutes later.
process.env.BUILDER_VERIFY_IDLE_MS = '1000'

/** `lines` are extra `agent_walk:` keys, e.g. ['copy: .env.local', 'setup: pnpm i']. */
function makeRepo(features, { reset, stop, lines = [], manifest = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fleet-'))
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.email', 't@t')
  git(root, 'config', 'user.name', 't')
  mkdirSync(join(root, '.claude'))
  // Automatic retries are off unless a test asks for them: most tests assert on the first park.
  const retries = lines.some((l) => l.startsWith('auto_unpark:')) ? [] : ['auto_unpark: 0']
  const hooks = [reset && `  reset: ${reset}`, stop && `  stop: ${stop}`, ...[...retries, ...lines].map((l) => `  ${l}`)].filter(Boolean).join('\n')
  writeFileSync(
    join(root, '.claude/builder.md'),
    `---\nproject: fleet-test\nregistry: docs/features\nbase_branch: main\napps:\n  - name: app\n    path: app/\n    role: app\n    commit: auto\n` +
      `agent_walk:\n  driver: none\n  claude_args: --stub-flag\n  worktrees: ${root}-wt\n${hooks}\n---\nbody\n`
  )
  for (const f of features) {
    mkdirSync(join(root, 'docs/features', f), { recursive: true })
    // A test's own manifest line replaces the default with its key, never sits beside it.
    const keys = new Set(manifest.map((l) => l.split(':')[0]))
    const base = ['size: md', 'state: spec', `next: /builder:resume --path docs/features/${f}`].filter((l) => !keys.has(l.split(':')[0]))
    writeFileSync(join(root, 'docs/features', f, 'MANIFEST.md'), [...base, ...manifest].map((l) => `${l}\n`).join(''))
  }
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'init')
  mkdirSync(join(root, '.stub'))
  return root
}

/** `timeout` (ms) ends a fleet that never finishes, so a spinning lane fails the test instead of hanging it. */
function runFleet(root, args, scenario, env = {}, { timeout } = {}) {
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const r = spawnSync('node', [FLEET, ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout,
    killSignal: 'SIGKILL',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, FLEET_CLAUDE: STUB, FLEET_KEEP_STOPPED_WORKTREES: '1', STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub'), ...env },
  })
  const fj = join(root, '.builder/fleet/fleet.json')
  const calls = existsSync(join(root, '.stub/calls.log')) ? readFileSync(join(root, '.stub/calls.log'), 'utf8').trim().split('\n') : []
  return { ...r, fleet: existsSync(fj) ? JSON.parse(readFileSync(fj, 'utf8')) : null, calls, archived: archiveOf(root) }
}

/** archive.jsonl as { feature: row } — the last line per feature wins. */
function archiveOf(root) {
  const p = join(root, '.builder/fleet/archive.jsonl')
  if (!existsSync(p)) return {}
  return Object.fromEntries(readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.feature, r]))
}

/** A feature the fleet merged: gone from fleet.json, one line in archive.jsonl. Returns that line. */
function assertLanded(r, name) {
  assert.equal(r.fleet.features[name], undefined, `${name} is still a row: ${JSON.stringify(r.fleet.features[name])}`)
  assert.ok(r.archived[name], `${name} is not in archive.jsonl`)
  return r.archived[name]
}

const HAPPY = ['audited', 'planned', 'building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']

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
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'o')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(o\): agent-verified, not human-tested/)
  assert.match(r.calls[0], /^start o build /, 'the ship lane, without the dev env')
})

test('a spec goes from spec to merged through the build, walk and ship lanes', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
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

const withVerify = (root, block) => {
  const p = join(root, '.claude/builder.md')
  writeFileSync(p, readFileSync(p, 'utf8').replace(/\n---\nbody\n$/, `\n${block}\n---\nbody\n`))
  git(root, 'commit', '-qam', 'verify block')
}
const RED_CHECK = 'verify:\n  workers: 1\n  checks:\n    no-red: { run: "! git ls-files | grep -q /RED$", tiers: [merge] }'

test('the verifier lands it: the one held merge tier requested at walk start carries the ship commit', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: HAPPY }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr)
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

const BUILT = ['audited', 'planned', 'building', 'READY-PENDING', 'built']

test('code committed after an agent sign-off is walked again by agents, signed off again, then ships and lands — no park', () => {
  const root = makeRepo(['a'])
  withVerify(root, RED_CHECK)
  const r = runFleet(root, ['a'], { a: [...BUILT, 'SIGNOFF', 'COMMIT:app/fix.js:verified', 'SIGNOFF', 'verified', 'SHIP'] }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
  const r = runFleet(root, ['a', 'b'], { a: steps, b: steps }, FAST, { timeout: 90000 })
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
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
})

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

// The timeout windows in these tests stay well above the stub's start-up (a node process behind a
// shebang: 100-450 ms when the machine is busy) — the idle and run timers start at spawn, so a window
// shorter than start-up kills the stub before it reaches its step, and the test proves nothing.
const STUB_WINDOW_MS = 1500
/** How many runs reached `step` in the stub — a run killed while still starting never logs it. */
const reached = (r, feature, step) => r.calls.filter((c) => c.startsWith(`start ${feature} `) && c.split(' ')[4] === step).length

test('a run that keeps talking outlives the idle timeout; a silent one does not', () => {
  const root = makeRepo(['t1', 't2'])
  const env = { FLEET_IDLE_TIMEOUT_MS: String(STUB_WINDOW_MS) }
  const r = runFleet(root, ['t1', 't2'], { t1: [`CHATTY:${STUB_WINDOW_MS * 3}:audited`, ...HAPPY.slice(1)], t2: ['HANG', 'HANG'] }, env)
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
  assert.ok(elapsed < 10000, `fleet run took ${elapsed}ms — a grandchild holding stdout kept it from settling`)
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
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /No feature has landed from this fleet yet\./)
  assert.doesNotMatch(r.stderr, /Name the specs/)
})

test('walk lane runs one feature at a time', () => {
  const root = makeRepo(['w1', 'w2', 'w3'])
  const slow = ['READY-PENDING', 'SLOW:built', 'SLOW:verified', 'SHIP']
  const r = runFleet(root, ['w1', 'w2', 'w3', '--parallel', '3'], { w1: slow, w2: slow, w3: slow })
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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

test('a feature already underway continues on its own branch, in the lane it is in', () => {
  const root = makeRepo(['u'])
  git(root, 'switch', '-q', '-c', 'feat/u')
  writeFileSync(join(root, 'docs/features/u/MANIFEST.md'), 'size: md\nstate: built\nready: yes 2026-09-26 abc\nbranch: feat/u\nnext: x\n')
  git(root, 'commit', '-qam', 'u built')
  git(root, 'switch', '-q', 'main')
  git(root, 'merge', '-q', '--ff-only', 'feat/u')
  const r = runFleet(root, ['u'], { u: ['verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  assert.equal(existsSync(`${root}-wt/a`), false)
  assert.equal(git(root, 'branch', '--list', 'builder/a'), '')
  assert.equal(git(root, 'stash', 'list'), '', 'test output is restored, not stashed')
  assert.doesNotMatch(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /was kept/)
})

test('FLEET_KEEP_WORKSPACES=1: a landed feature\'s build workspace is kept in .builder/kept/<feature> as its worktree goes; without it, it goes too', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['TOUCH:.builder/a/ledger.md:audited', ...HAPPY.slice(1)] }, { FLEET_KEEP_WORKSPACES: '1' })
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
  const p = assertLanded(r, 'p')
  assert.equal(p.branch, 'builder/p')
  assert.equal(p.runs, 4)
})

test('a manifest branch: before building is the spec branch, not a build branch', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: audited\nbranch: specs/batch\nnext: x\n')
  git(root, 'commit', '-qam', 'a audited on the spec branch')
  const r = runFleet(root, ['a', '--dry-run'], {})
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
    assert.equal(r.status, 0, r.stderr)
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
  for (let i = 0; i < 40 && alive(); i++) await new Promise((r) => setTimeout(r, 50))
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
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^fleet started detached \(pid (\d+)\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status$/m)
  const pid = Number(/pid (\d+)/.exec(r.stdout)[1])
  // Its own session: a process-group leader, so the shell or agent that ran the launch can end
  // without taking the fleet with it.
  assert.equal(execFileSync('ps', ['-o', 'pgid=', '-p', String(pid)], { encoding: 'utf8' }).trim(), String(pid))
  // The launch returned before the fleet took its lock: wait for the landing itself.
  for (let i = 0; i < 600 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(archiveOf(root).a, `a did not land: ${readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').slice(-800)}`)
})

test('F1: on macOS a detached fleet is kept awake by caffeinate until it ends — and says so; BUILDER_CAFFEINATE=0 does not', { skip: process.platform !== 'darwin' }, async () => {
  const root = makeRepo(['a'])
  // Out of node --test's reach (NODE_TEST_CONTEXT), as a person's fleet is; no desktop notices from a test.
  const env = { NODE_TEST_CONTEXT: '', BUILDER_NOTIFY: '0' }
  const r = runFleet(root, ['a', '--detach'], { a: HAPPY.map((s) => `SLOW:${s}`) }, env)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^fleet started detached \(pid (\d+)\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status · kept awake by caffeinate until it ends$/m)
  const pid = Number(/pid (\d+)/.exec(r.stdout)[1])
  const awake = () => execFileSync('ps', ['-Ao', 'args='], { encoding: 'utf8' }).split('\n').some((l) => l.trim() === `/usr/bin/caffeinate -is -w ${pid}`)
  for (let i = 0; i < 50 && !awake(); i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(awake(), '/usr/bin/caffeinate -is -w <fleet pid> runs beside the fleet')
  assert.ok((JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).notes ?? []).includes('the fleet keeps the Mac awake (caffeinate) until it ends'))
  for (let i = 0; i < 600 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(archiveOf(root).a, `a did not land: ${readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').slice(-800)}`)
  for (let i = 0; i < 50 && awake(); i++) await new Promise((res) => setTimeout(res, 100))
  assert.ok(!awake(), 'caffeinate ends with the fleet')
  assert.ok(!(JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).notes ?? []).some((n) => /caffeinate/.test(n)), 'the note goes when the fleet ends')

  const off = makeRepo(['b'])
  const q = runFleet(off, ['b', '--detach'], { b: HAPPY }, { ...env, BUILDER_CAFFEINATE: '0' })
  assert.equal(q.status, 0, q.stderr)
  assert.match(q.stdout, /^fleet started detached \(pid \d+\) — output in \.builder\/fleet\/fleet\.out · \/builder:fleet:status$/m)
})

test('no agent_walk block refuses with the fix', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, '.claude/builder.md'), '---\nproject: t\napps:\n  - name: app\n    path: app/\n    role: app\n---\n')
  const r = runFleet(root, ['a'], {})
  assert.equal(r.status, 2)
  assert.match(r.stderr, /\/builder:init --update/)
})

// ---- the walk env: copy, setup, env, start, smoke ------------------------------------------

test('copy brings untracked files into a new worktree; a missing path is noted', () => {
  const root = makeRepo(['a'], { lines: ['copy: .env.local, secrets, missing.txt'] })
  writeFileSync(join(root, '.env.local'), 'KEY=1\n')
  mkdirSync(join(root, 'secrets/deep'), { recursive: true })
  writeFileSync(join(root, 'secrets/deep/k'), 'shh\n')
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  const wt = r.fleet.features.a.worktree
  assert.equal(readFileSync(join(wt, '.env.local'), 'utf8'), 'KEY=1\n')
  assert.equal(readFileSync(join(wt, 'secrets/deep/k'), 'utf8'), 'shh\n')
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /missing\.txt/)
})

test('copy never overwrites a tracked file', () => {
  const root = makeRepo(['a'], { lines: ['copy: app, extra.txt'] })
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/tracked.txt'), 'committed\n')
  git(root, 'add', 'app/tracked.txt')
  git(root, 'commit', '-qm', 'tracked')
  writeFileSync(join(root, 'app/tracked.txt'), 'local edit\n')
  writeFileSync(join(root, 'app/untracked.txt'), 'local only\n')
  writeFileSync(join(root, 'extra.txt'), 'extra\n')
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  const wt = r.fleet.features.a.worktree
  assert.equal(readFileSync(join(wt, 'app/tracked.txt'), 'utf8'), 'committed\n')
  assert.equal(readFileSync(join(wt, 'app/untracked.txt'), 'utf8'), 'local only\n')
  assert.equal(readFileSync(join(wt, 'extra.txt'), 'utf8'), 'extra\n')
})

test('setup runs once per new worktree, not again when the worktree is reused', () => {
  const root = makeRepo(['a'])
  // setup's command names a file under the repo, so the repo path is needed first — write it in.
  const count = join(root, '.stub/setup-count')
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', `agent_walk:\n  setup: pwd >> ${count}\n`))
  git(root, 'commit', '-qam', 'setup')
  const scenario = { a: ['audited', 'BLOCK:wait'] }
  const first = runFleet(root, ['a'], scenario)
  assert.equal(first.fleet.features.a.status, 'parked', first.stderr)
  runFleet(root, [], scenario)
  const lines = readFileSync(count, 'utf8').trim().split('\n')
  assert.equal(lines.length, 1, 'setup ran once')
  assert.equal(realpathSync(lines[0]), realpathSync(first.fleet.features.a.worktree), 'in the worktree')
})

test('a copy that throws still leaves setup owed, so the next run does it', { skip: process.getuid?.() === 0 && 'root reads a chmod 000 file' }, () => {
  const root = makeRepo(['a'])
  const count = join(root, '.stub/setup-count')
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', `agent_walk:\n  copy: locked.txt\n  setup: pwd >> ${count}\n`))
  git(root, 'commit', '-qam', 'copy+setup')
  const locked = join(root, 'locked.txt')
  writeFileSync(locked, 'secret\n')
  chmodSync(locked, 0o000)
  const scenario = { a: ['audited', 'BLOCK:wait'] }
  const first = runFleet(root, ['a'], scenario)
  chmodSync(locked, 0o644)
  assert.equal(first.fleet.features.a.status, 'failed', first.stderr)
  assert.match(first.fleet.features.a.reason, /^worktree: /)
  assert.ok(!existsSync(count), 'setup did not run past a failed copy')
  runFleet(root, [], scenario)
  assert.equal(readFileSync(count, 'utf8').trim().split('\n').length, 1, 'setup ran on the re-run')
})

test('a failed setup fails the feature, naming the setup log', () => {
  const root = makeRepo(['a'], { lines: ['setup: echo nope; exit 4'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.a.status, 'failed')
  assert.match(r.fleet.features.a.reason, /^setup failed — see .*a-setup\.log$/)
  assert.match(readFileSync(join(root, '.builder/fleet/logs/a-setup.log'), 'utf8'), /nope/)
  assert.equal(r.calls.length, 0, 'no claude run')
  assert.equal(r.fleet.features.a.setupOwed, true, 'setup stays owed on disk, so a re-run retries it')
})

test('env reaches walk-lane claude children with {feature} filled in, never build-lane ones; CLAUDE_PROJECT_DIR stays out', () => {
  const root = makeRepo(['a'], { lines: ['env: WALK_MARK=x-{feature} OTHER="y z"'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.endsWith('project_dir=-')), starts.join('\n'))
  const walk = starts.filter((l) => l.startsWith('start a walk '))
  const build = starts.filter((l) => l.startsWith('start a build '))
  assert.ok(walk.length > 0 && build.length > 0, starts.join('\n'))
  assert.ok(walk.every((l) => l.includes(' walk_mark=x-a ')), walk.join('\n'))
  assert.ok(build.every((l) => l.includes(' walk_mark=- ')), build.join('\n'))
})

test('worktree_env reaches every lane with {feature} filled in; env still only the walk lane', () => {
  const root = makeRepo(['a'], { lines: ['worktree_env: WT_MARK=db-{feature}', 'env: WALK_MARK=x-{feature}'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.includes(' wt_mark=db-a ')), starts.join('\n'))
  assert.ok(starts.filter((l) => l.startsWith('start a build ')).every((l) => l.includes(' walk_mark=- ')), starts.join('\n'))
  assert.ok(starts.filter((l) => l.startsWith('start a walk ')).every((l) => l.includes(' walk_mark=x-a ')), starts.join('\n'))
})

// ---- D14: a test database per worktree ----------------------------------------------------------
const DB_VERIFY = 'verify:\n  workers: 1\n  db: { kind: postgres, url: "postgres://u@localhost:5432/app" }\n  checks:\n    no-red: { run: "true", tiers: [merge] }'
const SHARED_NOTE = "parallel 1: the verifier's test database is shared — set agent_walk.test_db_env (or a {feature} database in worktree_env) to build in parallel"

test('a verify.db with no per-worktree database builds one at a time, and says why', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, DB_VERIFY)
  const dry = runFleet(root, ['a', 'b', '--dry-run'], {})
  assert.equal(dry.status, 0, dry.stderr)
  assert.ok(dry.stdout.includes(SHARED_NOTE), dry.stdout)
  assert.match(dry.stdout, /build lane: {2}1 at a time/)
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assert.ok((r.fleet.notes ?? []).includes(SHARED_NOTE), JSON.stringify(r.fleet.notes))
  // --parallel on the command line is held to one too, and the note says what was asked.
  const asked = runFleet(root, ['a', 'b', '--dry-run', '--parallel', '4'], {})
  assert.ok(asked.stdout.includes(SHARED_NOTE.replace('parallel 1:', 'parallel 1 (asked 4):')), asked.stdout)
})

test('test_db_env, or a {feature} database in worktree_env, keeps builds in parallel with a verify.db — no note', () => {
  for (const lines of [['test_db_env: DATABASE_URL'], ['worktree_env: DATABASE_URL=postgres://u@localhost:5432/app_{feature}']]) {
    const root = makeRepo(['a', 'b'], { lines })
    withVerify(root, DB_VERIFY)
    const dry = runFleet(root, ['a', 'b', '--dry-run'], {})
    assert.equal(dry.status, 0, dry.stderr)
    assert.ok(!dry.stdout.includes('parallel 1:'), dry.stdout)
    assert.match(dry.stdout, /build lane: {2}3 at a time/)
  }
})

/**
 * A psql that only says what it was asked, in `<root>-psql.log`: the fleet's create, drop and list,
 * and the verifier's own. It remembers what it created and dropped: a list query answers with those
 * still there, and a stale lane database of this checkout (its root tag read back from the query);
 * `failDrop` makes the DROP of that stale one fail.
 */
function fakePsql(root, { failDrop = false } = {}) {
  const log = join(root, '..', `${basename(root)}-psql.log`)
  const bin = join(root, '..', `${basename(root)}-bin`)
  mkdirSync(bin, { recursive: true })
  const body = [
    '#!/usr/bin/env node',
    "const { appendFileSync, readFileSync, writeFileSync, existsSync } = require('node:fs')",
    "const a = process.argv.slice(2).join(' ')",
    `appendFileSync(${JSON.stringify(log)}, 'psql ' + a + '\\n')`,
    `const db = ${JSON.stringify(log + '.dbs')}`,
    "const have = new Set(existsSync(db) ? readFileSync(db, 'utf8').split('\\n').filter(Boolean) : [])",
    "const name = /DATABASE (?:IF EXISTS )?\"([^\"]+)\"/.exec(a)?.[1]",
    "if (name && /CREATE DATABASE/.test(a)) have.add(name)",
    "if (name && /DROP DATABASE/.test(a) && !/_gone_/.test(name)) have.delete(name)",
    "writeFileSync(db, [...have].join('\\n'))",
    "const tag = /_ln\\\\_([0-9a-f]{6})\\\\_/.exec(a)",
    "if (/SELECT datname/.test(a) && tag) console.log([...have].filter((n) => n.includes('_ln_' + tag[1] + '_')).concat('app_ln_' + tag[1] + '_gone_deadbeef').join('\\n'))",
    `if (${failDrop} && /DROP DATABASE .*_gone_deadbeef/.test(a)) process.exit(1)`,
  ]
  writeFileSync(join(bin, 'psql'), body.join('\n') + '\n', { mode: 0o755 })
  return { env: { PATH: `${bin}:${process.env.PATH}` }, lines: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []) }
}
const LANE = (x) => `app_ln_[0-9a-f]{6}_${x}_[0-9a-f]{8}`

test('test_db_env points every lane of a worktree at its own database on verify.db’s server — never the launching shell’s', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: WT_MARK'] })
  withVerify(root, DB_VERIFY)
  const psql = fakePsql(root)
  const r = runFleet(root, ['a'], { a: HAPPY }, { ...psql.env, WT_MARK: 'postgres://elsewhere:5432/staging' })
  assert.equal(r.status, 0, r.stderr)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.ok(starts.some((l) => l.startsWith('start a build ')) && starts.some((l) => l.startsWith('start a walk ')), starts.join('\n'))
  assert.ok(starts.every((l) => new RegExp(` wt_mark=postgres://u@localhost:5432/${LANE('a')} `).test(l)), starts.join('\n'))
  assert.ok(!psql.lines().some((l) => /elsewhere|staging/.test(l)), psql.lines().join('\n'))
})

test('test_db_env with a postgres verify.db: the lane database is dropped, created and migrated with the worktree — the lane URL in the migrate’s env — and dropped when it lands; a stale one is reaped', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  const psql = fakePsql(root)
  const out = join(root, '..', `${basename(root)}-migrate.log`)
  // A compound prepare: a shell prefix would reach only its first part.
  withVerify(root, DB_VERIFY.replace('url: "postgres://u@localhost:5432/app" }', `url: "postgres://u@localhost:5432/app", prepare: "true && echo migrate $DATABASE_URL $LANE_DB >> ${out}" }`))
  const r = runFleet(root, ['a'], { a: HAPPY }, psql.env)
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  const lines = psql.lines()
  const at = (re) => lines.findIndex((l) => re.test(l))
  const first = at(new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}"`))
  const create = at(new RegExp(`^psql postgres://u@localhost:5432/app .*CREATE DATABASE "${LANE('a')}"$`))
  const last = lines.findLastIndex((l) => new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}" WITH \\(FORCE\\)$`).test(l))
  assert.ok(first >= 0 && create > first && last > create, lines.join('\n'))
  assert.match(readFileSync(out, 'utf8'), new RegExp(`^migrate postgres://u@localhost:5432/${LANE('a')} postgres://u@localhost:5432/${LANE('a')}$`, 'm'))
  // The reaper: a lane database of this checkout with no worktree is dropped, at the start and the end.
  assert.ok(lines.filter((l) => /DROP DATABASE IF EXISTS "app_ln_[0-9a-f]{6}_gone_deadbeef"/.test(l)).length >= 2, lines.join('\n'))
})

test('test_db_env: a reused worktree whose row names no database gets one — and a drop that fails says so without the password', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  withVerify(root, DB_VERIFY.replace('postgres://u@localhost', 'postgres://u:s3cret@localhost'))
  const psql = fakePsql(root, { failDrop: true })
  const first = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] }, psql.env)
  assert.ok(first.fleet.features.a.worktree && first.fleet.features.a.laneDb, JSON.stringify(first.fleet.features.a))
  // As a row from before test_db_env: the worktree is there, the database is not recorded.
  const fj = join(root, '.builder/fleet/fleet.json')
  const j = JSON.parse(readFileSync(fj, 'utf8'))
  delete j.features.a.laneDb
  writeFileSync(fj, JSON.stringify(j))
  const creates = () => psql.lines().filter((l) => new RegExp(`CREATE DATABASE "${LANE('a')}"`).test(l)).length
  const before = creates()
  const mark = psql.lines().length
  const again = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop again'] }, psql.env)
  assert.equal(creates(), before + 1, psql.lines().join('\n'))
  // The reaper listed a's database — its worktree is there — and kept it: a's only drop is the prepare's own.
  const run2 = psql.lines().slice(mark)
  assert.ok(run2.some((l) => /SELECT datname/.test(l)), run2.join('\n'))
  assert.equal(run2.filter((l) => new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}"`).test(l)).length, 1, run2.join('\n'))
  // The reaper's drop failed: the note names the database and the command, the password hidden.
  const notes = (again.fleet.notes ?? []).join('\n')
  assert.match(notes, /the stale test database app_ln_[0-9a-f]{6}_gone_deadbeef could not be dropped — drop it by hand: psql 'postgres:\/\/u:\*\*\*@localhost/)
  assert.doesNotMatch(notes + again.stderr + again.stdout, /s3cret/)
})

test('test_db_env: a migration that reaches the worktree after its database was made makes it again at the next run', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  withVerify(root, DB_VERIFY.replace('url: "postgres://u@localhost:5432/app" }', 'url: "postgres://u@localhost:5432/app", inputs: [db/migrations] }'))
  const psql = fakePsql(root)
  const r = runFleet(root, ['a'], { a: ['audited', 'COMMIT:db/migrations/001.sql:planned', 'NOOP', 'BLOCK:stop here'] }, psql.env)
  assert.equal(r.fleet.features.a.status, 'parked', JSON.stringify(r.fleet.features.a))
  const creates = psql.lines().filter((l) => new RegExp(`CREATE DATABASE "${LANE('a')}"`).test(l)).length
  assert.equal(creates, 2, `made with the worktree, and again once 001.sql was in it:\n${psql.lines().join('\n')}`)
})

test('test_db_env with no verify.db refuses to start, naming the variable', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: DATABASE_URL'] })
  const r = runFleet(root, ['a'], { a: HAPPY }, { DATABASE_URL: 'postgres://h/app' })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /agent_walk\.test_db_env: DATABASE_URL needs a verify\.db \(kind postgres, with a url\) — the fleet makes each worktree's database on that server\. Add verify\.db, or remove test_db_env\./)  // A verify: block that does not load is named, not taken for a missing one.
  withVerify(root, 'verify:\n  db: { kind: mysql, url: "mysql://h/app" }\n  checks:\n    ok: { run: "true", tiers: [merge] }')
  const broken = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(broken.status, 2)
  assert.match(broken.stderr, /needs a verify\.db .* The verify: block does not load: verify\.db: kind postgres with a url/)
})

// ---- D15: generated files and after_land --------------------------------------------------------
/** A repo whose config names gen/* as generated: generated.command lists app/ into gen/index.txt. */
function withGenerated(root) {
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', 'generated:\n  paths: gen/*\n  command: mkdir -p gen && ls app | sort > gen/index.txt\nagent_walk:\n'))
  git(root, 'commit', '-qam', 'generated block')
}

test('D15: two features that both change a generated file land with no agent resolving it — the file is made again by generated.command', () => {
  const root = makeRepo(['a', 'b'])
  withGenerated(root)
  const tail = ['COMMIT:gen/index.txt:READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${JSON.stringify(r.fleet.features)}\n${(r.fleet.notes ?? []).join('\n')}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.ok(!r.calls.some((l) => /^resolve /.test(l)), `no agent ran to resolve a conflict:\n${r.calls.join('\n')}`)
  assert.equal(git(root, 'show', 'main:gen/index.txt'), 'a.txt\nb.txt', 'regenerated from both features’ code')
  assert.ok((r.fleet.notes ?? []).some((n) => /regenerated gen\/index\.txt \(generated\.command\) — no agent needed/.test(n)), JSON.stringify(r.fleet.notes))
})

test('D15: two features whose changes to one generated file merge cleanly land it as generated.command makes it — never a text merge', () => {
  const root = makeRepo(['a', 'b'])
  withGenerated(root)
  // A generated file both will change, far apart: a prepends, b appends, and git merges them cleanly.
  mkdirSync(join(root, 'gen'))
  writeFileSync(join(root, 'gen/index.txt'), '1\n2\n3\n4\n5\n6\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'gen file')
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:PREPEND:gen/index.txt:building', ...tail], b: ['COMMIT:app/b.txt:APPEND:gen/index.txt:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${JSON.stringify(r.fleet.features)}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.equal(git(root, 'show', 'main:gen/index.txt'), 'a.txt\nb.txt', 'what generated.command makes from both, not the two edits merged')
})

test('D15: a generated file one feature changes and the other deletes resolves with no agent — what generated.command makes lands', () => {
  const root = makeRepo(['a', 'b'])
  withGenerated(root)
  mkdirSync(join(root, 'gen'))
  writeFileSync(join(root, 'gen/index.txt'), 'old\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'gen file')
  const tail = ['built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', 'COMMIT:gen/index.txt:READY-PENDING', ...tail], b: ['COMMIT:app/b.txt:building', 'DELETE:gen/index.txt:READY-PENDING', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.status, 0, `${r.stderr}\n${JSON.stringify(r.fleet.features)}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.ok(!r.calls.some((l) => /^resolve /.test(l)), `no agent ran to resolve a conflict:\n${r.calls.join('\n')}`)
  assert.equal(git(root, 'show', 'main:gen/index.txt'), 'a.txt\nb.txt')
})

test('D15: what generated.command changes outside generated.paths is put back, named in a note — never committed', () => {
  const root = makeRepo(['a', 'b'])
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', 'generated:\n  paths: gen/*\n  command: mkdir -p gen && ls app | sort > gen/index.txt && echo touched >> app/stray.txt\nagent_walk:\n'))
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/stray.txt'), 'kept\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'generated block and a tracked file')
  const tail = ['COMMIT:gen/index.txt:READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.status, 0, `${r.stderr}\n${JSON.stringify(r.fleet.features)}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.equal(git(root, 'show', 'main:app/stray.txt'), 'kept', 'the stray edit was never committed')
  // Whichever lands second merges the first's generated file and regenerates: its worktree is named.
  assert.ok((r.fleet.notes ?? []).some((n) => /^generated\.command changed app\/stray\.txt outside generated\.paths in [ab]'s worktree — put back; only generated paths are committed$/.test(n)), JSON.stringify(r.fleet.notes))
})

test('D15: a commit of generated files only after an agent sign-off is not new code — no re-walk', () => {
  const root = makeRepo(['a'])
  withGenerated(root)
  const r = runFleet(root, ['a'], { a: [...BUILT, 'SIGNOFF', 'COMMIT:gen/index.txt:verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  assert.ok(!(r.fleet.notes ?? []).some((n) => /changed since its agent sign-off/.test(n)), JSON.stringify(r.fleet.notes))
  assert.equal(r.calls.filter((l) => /^start a walk .* SIGNOFF /.test(l)).length, 1, r.calls.join('\n'))
})

test('D15: agent_walk.after_land runs in the main checkout once per landing; a failing one is a note', () => {
  const out = join(tmpdir(), `after-land-${process.pid}-${Date.now()}`)
  const root = makeRepo(['a', 'b'], { lines: [`after_land: pwd >> ${out}; echo {feature} >> ${out}`] })
  const r = runFleet(root, ['a', 'b'], { a: HAPPY, b: HAPPY }, {}, { timeout: 120000 })
  assert.equal(r.status, 0, r.stderr)
  const lines = readFileSync(out, 'utf8').trim().split('\n')
  assert.equal(lines.length, 4, lines.join('\n'))
  assert.deepEqual([lines[0], lines[2]].map((l) => realpathSync(l)), [realpathSync(root), realpathSync(root)])
  assert.deepEqual([lines[1], lines[3]].sort(), ['a', 'b'])

  // A group lands as one merge: after_land runs once for it.
  const gout = join(tmpdir(), `after-land-g-${process.pid}-${Date.now()}`)
  const grp = makeRepo(['g1', 'g2'], { lines: [`after_land: echo {feature} >> ${gout}`] })
  plannedWith(grp, { g1: ['app/shared.txt'], g2: ['app/shared.txt'] })
  const gtail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const g = runFleet(grp, ['g1', 'g2'], { g1: ['COMMIT:app/shared.txt:building', ...gtail], g2: ['COMMIT:app/g2.txt:building', ...gtail] }, {}, { timeout: 120000 })
  assert.equal(g.status, 0, g.stderr)
  assert.deepEqual(readFileSync(gout, 'utf8').trim().split('\n'), ['g2'], 'once, for the merge through the tip')

  const bad = makeRepo(['c'], { lines: ['after_land: exit 3'] })
  const q = runFleet(bad, ['c'], { c: HAPPY })
  assert.equal(q.status, 0, q.stderr)
  assertLanded(q, 'c')
  assert.ok((q.fleet.notes ?? []).some((n) => /^agent_walk\.after_land failed after c landed — see .*after-land\.log$/.test(n)), JSON.stringify(q.fleet.notes))
})

test('setup sees worktree_env and gets {feature} filled in', () => {
  const root = makeRepo(['a'], { lines: ['worktree_env: WT_MARK=db-{feature}', 'setup: echo "${WT_MARK:-unset} {feature}" > setup-wt-env'] })
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  assert.equal(readFileSync(join(r.fleet.features.a.worktree, 'setup-wt-env'), 'utf8'), 'db-a a\n')
})

/** A feature underway on its own branch, recorded on main, with main then moving on. */
function laggingBranch(root, feature, edits = () => {}) {
  git(root, 'switch', '-q', '-c', `feat/${feature}`)
  writeFileSync(join(root, `docs/features/${feature}/MANIFEST.md`), `size: md\nstate: building\nbranch: feat/${feature}\nnext: x\n`)
  writeFileSync(join(root, 'shared.txt'), 'base\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', `${feature} building`)
  git(root, 'switch', '-q', 'main')
  git(root, 'merge', '-q', '--ff-only', `feat/${feature}`)
  edits()
  writeFileSync(join(root, 'moved.txt'), 'main moved on\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'main moved')
}

test('a pool-lane run starts on the latest target: a branch that lags main gets main merged in first', () => {
  const root = makeRepo(['u'])
  laggingBranch(root, 'u')
  const r = runFleet(root, ['u'], { u: ['BLOCK:stop here'] })
  assert.equal(r.fleet.features.u.status, 'parked', r.stderr)
  assert.equal(r.fleet.features.u.branch, 'feat/u')
  assert.ok(existsSync(join(r.fleet.features.u.worktree, 'moved.txt')), "main's commit is in the worktree before the run")
  assert.match(git(r.fleet.features.u.worktree, 'log', '--oneline', '-3'), /main moved/)
})

test('sync runs in the worktree after a target merge that brought new commits, with worktree_env and {feature}', () => {
  const root = makeRepo(['u'], { lines: ['worktree_env: WT_MARK=db-{feature}', 'sync: echo "$WT_MARK {feature}" >> synced'] })
  laggingBranch(root, 'u')
  const r = runFleet(root, ['u'], { u: ['BLOCK:stop here'] })
  assert.equal(r.fleet.features.u.status, 'parked', r.stderr)
  assert.equal(readFileSync(join(r.fleet.features.u.worktree, 'synced'), 'utf8'), 'db-u u\n', 'ran once, after the one merge')
  assert.ok(existsSync(join(root, '.builder/fleet/logs/u-sync.log')))
})

test('a failing sync parks the feature naming its log; a target already merged runs no sync', () => {
  const root = makeRepo(['u'], { lines: ['sync: echo nope >&2; exit 4'] })
  laggingBranch(root, 'u')
  const r = runFleet(root, ['u'], { u: HAPPY })
  assert.equal(r.fleet.features.u.status, 'parked')
  assert.match(r.fleet.features.u.reason, /agent_walk\.sync failed after merging main \(see .*u-sync\.log\) — next: make agent_walk\.sync pass/)
  assert.equal(r.calls.length, 0)
  const quiet = makeRepo(['a'], { lines: ['sync: touch synced'] })
  const q = runFleet(quiet, ['a'], { a: ['audited', 'BLOCK:wait'] })
  assert.equal(existsSync(join(q.fleet.features.a.worktree, 'synced')), false, 'no merge, no sync')
})

/** laggingBranch, with the branch and main both editing shared.txt. */
function conflictingBranch(root, feature) {
  laggingBranch(root, feature, () => {
    git(root, 'switch', '-q', `feat/${feature}`)
    writeFileSync(join(root, 'shared.txt'), 'theirs\n')
    git(root, 'commit', '-qam', `${feature} edits shared`)
    git(root, 'switch', '-q', 'main')
    writeFileSync(join(root, 'shared.txt'), 'ours\n')
  })
}

test('a target sync that conflicts goes to an agent run, and the feature carries on to merged', () => {
  const root = makeRepo(['u'])
  conflictingBranch(root, 'u')
  const r = runFleet(root, ['u'], { u: HAPPY })
  assertLanded(r, 'u')
  assert.equal(r.calls[0], 'resolve u RESOLVE', 'the conflict is resolved before the first pipeline run')
  // The verifier tests a commit: the merge is committed first, or the phase tier tests the pre-merge HEAD.
  const prompt = readFileSync(join(root, '.stub', 'u.resolve-prompt.txt'), 'utf8')
  assert.ok(prompt.indexOf('git commit') >= 0 && prompt.indexOf('git commit') < prompt.indexOf('verify.mjs request . HEAD --tier phase'), 'commit the merge, then request the phase tier')
  assert.match(prompt, /follow-up commits/)
  assert.equal(readFileSync(join(root, 'shared.txt'), 'utf8'), 'theirs\nours\n', 'both sides landed on main')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(u\): agent-verified/)
})

test('a conflict two agent runs leave unresolved parks, the merge backed out', () => {
  const root = makeRepo(['u'])
  conflictingBranch(root, 'u')
  const r = runFleet(root, ['u'], { u: HAPPY, 'u:resolve': ['NOOP', 'ABORT'] })
  assert.equal(r.fleet.features.u.status, 'parked')
  assert.match(r.fleet.features.u.reason, /merging main \(what other features merged\) conflicted and two agent runs could not resolve it \(see .*u-02\.log\) — next: finish the merge in .* and commit it, then \/builder:agent$/)
  assert.deepEqual(r.calls, ['resolve u NOOP', 'resolve u ABORT'], 'an aborted merge is started again for the second run; no pipeline run follows')
  const wt = r.fleet.features.u.worktree
  assert.equal(git(wt, 'status', '--porcelain', '--untracked-files=no'), '', 'no half-merged tree is left behind')
})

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

// The walk env for the start/smoke tests: a tiny server on a port the test picks, which writes
// its pid once listening and exits on SIGTERM; smoke connects to that port.
const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
async function walkEnvRepo(feature, { smoke, extra = [], manifest = [] } = {}) {
  const port = await freePort()
  const scratch = mkdtempSync(join(tmpdir(), 'fleet-env-'))
  const server = join(scratch, 'server.mjs')
  const pidFile = join(scratch, 'start.pid')
  writeFileSync(
    server,
    `import { createServer } from 'node:net'\nimport { writeFileSync } from 'node:fs'\n` +
      `const s = createServer((c) => c.end()).listen(Number(process.env.WALK_PORT), '127.0.0.1', () => writeFileSync(process.env.WALK_PID, String(process.pid)))\n` +
      `process.on('SIGTERM', () => s.close(() => process.exit(0)))\n`
  )
  const probe = join(scratch, 'smoke.mjs')
  writeFileSync(
    probe,
    `import { connect } from 'node:net'\n` +
      `connect(Number(process.env.WALK_PORT), '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))\n`
  )
  const root = makeRepo([feature].flat(), {
    lines: [`env: WALK_PORT=${port} WALK_PID=${pidFile}`, `start: echo up >> ${join(scratch, 'starts')}; exec node ${server}`, `smoke: ${smoke ?? `node ${probe}`}`, ...extra],
    manifest,
  })
  return { root, pidFile, starts: () => (existsSync(join(scratch, 'starts')) ? readFileSync(join(scratch, 'starts'), 'utf8').trim().split('\n').length : 0) }
}
const FAST = { FLEET_SMOKE_INTERVAL_MS: '100' }

test('start and smoke bring up a walk env for the walk, and it is gone afterwards', async () => {
  const { root, pidFile } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: HAPPY }, FAST)
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 's')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  assert.equal(alive(pid), false, 'the start process is gone')
  assert.ok(existsSync(join(root, '.builder/fleet/logs/_archive/s/s-start.log')), 'start output is logged')
})

test('with a walk env of its own, verify runs in the pool even one walk at a time — never beside the env', async () => {
  const { root } = await walkEnvRepo('s')
  const r = runFleet(root, ['s'], { s: HAPPY }, { ...FAST, FLEET_WALK_BATCH: '1' })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 's')
  const lanes = r.calls.filter((l) => l.startsWith('start')).map((l) => l.split(' ')[2])
  // readiness and the walk in the walk lane; the sign-off hands verify and ship to the pool.
  assert.deepEqual(lanes, ['build', 'build', 'build', 'build', 'walk', 'walk', 'build', 'build'])
})

test('the walk env is proved once at launch, in a throwaway worktree that is gone afterwards; a failure is a note', async () => {
  const ok = await walkEnvRepo('s')
  const r = runFleet(ok.root, ['s'], { s: HAPPY }, FAST)
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
  assert.ok(!r.fleet.notes.some((n) => n === old || n === sw || /launch check failed on main/.test(n)), JSON.stringify(r.fleet.notes))
  assert.deepEqual(r.fleet.wrapNotes, [sw])
  const status = readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8')
  assert.doesNotMatch(status, /text-activity|feature\/memo/)
})

test('env cannot put CLAUDE_PROJECT_DIR back; the fleet notes it was ignored', () => {
  const root = makeRepo(['a'], { lines: ['env: CLAUDE_PROJECT_DIR=/tmp/nope WALK_MARK=x'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.endsWith('project_dir=-')), starts.join('\n'))
  const walk = starts.filter((l) => l.startsWith('start a walk '))
  assert.ok(walk.length > 0 && walk.every((l) => l.includes(' walk_mark=x ')), walk.join('\n'))
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /agent_walk\.env may not set CLAUDE_PROJECT_DIR.*ignored/)
})

function program(root, children, deps) {
  mkdirSync(join(root, 'docs/features/big'))
  writeFileSync(join(root, 'docs/features/big/MANIFEST.md'), `tier: program\nnext: x\n${children.map((c) => `child: ${c} — spec`).join('\n')}\n`)
  const rows = children.map((c, i) => `| ${i + 1} | ${c} | md | app | x | ${deps[c] ?? '—'} |`).join('\n')
  writeFileSync(join(root, 'docs/features/big/PROGRAM.md'), `# big — program\n\n## Children\n| # | Feature (folder) | Size | Apps | One line | Depends on |\n|---|---|---|---|---|---|\n${rows}\n`)
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'program')
}

// Group lanes (D4): a child whose dependency is in the same run joins its group — it plans beside it,
// stacks on its built branch, and lands after it — instead of waiting for it to merge.
test('a program chain runs to the end in one fleet run: the child joins its dependency\'s group and the two land together', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: 'api' })
  const dry = runFleet(root, ['api', 'ui', '--dry-run'], {})
  assert.match(dry.stdout, /✓ api → builder\/api/)
  assert.match(dry.stdout, /✓ ui → builder\/ui — ui joins api's group \(declared: Depends on api\)/)
  const r = runFleet(root, ['api', 'ui'], { api: HAPPY, ui: HAPPY }, {}, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'api')
  assertLanded(r, 'ui')
  // No member lands alone (D9): the group lands as one merge, through its tip.
  const merges = git(root, 'log', '--format=%s', '--first-parent', 'main').split('\n').filter((l) => /^merge\(/.test(l))
  assert.deepEqual(merges, ['merge(api, ui): agent-verified, not human-tested'])
})

test('a child whose dependency parks is parked too, saying why', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: '#1' })
  const r = runFleet(root, ['api', 'ui'], { api: ['audited', 'BLOCK:needs a human'], ui: ['audited', 'PLAN:app/ui.txt:planned', 'building'] }, {}, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.fleet.features.api.status, 'parked')
  assert.equal(r.fleet.features.ui.status, 'parked')
  assert.equal(r.fleet.features.ui.reason, 'waits on api (parked) to build first (group g-api), which it never did — next: settle api, then pick both in /builder:agent')
  assert.ok(!r.calls.some((l) => l.startsWith('start ui ') && l.split(' ')[4] === 'building'), 'ui never built')
})

// ---- group lanes (docs/specs/2026-11-14-group-lanes-design.md, D3–D7, D16) ----------------------
const planOf = (feature, paths) => `# ${feature} — plan\n\n### Task 1: ${feature}\n\n**Files:**\n${paths.map((p) => `- Modify: \`${p}\``).join('\n')}\n\n- [ ] Step 1: build it\n`
/** Features already planned in the repo, with a go-ahead and a PLAN.md naming `paths[feature]`. */
function plannedWith(root, paths) {
  for (const [feature, list] of Object.entries(paths)) {
    writeFileSync(join(root, `docs/features/${feature}/MANIFEST.md`), 'size: md\nstate: planned\ngo-ahead: auto (recommended) 2026-11-14\nnext: x\n')
    writeFileSync(join(root, `docs/features/${feature}/PLAN.md`), planOf(feature, list))
  }
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'planned')
}
const stepOf = (l) => l.split(' ')[4]
/** The index of the `end` line of a feature's run that applied `step`. */
const endOfStep = (calls, feature, step) => {
  const at = calls.findIndex((l) => l.startsWith(`start ${feature} `) && stepOf(l) === step)
  return at < 0 ? -1 : calls.findIndex((l, i) => i > at && l.startsWith(`end ${feature} `))
}
const shaOf = (root, subject) => git(root, 'log', 'main', '--format=%H', '-F', `--grep=${subject}`).split('\n')[0]

test('two planned features whose plans share a path stack in one lane: the second builds only once the first is built, on top of its commits', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  // Built is the build lane done — walk readiness is the walk lane's, earned once on the group's tip (D8).
  const aBuilt = endOfStep(r.calls, 'a', 'READY-PENDING')
  const bBuilds = r.calls.findIndex((l) => l.startsWith('start b build '))
  assert.ok(aBuilt >= 0 && bBuilds > aBuilt, `b's build starts after a is built:\n${r.calls.join('\n')}`)
  // b's worktree held a's commits when it built: a's code commit is an ancestor of b's.
  execFileSync('git', ['merge-base', '--is-ancestor', shaOf(root, 'stub: a commits app/shared.txt'), shaOf(root, 'stub: b commits app/b.txt')], { cwd: root })
  assert.equal(r.fleet.groups, undefined, 'a group that landed leaves no record')
})

test('two planned features that share nothing build side by side, as before group lanes', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/a.txt'], b: ['app/b.txt'] })
  const r = runFleet(root, ['a', 'b'], { a: ['SLOW:building', 'READY-PENDING', 'verified', 'SHIP'], b: ['SLOW:building', 'READY-PENDING', 'verified', 'SHIP'] }, { STUB_SLOW_MS: '600' }, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, r.stderr)
  const aEnds = r.calls.findIndex((l) => l.startsWith('end a '))
  const bStarts = r.calls.findIndex((l) => l.startsWith('start b '))
  assert.ok(bStarts < aEnds, `both build at once:\n${r.calls.join('\n')}`)
  assert.equal(r.fleet.groups, undefined)
})

test('a declared dependent in the same run plans beside its dependency and starts building before it lands', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: 'api' })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['api', 'ui'], {
    api: ['audited', 'PLAN:app/api.txt:planned', 'COMMIT:app/api.txt:building', ...tail],
    ui: ['audited', 'PLAN:app/ui.txt:planned', 'COMMIT:app/ui.txt:building', ...tail],
  }, {}, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'api')
  assertLanded(r, 'ui')
  const at = (feature, step) => r.calls.findIndex((l) => l.startsWith(`start ${feature} `) && stepOf(l) === step)
  assert.ok(at('ui', 'audited') < r.calls.findIndex((l) => l.startsWith('end api ')), `planning stays parallel:\n${r.calls.join('\n')}`)
  const uiBuilds = at('ui', 'COMMIT:app/ui.txt:building')
  assert.ok(uiBuilds > endOfStep(r.calls, 'api', 'READY-PENDING'), `ui stacks on api's built branch:\n${r.calls.join('\n')}`)
  assert.ok(uiBuilds < at('api', 'SHIP'), `ui builds before api lands:\n${r.calls.join('\n')}`)
  execFileSync('git', ['merge-base', '--is-ancestor', shaOf(root, 'stub: api commits app/api.txt'), shaOf(root, 'stub: ui commits app/ui.txt')], { cwd: root })
})

test("a predecessor's branch that can't be merged into the next member's worktree parks that member, saying why", () => {
  const root = makeRepo(['a', 'b'], { lines: ['setup: if [ {feature} = b ]; then echo mine > app/shared.txt; fi'] })
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/shared.txt'), 'base\n')
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'], b: ['building'] }, {}, { timeout: 90000 })
  assert.equal(r.signal, null)
  const b = r.fleet.features.b
  assert.equal(b.status, 'parked', JSON.stringify(b))
  assert.equal(b.reason, `a's branch is not in b's worktree (uncommitted changes there) — next: commit or set aside the changes in ${b.worktree}, then /builder:agent b`)
  assert.ok(!r.calls.some((l) => l.startsWith('start b ')), 'b never built')
  // a waited at the barrier for b to be built (D8), so it never walked or landed alone.
  assert.equal(r.fleet.features.a.status, 'parked', JSON.stringify(r.fleet.features.a))
  assert.equal(r.fleet.features.a.reason, 'waits on b (parked) to build first (group g-a), which it never did — next: settle b, then pick both in /builder:agent')
  assert.ok(!r.calls.some((l) => l.startsWith('start a walk ')), 'a never walked')
})

// In one group a dependency never lands before its dependent is built (the barrier, D8): the cap
// (group_max: 1) cuts them into two, the second waiting for the first to land.
test("a dependent whose dependency lands while it plans builds on the landed code", () => {
  const root = makeRepo(['api', 'ui'], { lines: ['group_max: 1'] })
  program(root, ['api', 'ui'], { ui: 'api' })
  writeFileSync(join(root, 'docs/features/api/MANIFEST.md'), 'size: md\nstate: built\nnext: x\n')
  git(root, 'commit', '-qam', 'api built')
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['api', 'ui'], {
    api: ['COMMIT:app/api.txt:signed-off', 'verified', 'SHIP'],
    ui: ['SLOW:audited', 'SLOW:PLAN:app/ui.txt:planned', 'COMMIT:app/ui.txt:building', ...tail],
  }, { STUB_SLOW_MS: '3000' }, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'api')
  assertLanded(r, 'ui')
  assert.ok(r.calls.findIndex((l) => l.startsWith('start api ') && stepOf(l) === 'SHIP') < r.calls.findIndex((l) => l.startsWith('start ui ') && stepOf(l) === 'COMMIT:app/ui.txt:building'), `api lands while ui plans:\n${r.calls.join('\n')}`)
  execFileSync('git', ['merge-base', '--is-ancestor', shaOf(root, 'stub: api commits app/api.txt'), shaOf(root, 'stub: ui commits app/ui.txt')], { cwd: root })
})

test('a member already signed off waits for the member ahead of it, and the two land together', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: built\nnext: x\n')
  writeFileSync(join(root, 'docs/features/b/MANIFEST.md'), 'size: md\nstate: verified\nnext: x\n')
  git(root, 'commit', '-qam', 'a built, b verified')
  const r = runFleet(root, ['a', 'b'], { a: ['SLOW:signed-off', 'verified', 'SHIP'], b: ['SHIP'] }, { STUB_SLOW_MS: '1000' }, { timeout: 90000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.ok(r.calls.findIndex((l) => l.startsWith('start b ') && stepOf(l) === 'SHIP') > endOfStep(r.calls, 'a', 'SLOW:signed-off'), `b ships only once a is signed off:\n${r.calls.join('\n')}`)
  const merges = git(root, 'log', '--format=%s', '--first-parent', 'main').split('\n').filter((l) => /^merge\(/.test(l))
  assert.deepEqual(merges, ['merge(a, b): agent-verified, not human-tested'])
})

test('--dry-run says one join per declared dependency', () => {
  const root = makeRepo(['api', 'x', 'ui'])
  program(root, ['api', 'x', 'ui'], { ui: 'api, x' })
  const r = runFleet(root, ['api', 'x', 'ui', '--dry-run'], {})
  assert.match(r.stdout, /✓ ui → builder\/ui — ui joins api's group \(declared: Depends on api\); ui joins x's group \(declared: Depends on x\)/)
})

test('--status shows a group line above the table; a group of one shows none', () => {
  const root = makeRepo(['a', 'b', 'c', 'd'])
  const row = (status, extra = {}) => ({ status, runs: 1, branch: 'x', worktree: null, pr: null, reason: null, ...extra })
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(
    join(root, '.builder/fleet/fleet.json'),
    JSON.stringify({ target: 'main', groups: { 'g-a': { members: ['a', 'b', 'c'], waitsOn: null } }, features: { a: row('awaiting-walk', { group: 'g-a' }), b: row('building', { group: 'g-a' }), c: row('waiting', { group: 'g-a', reason: 'after b builds (group g-a)' }), d: row('building') } })
  )
  const r = runFleet(root, ['--status'], {})
  assert.match(r.stdout, /^group g-a: a ✓ → b ▶ → c ·$/m)
  assert.equal((r.stdout.match(/^group /gm) ?? []).length, 1, r.stdout)
})

// ---- group lanes: the barrier (D8, D8a) --------------------------------------------------------
/** Merge-tier requests the verifier has, oldest first. */
const mergeRequests = (root) => {
  const dir = join(root, '.builder/verify/requests')
  if (!existsSync(dir)) return []
  return readdirSync(dir).map((n) => JSON.parse(readFileSync(join(dir, n), 'utf8'))).filter((q) => q.tier === 'merge').sort((x, y) => x.createdAt.localeCompare(y.createdAt))
}
const startTs = (l) => Number(l.split(' ')[3])

test('group lanes: a group of two walks once, in one batch, only once both are built — and only the tip’s merge tier is requested at walk start', async () => {
  const { root, starts } = await walkEnvRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'SIGNOFF', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, FAST, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const batches = r.calls.filter((l) => l.startsWith('batch '))
  assert.deepEqual(batches.map((l) => l.split(' ')[1]), ['a,b'], r.calls.join('\n'))
  // One walk each — the batch's — and no walk of its own: the env came up for the launch check and the batch.
  for (const x of ['a', 'b']) assert.equal(r.calls.filter((l) => l.startsWith(`start ${x} walk `)).length, 1, r.calls.join('\n'))
  assert.equal(starts(), 2, `env starts: ${starts()}`)
  // a waited for b: the batch came only once b's build lane was done.
  assert.ok(r.calls.indexOf(batches[0]) > endOfStep(r.calls, 'b', 'READY-PENDING'), r.calls.join('\n'))
  // Held at walk start: one merge tier, on the tip (b), which holds a's code too.
  const walkAt = startTs(r.calls.find((l) => l.startsWith('start a walk ')))
  const held = mergeRequests(root).filter((q) => Date.parse(q.createdAt) < walkAt)
  assert.deepEqual(held.map((q) => q.branch), ['builder/b'], JSON.stringify(held))
})

test('group lanes: walk fixes on the first member send it back to building; the second re-chains onto the fix, is walked again, and the group walks together', async () => {
  const { root } = await walkEnvRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'FIXES', 'COMMIT:app/fix.txt:FIXED', 'SIGNOFF', 'verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'SIGNOFF', 'SIGNOFF', 'verified', 'SHIP'],
  }, FAST, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const fixed = r.calls.findIndex((l) => /^start a build .* COMMIT:app\/fix\.txt:FIXED /.test(l))
  assert.ok(fixed >= 0, 'the fix ran in the pool: ' + r.calls.join('\n'))
  const batches = r.calls.map((l, i) => [l, i]).filter(([l]) => l.startsWith('batch '))
  assert.ok(batches.every(([l]) => l.split(' ')[1] === 'a,b'), 'every walk took the whole group: ' + batches.map(([l]) => l).join('\n'))
  assert.ok(batches.at(-1)[1] > fixed, 'the group walked again after the fix: ' + r.calls.join('\n'))
  // b took a's fix by re-chaining, and its agent sign-off went with it.
  assert.ok((r.fleet.notes ?? []).some((n) => /^b changed since its agent sign-off at [0-9a-f]{7} \(app\/fix\.txt\) — agents walk it again \(1 of 2\)$/.test(n)), JSON.stringify(r.fleet.notes))
  execFileSync('git', ['merge-base', '--is-ancestor', shaOf(root, 'stub: a commits app/fix.txt'), shaOf(root, 'changed since its agent sign-off (app/fix.txt), walked again')], { cwd: root })
})

test('group lanes: a group whose first member conflicts with the target, but whose tip already holds the target, walks with no sync', async () => {
  const { root } = await walkEnvRepo(['a', 'b'])
  writeFileSync(join(root, 'a.txt'), 'base\n')
  for (const x of ['a', 'b']) {
    writeFileSync(join(root, 'docs/features', x, 'MANIFEST.md'), `size: md\nstate: built\nbranch: feat/${x}\ntests: slice=own end=risk review=end\nnext: x\n`)
    writeFileSync(join(root, 'docs/features', x, 'PLAN.md'), planOf(x, ['a.txt']))
  }
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'built features')
  git(root, 'switch', '-q', '-c', 'feat/a')
  writeFileSync(join(root, 'a.txt'), "a's change\n")
  git(root, 'commit', '-qam', 'a changes a.txt')
  git(root, 'switch', '-q', 'main')
  writeFileSync(join(root, 'a.txt'), 'the target moved on\n')
  git(root, 'commit', '-qam', 'the target changes a.txt')
  // b stacked on a and has merged the target since, resolving the conflict a still has.
  git(root, 'switch', '-q', '-c', 'feat/b', 'feat/a')
  spawnSync('git', ['merge', '-q', '--no-edit', 'main'], { cwd: root })
  writeFileSync(join(root, 'a.txt'), "a's change, on the target\n")
  git(root, 'commit', '-qam', 'b merges main')
  writeFileSync(join(root, 'b.txt'), "b's change\n")
  git(root, 'add', 'b.txt')
  git(root, 'commit', '-qm', 'b adds b.txt')
  git(root, 'switch', '-q', 'main')
  const r = runFleet(root, ['a', 'b'], { a: ['BLOCK:walked'], b: ['BLOCK:walked'] }, FAST, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.deepEqual(r.calls.filter((l) => l.startsWith('batch ')).map((l) => l.split(' ')[1]), ['a,b'], r.calls.join('\n'))
  assert.ok(!r.calls.some((l) => l.startsWith('resolve ')), 'no sync with the target: ' + r.calls.join('\n'))
  assert.doesNotMatch(git(root, 'log', '--format=%s', 'feat/a'), /walk readiness again/)
  for (const x of ['a', 'b']) assert.equal(r.fleet.features[x].reason, 'walked', JSON.stringify(r.fleet.features[x]))
})

test('group lanes: one walk at a time with a walk env (batch: 1), fixes on the first member keep the second off the walk until they are built in', async () => {
  const { root } = await walkEnvRepo(['a', 'b'], { extra: ['batch: 1'] })
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'FIXES', 'COMMIT:app/fix.txt:FIXED', 'SIGNOFF', 'verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'SIGNOFF', 'verified', 'SHIP'],
  }, FAST, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const fixed = r.calls.findIndex((l) => /^start a build .* COMMIT:app\/fix\.txt:FIXED /.test(l))
  const bWalks = r.calls.findIndex((l) => l.startsWith('start b walk '))
  assert.ok(fixed >= 0 && bWalks > fixed, `b walked only once a's fix was in:\n${r.calls.join('\n')}`)
  assert.ok(!(r.fleet.notes ?? []).some((n) => /^b changed since its agent sign-off/.test(n)), 'b was never signed off on code without the fix: ' + JSON.stringify(r.fleet.notes))
})

test('group lanes: a member still walking when the one before it leaves the batch with fixes stops walking, and signs off only on the fix', async () => {
  const { root } = await walkEnvRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'FIXES', 'COMMIT:app/fix.txt:FIXED', 'SIGNOFF', 'verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'NOOP', 'SIGNOFF', 'verified', 'SHIP'],
  }, FAST, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const fixed = r.calls.findIndex((l) => /^start a build .* COMMIT:app\/fix\.txt:FIXED /.test(l))
  const bSigns = r.calls.findIndex((l) => /^start b walk .* SIGNOFF /.test(l))
  assert.ok(fixed >= 0 && bSigns > fixed, `b signed off only after a's fix:\n${r.calls.join('\n')}`)
  assert.ok(!(r.fleet.notes ?? []).some((n) => /^b changed since its agent sign-off/.test(n)), JSON.stringify(r.fleet.notes))
})

test('group lanes: with no walk env of its own, members walk one at a time, in group order, once both are built', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 90000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  const walks = (x) => r.calls.map((l, i) => [l, i]).filter(([l]) => l.startsWith(`start ${x} walk `)).map(([, i]) => i)
  assert.equal(r.calls.filter((l) => l.startsWith('batch ')).length, 0)
  assert.ok(walks('a').length && walks('b').length, r.calls.join('\n'))
  assert.ok(walks('a')[0] > endOfStep(r.calls, 'b', 'READY-PENDING'), `a walks only once b is built:\n${r.calls.join('\n')}`)
  assert.ok(walks('b')[0] > walks('a').at(-1), `a walks first, then b:\n${r.calls.join('\n')}`)
})

// ---- group lanes: landing (D9) -------------------------------------------------------------------
const firstParentMerges = (root) => git(root, 'log', '--format=%s', '--first-parent', 'main').split('\n').filter((l) => /^merge\(/.test(l))
const onMain = (root, sha) => spawnSync('git', ['merge-base', '--is-ancestor', sha, 'main'], { cwd: root }).status === 0

test('group lanes: a group of two lands as one — one merge into the target, through the tip, an archive row each', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, RED_CHECK)
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${r.calls.join('\n')}`)
  const [a, b] = [assertLanded(r, 'a'), assertLanded(r, 'b')]
  assert.deepEqual(firstParentMerges(root), ['merge(a, b): agent-verified, not human-tested'])
  assert.equal(a.merged, b.merged, 'both rows name the one merge')
  assert.ok(onMain(root, shaOf(root, 'stub: a commits app/shared.txt')) && onMain(root, shaOf(root, 'stub: b commits app/b.txt')))
  // Both ship commits came with it: the tip took the first member's ship before it landed.
  for (const x of ['a', 'b']) assert.match(git(root, 'show', `main:docs/features/_archive/${x}/SPEC.md`), /SHIPPED/)
  // Only the tip's merge tier ran: the first member's quick check asked for none of its own.
  assert.deepEqual([...new Set(mergeRequests(root).map((q) => q.branch))], ['builder/b'], JSON.stringify(mergeRequests(root)))
  for (const x of ['a', 'b']) assert.equal(git(root, 'branch', '--list', `builder/${x}`), '')
})

test('group lanes: a red tip is bisected by prefix — the first member, green alone, lands; the second parks as merge tier went red', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, RED_CHECK)
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/RED:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assert.equal(r.fleet.features.b.status, 'parked', JSON.stringify(r.fleet.features.b))
  assert.equal(r.fleet.features.b.reason, 'merge tier went red: check::no-red — next: /builder:agent b')
  assert.deepEqual(firstParentMerges(root), ['merge(a): agent-verified, not human-tested'])
  assert.ok(onMain(root, shaOf(root, 'stub: a commits app/shared.txt')))
  assert.equal(git(root, 'log', 'main', '--format=%s', '-F', '--grep=stub: b commits app/RED'), '', 'none of b is on main')
  // The prefix [a] was tested on a's own branch, once: a landed through that held run, not a new one.
  const aRuns = mergeRequests(root).filter((q) => q.branch === 'builder/a')
  assert.equal(aRuns.length, 1, JSON.stringify(mergeRequests(root)))
  assert.equal(aRuns[0].verdict?.status, 'green')
})

test('group lanes: a member paused when the group would land fails the landing gate — nothing lands, every member says why', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified']
  // a's ship run files a pause for it (from its worktree, ${root}-wt/a): the person asks to revise it.
  const pause = `../../${basename(root)}/.builder/fleet/requests/a.pause`
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail, `TOUCH:${pause}:SHIP`], b: ['COMMIT:app/b.txt:building', ...tail, 'SHIP'] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.deepEqual(firstParentMerges(root), [], 'nothing landed')
  assert.deepEqual(r.archived, {})
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  assert.equal(r.fleet.features.b.status, 'parked')
  assert.equal(r.fleet.features.b.reason, 'group g-a did not land: a is blocked: paused for a revision — next: settle a, then pick a, b in /builder:agent')
})

// A merge-tier check that files a pause for a — as a person would, mid-landing — when the tree it runs
// on holds app/PAUSE-A, a shipped a and no RED: only a landing's run, after its first gate, sees that.
const PAUSING_CHECK = (root) => {
  const req = join(root, '.builder/fleet/requests')
  return `verify:\n  workers: 1\n  checks:\n    no-red: { run: "if git ls-files | grep -q /RED$; then exit 1; fi; if git ls-files | grep -q /PAUSE-A$ && git ls-files | grep -q _archive/a/SPEC.md$; then mkdir -p ${req} && touch ${req}/a.pause; fi", tiers: [merge] }`
}
const stopBlocks = (root, x) => (readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').match(new RegExp(`⛔ ${x} parked\n`, 'g')) ?? []).length

test('group lanes: a pause filed while the tip’s merge tier runs shuts the gate before the release — nothing lands, each member told once', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, PAUSING_CHECK(root))
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  // b's code after its walk-start run: the held run can't carry, so the landing asks for a new one — the run that files the pause.
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'signed-off', 'COMMIT:app/PAUSE-A:verified', 'SHIP'],
  }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  const bRuns = mergeRequests(root).filter((q) => q.branch === 'builder/b')
  assert.equal(bRuns.length, 2, `the walk-start run, then the landing's own: ${JSON.stringify(bRuns)}`)
  assert.equal(bRuns[1].verdict?.status, 'green', 'the tip was green: only the gate stopped it')
  assert.deepEqual(firstParentMerges(root), [], 'nothing landed')
  assert.deepEqual(r.archived, {})
  assert.match(r.fleet.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  assert.equal(r.fleet.features.b.reason, 'group g-a did not land: a is blocked: paused for a revision — next: settle a, then pick a, b in /builder:agent')
  assert.deepEqual([stopBlocks(root, 'a'), stopBlocks(root, 'b')], [1, 1], readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8'))
})

test('group lanes: a pause filed while the green prefix runs lands none of it — every member parks, each told once', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, PAUSING_CHECK(root))
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/PAUSE-A:building', ...tail], b: ['COMMIT:app/RED:building', ...tail] }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.equal(mergeRequests(root).filter((q) => q.branch === 'builder/a' && q.verdict?.status === 'green').length, 1, JSON.stringify(mergeRequests(root)))
  assert.deepEqual(firstParentMerges(root), [], 'nothing landed')
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  assert.equal(r.fleet.features.b.status, 'parked')
  assert.equal(r.fleet.features.b.reason, 'merge tier went red: check::no-red — next: /builder:agent b')
  assert.deepEqual([stopBlocks(root, 'a'), stopBlocks(root, 'b')], [1, 1], readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8'))
})

// a parks in its own ship run (drive's signoffMoved check), before it ships: b then finds it not ready
// to land. landGroup's own human-sign-off path — a sign-off moved by chained code after a ships — is not this.
test('group lanes: code committed after a member’s human sign-off parks it in its ship run as your walk again; the group waits for it and lands nothing', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, RED_CHECK)
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'HUMAN-SIGNOFF', 'COMMIT:app/fix.js:verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'],
  }, {}, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^needs your walk again: a changed since you signed it off at [0-9a-f]{7} \(app\/fix\.js\) — next: \/builder:resume --path docs\/features\/a$/)
  // b waited for a to be ready to land; the run ended with a parked, so b says what it waits on.
  assert.equal(r.fleet.features.b.status, 'parked', JSON.stringify(r.fleet.features.b))
  assert.equal(r.fleet.features.b.reason, 'waits on a (parked) to be ready to land (group g-a), which it never did — next: settle a, then pick both in /builder:agent')
  assert.deepEqual(firstParentMerges(root), [], 'nothing landed')
  assert.deepEqual(r.archived, {})
  assert.ok(!r.calls.some((l) => /^start a walk /.test(l) && r.calls.indexOf(l) > r.calls.findIndex((x) => /COMMIT:app\/fix\.js/.test(x))), `agents never re-walk a human's sign-off:\n${r.calls.join('\n')}`)
})

test('a child whose dependency is not in the run is refused', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: 'api' })
  const dry = runFleet(root, ['ui', '--dry-run'], {})
  assert.match(dry.stdout, /✗ ui — waits on api \(spec\) — not in this run/)
})

test('a merge your uncommitted changes would clobber parks as needs you, naming every file and the choices; the next run merges it', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/x.txt'), 'base\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'app file')
  mkdirSync(join(root, 'docs/features/_archive/a'), { recursive: true })
  writeFileSync(join(root, 'docs/features/_archive/a/SPEC.md'), 'my local edit\n') // the ship writes this path
  writeFileSync(join(root, 'app/x.txt'), 'mine\n') // tracked, and the feature changes it
  writeFileSync(join(root, 'notes.txt'), 'not the feature\n') // dirty, but no overlap: never named
  const steps = HAPPY.map((s) => (s === 'building' ? 'COMMIT:app/x.txt:building' : s))
  const statusOf = () => git(root, 'status', '--porcelain', '--', '.', ':!.stub')
  const status = statusOf()
  const first = runFleet(root, ['a'], { a: steps })
  const f = first.fleet.features.a
  assert.equal(f.status, 'parked', JSON.stringify(f))
  assert.equal(f.reason, 'needs you: your uncommitted changes overlap this feature — 2 files: app/x.txt, docs/features/_archive/a/SPEC.md — next: /builder:fleet:status')
  assert.equal(readFileSync(join(root, 'docs/features/_archive/a/SPEC.md'), 'utf8'), 'my local edit\n', 'your change is untouched')
  assert.equal(readFileSync(join(root, 'app/x.txt'), 'utf8'), 'mine\n', 'your change is untouched')
  assert.equal(statusOf(), status, 'nothing in your checkout moved')
  // The record: the folder already shipped on the branch, so it sits in the fleet's own dir, uncommitted.
  const sha = git(root, 'rev-parse', '--short', `refs/heads/${f.branch}`)
  const rec = readFileSync(join(root, '.builder/fleet/parked/a/PARKED.md'), 'utf8')
  assert.match(rec, /^kind: human-step$/m)
  assert.match(rec, new RegExp(`^The work is done and waiting on ${f.branch.replace('/', '\\/')} at ${sha}`, 'm'))
  assert.match(rec, /^- app\/x\.txt$/m)
  assert.match(rec, /^- docs\/features\/_archive\/a\/SPEC\.md$/m)
  assert.doesNotMatch(rec, /notes\.txt/)
  assert.match(rec, /^1\. Commit my changes, then land — `node <builder>\/scripts\/fleet\.mjs --land a --commit-mine "<message>"`$/m)
  assert.match(rec, /^2\. Set my changes aside, land, put them back — `node <builder>\/scripts\/fleet\.mjs --land a --set-aside`$/m)
  assert.match(rec, /^3\. Leave it for now/m)
  const out = readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8')
  assert.match(out, /⛔ a parked\n  why: +needs you: your uncommitted changes overlap this feature — 2 files: app\/x\.txt, docs\/features\/_archive\/a\/SPEC\.md\n  next: +\/builder:fleet:status\n  choices:\n    1\. Commit my changes, then land — node <builder>\/scripts\/fleet\.mjs --land a --commit-mine "<message>"\n    2\. Set my changes aside, land, put them back — node <builder>\/scripts\/fleet\.mjs --land a --set-aside\n    3\. Leave it for now\n  record: .*\.builder\/fleet\/parked\/a\/PARKED\.md\n/)
  unlinkSync(join(root, 'docs/features/_archive/a/SPEC.md'))
  git(root, 'checkout', '--', 'app/x.txt')
  const second = runFleet(root, [], { a: HAPPY })
  assert.equal(second.status, 0, second.stderr)
  assertLanded(second, 'a')
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(a\)/)
  assert.equal(existsSync(join(root, '.builder/fleet/parked/a')), false, 'a landing clears its record')
  assert.equal(readFileSync(join(root, 'notes.txt'), 'utf8'), 'not the feature\n')
})

/**
 * A feature parked on the user's uncommitted changes (D2): app/x.txt is tracked and both sides change
 * it — the feature by `step` (APPEND merges around the user's edit to its first line; COMMIT
 * rewrites it). notes.txt is untracked and not the feature's; ignored.txt is ignored. `before`
 * dirties the checkout further before the fleet runs.
 */
function parkedOnOverlap(step = 'APPEND:app/x.txt:building', before = () => {}) {
  const root = makeRepo(['a'])
  writeFileSync(join(root, '.git/info/exclude'), '.stub/\nignored.txt\n')
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/x.txt'), 'one\ntwo\nthree\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'app file')
  writeFileSync(join(root, 'app/x.txt'), 'ONE\ntwo\nthree\n')
  writeFileSync(join(root, 'notes.txt'), 'not the feature\n')
  writeFileSync(join(root, 'ignored.txt'), 'ignored\n')
  before(root)
  const first = runFleet(root, ['a'], { a: HAPPY.map((s) => (s === 'building' ? step : s)) })
  const f = first.fleet.features.a
  assert.equal(f.status, 'parked', JSON.stringify(f))
  assert.match(f.reason, /^needs you: your uncommitted changes overlap this feature/)
  assert.ok(existsSync(join(root, '.builder/fleet/parked/a/PARKED.md')))
  return { root, first }
}
const land = (root, ...args) => runFleet(root, ['--land', 'a', ...args], { a: [] })
const stashList = (root) => git(root, 'stash', 'list', '--format=%H %gs')

test('--land --commit-mine commits exactly your changes, then lands the parked feature and clears the park', () => {
  const { root } = parkedOnOverlap('APPEND:app/x.txt:APPEND:app/new.txt:building', (r) => writeFileSync(join(r, 'app/new.txt'), 'mine\n'))
  const r = land(root, '--commit-mine', 'wip: my edits')
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /^✓ a landed on main — merge [0-9a-f]{7}\.$/m)
  assert.match(r.stdout, /^Your changes are committed on main as [0-9a-f]{7} "wip: my edits" \(2 files\), before it\.$/m)
  // Your commit: every tracked change, and the untracked file the feature adds too — nothing else.
  const mine = git(root, 'log', '--format=%H', '--grep=^wip: my edits$', 'main')
  assert.ok(mine, git(root, 'log', '--oneline', 'main'))
  assert.deepEqual(git(root, 'diff-tree', '--no-commit-id', '--name-only', '-r', mine).split('\n'), ['app/new.txt', 'app/x.txt'])
  assert.equal(git(root, 'show', `${mine}:app/x.txt`), 'ONE\ntwo\nthree')
  // Landed by the fleet's own path: a merge commit after yours, the row archived, the record gone.
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(a\)/)
  assertLanded(r, 'a')
  assert.equal(existsSync(join(root, '.builder/fleet/parked/a')), false)
  assert.equal(readFileSync(join(root, 'app/x.txt'), 'utf8'), 'ONE\ntwo\nthree\na was here\n')
  // Never another untracked file, never an ignored one.
  assert.equal(git(root, 'status', '--porcelain'), '?? notes.txt')
  assert.equal(readFileSync(join(root, 'ignored.txt'), 'utf8'), 'ignored\n')
})

test('--land --set-aside sets your changes aside by name, lands, puts them back and drops only that stash', () => {
  const { root } = parkedOnOverlap('APPEND:app/x.txt:building', (r) => {
    // Someone else's stash, made before: it is never the one applied or dropped.
    writeFileSync(join(r, 'app/x.txt'), 'theirs\n')
    git(r, 'stash', 'push', '-q', '-m', 'unrelated work')
    writeFileSync(join(r, 'app/x.txt'), 'ONE\ntwo\nthree\n')
  })
  const stashed = stashList(root)
  const r = land(root, '--set-aside')
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.match(r.stdout, /^✓ a landed on main — merge [0-9a-f]{7}\.\nYour changes were set aside for it and are back as you left them; the stash is dropped\.$/m)
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(a\)/)
  assertLanded(r, 'a')
  assert.equal(existsSync(join(root, '.builder/fleet/parked/a')), false)
  assert.equal(readFileSync(join(root, 'app/x.txt'), 'utf8'), 'ONE\ntwo\nthree\na was here\n', 'yours, on the landed code')
  assert.equal(readFileSync(join(root, 'notes.txt'), 'utf8'), 'not the feature\n')
  assert.equal(readFileSync(join(root, 'ignored.txt'), 'utf8'), 'ignored\n')
  assert.equal(git(root, 'status', '--porcelain'), 'M app/x.txt\n?? notes.txt')
  assert.equal(stashList(root), stashed, 'only the stash it made is gone')
})

test('--land --set-aside whose changes conflict on the way back keeps the stash, lists the files and says how to finish', () => {
  const { root } = parkedOnOverlap('COMMIT:app/x.txt:building', (r) => {
    // The ship writes this path: yours is untracked, so git can't put it back over the feature's.
    mkdirSync(join(r, 'docs/features/_archive/a'), { recursive: true })
    writeFileSync(join(r, 'docs/features/_archive/a/SPEC.md'), 'my local edit\n')
  })
  const r = land(root, '--set-aside')
  assert.equal(r.status, 1, r.stderr + r.stdout)
  // The target landed whole: the merge commit, the row archived.
  assert.match(git(root, 'log', '--oneline', '-1'), /merge\(a\)/)
  assertLanded(r, 'a')
  const [sha] = stashList(root).split('\n').find((l) => l.endsWith('On main: builder: before landing a')).split(' ')
  assert.ok(sha, 'the stash is kept')
  const short = sha.slice(0, 7)
  assert.match(r.stdout, /^✓ a landed on main — merge [0-9a-f]{7}\.$/m)
  assert.ok(r.stdout.includes([
    'Your changes came back with conflicts in 2 files:',
    '  - app/x.txt — both sides changed it: resolve the conflict markers',
    `  - docs/features/_archive/a/SPEC.md — not put back (a has its own copy now); yours is in the stash: git show ${short}^3:docs/features/_archive/a/SPEC.md`,
    `Nothing of yours was dropped: it is all still in the stash "builder: before landing a" (stash@{0}, ${short}).`,
    'To finish:',
    '  1. resolve those files — keep what you want of both sides',
    '  2. git add -- app/x.txt',
    '  3. git stash drop stash@{0}   (stashed since? find it in git stash list by its name first)',
  ].join('\n')), r.stdout)
  assert.match(readFileSync(join(root, 'app/x.txt'), 'utf8'), /^<<<<<<< [^\n]*\n[\s\S]*ONE\ntwo\nthree\n>>>>>>> /m)
  assert.equal(git(root, 'show', `${sha}^3:docs/features/_archive/a/SPEC.md`), 'my local edit')
  assert.equal(readFileSync(join(root, 'notes.txt'), 'utf8'), 'not the feature\n')
  // The next session sees it: a fleet note, in the status.
  assert.ok(r.fleet.notes.some((n) => n.startsWith('⚠ a landed on main, but your changes set aside for it came back with conflicts in 2 files: app/x.txt, docs/features/_archive/a/SPEC.md') && n.includes(short)), JSON.stringify(r.fleet.notes))
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /⚠ a landed on main, but your changes set aside/)
})

test('--land --set-aside whose landing fails puts your changes straight back and stays parked', () => {
  const { root, first } = parkedOnOverlap()
  // The branch changes the config after it parked: the landing refuses it (a human's file).
  const wt = first.fleet.features.a.worktree
  writeFileSync(join(wt, '.claude/builder.md'), readFileSync(join(wt, '.claude/builder.md'), 'utf8') + '\n<!-- loosened -->\n')
  git(wt, 'commit', '-qam', 'config')
  const head = git(root, 'rev-parse', 'main')
  const stashed = stashList(root)
  const r = land(root, '--set-aside')
  assert.equal(r.status, 1, r.stderr + r.stdout)
  assert.match(r.stdout, /^✗ a didn't land: config change needed — /m)
  assert.match(r.stdout, /^Your changes were set aside while it tried and are back as you left them; the stash is dropped\.$/m)
  assert.equal(git(root, 'rev-parse', 'main'), head, 'the target never moved')
  assert.equal(readFileSync(join(root, 'app/x.txt'), 'utf8'), 'ONE\ntwo\nthree\n')
  assert.equal(git(root, 'status', '--porcelain'), 'M app/x.txt\n?? notes.txt')
  assert.equal(stashList(root), stashed)
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^config change needed/)
})

test('--land refuses, touching nothing: no message, an unknown feature, one not parked on your changes, a running fleet, another branch', () => {
  const { root } = parkedOnOverlap()
  const fj = join(root, '.builder/fleet/fleet.json')
  const snap = () => [git(root, 'status', '--porcelain'), git(root, 'rev-parse', 'HEAD'), stashList(root), readFileSync(fj, 'utf8'), readFileSync(join(root, 'app/x.txt'), 'utf8')]
  const was = snap()
  const refused = (args, code, re) => {
    const r = runFleet(root, args, { a: [] })
    assert.equal(r.status, code, `${args.join(' ')}: ${r.stderr}${r.stdout}`)
    assert.match(r.stderr, re)
    assert.match(r.stderr, /nothing was changed/)
    assert.deepEqual(snap(), was, args.join(' '))
  }
  refused(['--land', 'a', '--commit-mine'], 2, /--commit-mine needs the message/)
  refused(['--land', 'a', '--commit-mine', '  '], 2, /--commit-mine needs the message/)
  refused(['--land', 'a'], 2, /--land takes one of --commit-mine "<message>" or --set-aside/)
  refused(['--land', 'a', '--commit-mine', 'x', '--set-aside'], 2, /--land takes one of/)
  refused(['--set-aside'], 2, /go with --land <feature>/)
  refused(['--land', 'nope', '--set-aside'], 2, /^nope isn't in this fleet/)
  refused(['--land', 'a', 'b', '--set-aside'], 2, /takes no b/)
  git(root, 'switch', '-q', '-c', 'other') // your changes come along; main is no longer here
  refused(['--land', 'a', '--commit-mine', 'x'], 2, /^This checkout is on other, not main/)
  git(root, 'switch', '-q', 'main')
  writeFileSync(join(root, '.builder/fleet/lock'), String(process.pid))
  refused(['--land', 'a', '--set-aside'], 3, /^A fleet is running in this repo \(pid \d+\), so a can't land now — nothing was changed\. When the run ends, choose again from \/builder:fleet:status\.$/m)
  const named = runFleet(root, ['--land', 'a', '--set-aside'], { a: [] })
  assert.doesNotMatch(named.stderr, /Name specs to add them|run this again|Usage:/, 'the running-fleet refusal is its own message, not the generic one')
  unlinkSync(join(root, '.builder/fleet/lock'))
  const other = JSON.parse(readFileSync(fj, 'utf8'))
  other.features.a.reason = 'the merge tier went red on main as it is now: t1 — next: /builder:agent to work the fixes and land it'
  writeFileSync(fj, JSON.stringify(other, null, 2))
  const red = snap()
  was.splice(0, was.length, ...red)
  refused(['--land', 'a', '--commit-mine', 'x'], 2, /^a isn't parked waiting on your uncommitted changes \(it is parked: the merge tier went red/)
})

test('a target checked out in another worktree parks with its choices: switch that worktree, then land', () => {
  const root = makeRepo(['a'])
  git(root, 'switch', '-q', '-c', 'mine')
  const other = `${root}-main`
  git(root, 'worktree', 'add', '-q', other, 'main')
  const r = runFleet(root, ['a', '--into', 'main'], { a: HAPPY })
  const f = r.fleet.features.a
  assert.equal(f.status, 'parked', JSON.stringify(f))
  assert.equal(f.reason, `shipped, but main is checked out in ${realpathSync(other)}, so it can't be landed from here — next: switch that worktree to another branch, then /builder:fleet a`)
  const rec = readFileSync(join(root, '.builder/fleet/parked/a/PARKED.md'), 'utf8')
  assert.match(rec, /^kind: human-step$/m)
  assert.match(rec, new RegExp(`^## Your choices\\n1\\. Switch ${realpathSync(other).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} to another branch, then land it — \`/builder:fleet a\`\\n2\\. Leave it for now`, 'm'))
  assert.match(readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8'), /  choices:\n    1\. Switch .* to another branch, then land it — \/builder:fleet a\n    2\. Leave it for now\n/)
})

test('a feature that ships after the human switched branches still lands on the target', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, '.stub/switch.sh'), `git -C ${root} switch -q -c elsewhere\n`)
  // Switch the human's checkout away while the ship run is underway.
  const r = runFleet(root, ['a'], { a: [...HAPPY.slice(0, -1), 'SWITCH-THEN-SHIP'] })
  assertLanded(r, 'a')
  assert.equal(git(root, 'branch', '--show-current'), 'elsewhere', 'the checkout is left where the human put it')
  assert.match(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\): agent-verified, not human-tested/)
  assert.match(git(root, 'show', 'main:docs/features/_archive/a/SPEC.md'), /SHIPPED/)
  assert.equal(git(root, 'rev-list', '--parents', '-n', '1', 'main').split(' ').length, 3, 'a two-parent merge commit')
})

test('the human switching branches during the merge-tier wait: what lands is judged on the branch checked out after it', () => {
  const root = makeRepo(['a'])
  // The re-run (code committed after the walk-start run) switches the human's checkout while it runs.
  withVerify(root, `verify:\n  workers: 1\n  checks:\n    sw: { run: "if [ -f app/LATE ]; then git -C '${root}' switch -q -c elsewhere; fi; true", tiers: [merge] }`)
  const steps = HAPPY.map((s) => (s === 'verified' ? 'COMMIT:app/LATE:verified' : s))
  const r = runFleet(root, ['a'], { a: steps }, { BUILDER_VERIFY_IDLE_MS: '1000' })
  assertLanded(r, 'a')
  assert.equal(git(root, 'branch', '--show-current'), 'elsewhere')
  assert.ok(r.fleet.notes.some((n) => /a merged into main while elsewhere was checked out here/.test(n)), JSON.stringify(r.fleet.notes))
})

test('a fleet with unfinished work refuses another target, naming the --into that continues it', () => {
  const root = makeRepo(['a'])
  runFleet(root, ['a'], { a: ['audited', 'BLOCK:later'] })
  git(root, 'branch', 'release')
  const r = runFleet(root, ['--into', 'release'], {})
  assert.equal(r.status, 2)
  assert.match(r.stderr, /This fleet merges into main, not release — finish or clear it first, or continue it with --into main/)
})

test('the fleet lands on merge_into (default base_branch), whatever is checked out', () => {
  const root = makeRepo(['a'])
  git(root, 'switch', '-q', '-c', 'elsewhere')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  assert.match(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\): agent-verified/)
  assert.equal(git(root, 'branch', '--show-current'), 'elsewhere', 'the checkout is left alone')
  assert.doesNotMatch(git(root, 'log', '--oneline', '-1', 'elsewhere'), /merge\(a\)/)
  assert.equal(git(root, 'branch', '--list', 'builder/a'), '', 'merged into main, so deleted — though main is not checked out')
})

test('--into names the target for one run; merge_into in the config sets the default', () => {
  const root = makeRepo(['a', 'b'])
  git(root, 'branch', 'release')
  git(root, 'branch', 'develop')
  const r = runFleet(root, ['a', '--into', 'release'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assert.match(git(root, 'log', '--oneline', '-1', 'release'), /merge\(a\)/)
  assert.doesNotMatch(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\)/)
  assert.equal(git(root, 'branch', '--list', 'builder/a'), '', 'in release, so deleted')
  // A fresh fleet (the last one finished) picks up merge_into.
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/^---\n/, '---\nmerge_into: develop\n'))
  git(root, 'commit', '-qam', 'merge into develop')
  const r2 = runFleet(root, ['b'], { b: HAPPY })
  assert.equal(r2.status, 0, r2.stderr)
  assert.match(git(root, 'log', '--oneline', '-1', 'develop'), /merge\(b\)/)
})

test('merge_into: current lands on the branch checked out when the fleet launched', () => {
  const root = makeRepo(['a'])
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/^---\n/, '---\nmerge_into: current\n'))
  git(root, 'commit', '-qam', 'merge into the current branch')
  git(root, 'switch', '-q', '-c', 'feature/x')
  const dry = runFleet(root, ['a', '--dry-run'], { a: HAPPY })
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /merges into: feature\/x \(merge_into: current\)/)
  git(root, 'switch', '-q', '-c', 'elsewhere') // the checkout under the fleet, not the one it lands on
  git(root, 'switch', '-q', 'feature/x')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  assert.match(git(root, 'log', '--oneline', '-1', 'feature/x'), /merge\(a\): agent-verified/)
  assert.doesNotMatch(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\)/)
})

test('a target without the agent_walk block refuses before anything starts, naming this branch', () => {
  const root = makeRepo([])
  // main predates the agent config: only feature/x has it, as in a repo that set builder up on a branch.
  const cfg = join(root, '.claude/builder.md')
  const withAw = readFileSync(cfg, 'utf8')
  writeFileSync(cfg, withAw.replace(/agent_walk:\n(  .*\n)+/, ''))
  git(root, 'commit', '-qam', 'no agent_walk on main')
  git(root, 'switch', '-q', '-c', 'feature/x')
  writeFileSync(cfg, withAw)
  mkdirSync(join(root, 'docs/features/a'), { recursive: true })
  writeFileSync(join(root, 'docs/features/a/MANIFEST.md'), 'size: md\nstate: spec\nnext: /builder:resume --path docs/features/a\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'agent_walk + spec on feature/x')
  const r = runFleet(root, ['a', '--dry-run'], { a: HAPPY })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /main has no agent_walk: block in \.claude\/builder\.md — each worktree is cut from main, so its agents would park at once\. Commit the config to main, or land on this branch instead: --into feature\/x\./)
  const ok = runFleet(root, ['a', '--dry-run', '--into', 'feature/x'], { a: HAPPY })
  assert.equal(ok.status, 0, ok.stderr)
})

test('a detached HEAD can launch a fleet; a missing target refuses with the fix', () => {
  const root = makeRepo(['a', 'b'])
  git(root, 'checkout', '-q', '--detach')
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assert.match(git(root, 'log', '--oneline', '-1', 'main'), /merge\(a\)/)
  const bad = runFleet(root, ['b', '--into', 'nope'], { b: HAPPY })
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /The branch to merge into, nope, does not exist — create it \(git branch nope\) or set merge_into in \.claude\/builder\.md/)
})

test('an older fleet\'s "worktree was kept" notes give way to the repo line, which names what is still there', () => {
  const root = makeRepo(['a'])
  const first = runFleet(root, ['a'], { a: ['audited', 'BLOCK:wait'] })
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  fj.notes = ['x merged; its worktree /nowhere/x was kept (it has changes) — remove it with git worktree remove', `y merged; its worktree ${first.fleet.features.a.worktree} was kept (it has changes) — remove it with git worktree remove`]
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify(fj))
  runFleet(root, [], { a: ['BLOCK:wait'] })
  const status = readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8')
  assert.doesNotMatch(status, /was kept \(it has changes\)/)
  assert.match(status, /^- repo: .*→ \/builder:tidy$/m, 'the parked feature is still there, and the repo line says so')
})

// ---- adding to a running fleet: the inbox ----------------------------------------------------

const ENV = (root, env = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: root, FLEET_CLAUDE: STUB, STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub'), ...env })
const until = async (pred, what, ms = 15000) => {
  for (const deadline = Date.now() + ms; !pred(); ) {
    assert.ok(Date.now() < deadline, what)
    await new Promise((r) => setTimeout(r, 50))
  }
}

test('a spec named while a fleet runs joins its queue and is picked up when a slot frees', async () => {
  const root = makeRepo(['a', 'b', 'c'])
  const scenario = { a: ['CHATTY:4000:audited', ...HAPPY.slice(1)], b: HAPPY, c: HAPPY }
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const fleet = spawn('node', [FLEET, 'a', '--parallel', '1'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: ENV(root, { FLEET_INBOX_POLL_MS: '100' }) })
  let out = ''
  fleet.stdout.on('data', (d) => (out += d))
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  const calls = join(root, '.stub/calls.log')
  await until(() => existsSync(calls) && /^start a build/m.test(readFileSync(calls, 'utf8')), 'a never started')

  // A dry run says what a second invocation would do.
  const dry = runFleet(root, ['b', '--dry-run'], scenario)
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /adds to the running fleet \(pid \d+\)/)
  assert.match(dry.stdout, /✓ b → builder\/b/)

  // Naming specs queues them and returns at once — no second fleet, no wait.
  const add = runFleet(root, ['b', 'c'], scenario)
  assert.equal(add.status, 0, add.stderr)
  assert.match(add.stdout, /↳ b — queued for the running fleet \(pid \d+\)/)
  assert.match(add.stdout, /↳ c — queued for the running fleet/)
  assert.equal(existsSync(join(root, '.builder/fleet/inbox/b')), true)

  // Naming them again is not an error, and not a second copy.
  const again = runFleet(root, ['b'], scenario)
  assert.equal(again.status, 0, again.stderr)
  assert.match(again.stdout, /b — already (queued for|in) the running fleet/)

  // Naming nothing while it runs is still the old refusal.
  const bare = runFleet(root, [], scenario)
  assert.equal(bare.status, 3)
  assert.match(bare.stderr, /Another fleet is running in this repo \(pid \d+\)\. Name specs to add them/)

  assert.equal(await exited, 0, out)
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.deepEqual(fj.features, {}, 'every landed row left fleet.json')
  assert.deepEqual(Object.keys(archiveOf(root)).sort(), ['a', 'b', 'c'])
  assert.equal(existsSync(join(root, '.builder/fleet/inbox/b')), false, 'the inbox entry was consumed')
  const log = readFileSync(calls, 'utf8')
  assert.ok(/^start b build/m.test(log) && /^start c build/m.test(log), 'both additions ran')
  const merges = git(root, 'log', '--first-parent', '--oneline', '-3').split('\n')
  assert.deepEqual(merges.map((l) => /merge\((\w)\)/.exec(l)?.[1]).sort(), ['a', 'b', 'c'], 'all three merged into main')
})

test('a spec named again just as the running fleet takes it from the inbox is not queued twice', () => {
  const root = makeRepo(['b'])
  const dir = join(root, '.builder/fleet')
  mkdirSync(join(dir, 'inbox'), { recursive: true })
  writeFileSync(join(dir, 'lock'), String(process.pid)) // a fleet is running
  writeFileSync(join(dir, 'fleet.json'), JSON.stringify({ features: {} }))
  writeFileSync(join(dir, 'inbox/b'), '{}\n') // and b waits for it
  // The fleet takes b the moment after the second invocation has read fleet.json: row saved, then the drop removed.
  const shim = join(root, '.stub/takes.mjs')
  writeFileSync(
    shim,
    `import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
const read = fs.readFileSync
fs.readFileSync = (p, ...x) => {
  const text = read(p, ...x)
  if (String(p).endsWith('fleet/fleet.json') && fs.existsSync(${JSON.stringify(join(dir, 'inbox/b'))})) {
    fs.writeFileSync(p, JSON.stringify({ features: { b: { status: 'queued', runs: 0, branch: 'builder/b' } } }))
    fs.unlinkSync(${JSON.stringify(join(dir, 'inbox/b'))})
  }
  return text
}
syncBuiltinESMExports()
`,
  )
  const r = runFleet(root, ['b'], {}, { NODE_OPTIONS: `--import ${shim}` })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /b — already queued for the running fleet/)
  assert.equal(existsSync(join(dir, 'inbox/b')), false, 'no second drop')
})

test('an added spec that fails admission is refused with the reason and never queued', async () => {
  const root = makeRepo(['a', 'bad'])
  writeFileSync(join(root, 'docs/features/bad/MANIFEST.md'), 'size: md\nstate: spec\nnext: x\nnote: dirty\n') // uncommitted
  const scenario = { a: ['CHATTY:1500:audited', ...HAPPY.slice(1)] }
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const fleet = spawn('node', [FLEET, 'a'], { cwd: root, stdio: 'ignore', env: ENV(root, { FLEET_INBOX_POLL_MS: '100' }) })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  await until(() => existsSync(join(root, '.stub/calls.log')), 'a never started')
  const add = runFleet(root, ['bad'], scenario)
  assert.equal(add.status, 0)
  assert.match(add.stdout + add.stderr, /✗ bad — .*uncommitted changes/)
  assert.equal(existsSync(join(root, '.builder/fleet/inbox/bad')), false)
  assert.equal(await exited, 0)
  const fj = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  assert.equal('bad' in fj.features, false)
})

test('an inbox left by a fleet that died is drained at the next start', () => {
  const root = makeRepo(['a', 'b'])
  mkdirSync(join(root, '.builder/fleet/inbox'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/inbox/b'), '{}')
  const r = runFleet(root, ['a'], { a: HAPPY, b: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.equal(existsSync(join(root, '.builder/fleet/inbox/b')), false)
})

test('a parked feature named again while the fleet runs is unparked and re-queued', async () => {
  const root = makeRepo(['a', 'p'])
  const scenario = { a: ['CHATTY:2500:audited', ...HAPPY.slice(1)], p: ['BLOCK:"needs a human — next: /builder:agent"', ...HAPPY] }
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const fleet = spawn('node', [FLEET, 'a', 'p', '--parallel', '2'], { cwd: root, stdio: 'ignore', env: ENV(root, { FLEET_INBOX_POLL_MS: '100' }) })
  const exited = new Promise((r) => fleet.on('exit', (code) => r(code)))
  const fj = () => JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8'))
  await until(() => existsSync(join(root, '.builder/fleet/fleet.json')) && fj().features.p?.status === 'parked', 'p never parked')
  // Named again with its block still set: the running fleet clears it and retries.
  const add = runFleet(root, ['p'], scenario)
  assert.equal(add.status, 0, add.stderr)
  assert.match(add.stdout, /↳ p — re-queued for the running fleet/)
  assert.equal(await exited, 0)
  assert.equal(fj().features.p, undefined)
  assert.ok(archiveOf(root).p)
  assert.match(git(root, 'log', '--format=%s', 'main'), /^chore\(p\): unparked for a fleet retry — was: needs a human — next: \/builder:agent$/m)
  assert.match(readFileSync(join(root, '.stub/calls.log'), 'utf8'), /^start p build .*prior=yes/m, 'the run after the unpark is told why it parked')
})

test('naming a parked feature again unparks it: the block is cleared in a commit and the next run is told why', () => {
  const root = makeRepo(['a'])
  const scenario = { a: ['audited', 'BLOCK:plan wants to split — next: /builder:agent', 'planned', 'READY-PENDING', 'verified', 'SHIP'] }
  const first = runFleet(root, ['a'], scenario)
  assert.equal(first.fleet.features.a.status, 'parked')
  const dry = runFleet(root, ['a', '--dry-run'], scenario)
  assert.match(dry.stdout, /↻ a — unparks and retries — it was parked: plan wants to split/)
  const second = runFleet(root, ['a'], scenario)
  assert.equal(second.status, 0, second.stderr)
  assertLanded(second, 'a')
  assert.match(git(root, 'log', '--format=%s', 'main'), /^chore\(a\): unparked for a fleet retry — was: plan wants to split — next: \/builder:agent$/m)
  const starts = second.calls.filter((l) => l.startsWith('start'))
  assert.match(starts[2], /prior=yes/, 'the first run after the unpark carries the old reason')
  assert.match(starts[0], /prior=-/, 'the first fleet run had nothing to carry')
})

test('a spec blocked where it was written is admitted when named, and unparked in its worktree', () => {
  const root = makeRepo(['b'])
  const mf = join(root, 'docs/features/b/MANIFEST.md')
  writeFileSync(mf, `${readFileSync(mf, 'utf8')}blocked: "agent walk failed twice — the items still failing — clears when a human walks it"\n`)
  git(root, 'commit', '-qam', 'b parked by an older builder')
  const dry = runFleet(root, ['b', '--dry-run'], { b: HAPPY })
  assert.match(dry.stdout, /✓ b → builder\/b — unparks it — it was parked: agent walk failed twice/)
  const r = runFleet(root, ['b'], { b: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'b')
})

test('a parked feature not named stays parked', () => {
  const root = makeRepo(['a', 'b'])
  const first = runFleet(root, ['a', 'b'], { a: ['BLOCK:x — next: y'], b: ['BLOCK:x — next: y'] })
  assert.equal(first.fleet.features.a.status, 'parked')
  const second = runFleet(root, ['b'], { a: ['BLOCK:x — next: y'], b: ['BLOCK:x — next: y', 'audited', 'planned', 'READY-PENDING', 'verified', 'SHIP'] })
  assert.equal(second.fleet.features.a.status, 'parked', 'a was not named')
  assertLanded(second, 'b')
})

test('unparking starts the agent walk round cap over: rounds walked before it are recorded as history', () => {
  const root = makeRepo(['w'])
  const scenario = { w: ['READY-PENDING', 'BLOCK:agent walk failed five rounds — next: a human walk', 'BLOCK:still failing — next: a human walk'] }
  const first = runFleet(root, ['w'], scenario)
  const wt = first.fleet.features.w.worktree
  for (const n of [1, 2, 5]) mkdirSync(join(wt, `.builder/w/agent-walk/round-${n}`), { recursive: true })
  const second = runFleet(root, ['w'], scenario)
  assert.equal(second.fleet.features.w.status, 'parked')
  assert.equal(readFileSync(join(wt, '.builder/w/agent-walk/unparked-after'), 'utf8'), '5\n')
})

// ---- the park record and automatic retries -----------------------------------------------

const wtFile = (r, feature, name) => join(r.fleet.features[feature].worktree, 'docs/features', feature, name)

test('a park is retried automatically, up to agent_walk.auto_unpark times in one fleet run', () => {
  const root = makeRepo(['a'], { lines: ['auto_unpark: 1'] })
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:plan wants to split — next: /builder:agent', 'planned', 'READY-PENDING', 'verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'a')
  const log = git(root, 'log', '--format=%s', 'main')
  assert.match(log, /^chore\(a\): unparked for a fleet retry — was: plan wants to split/m)
  assert.match(r.calls.filter((l) => l.startsWith('start'))[2], /prior=yes/)
})

test('an automatic retry stops at the cap and the feature stays parked with the newest reason', () => {
  const root = makeRepo(['a'], { lines: ['auto_unpark: 1'] })
  const r = runFleet(root, ['a'], { a: ['BLOCK:first — next: x', 'BLOCK:second — next: y'] })
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.equal(r.fleet.features.a.reason, 'second — next: y')
  assert.equal(r.calls.filter((l) => l.startsWith('start')).length, 2)
})

test('a human-step park is never retried automatically', () => {
  const root = makeRepo(['a'], { lines: ['auto_unpark: 2'] })
  const r = runFleet(root, ['a'], { a: ['PARK-HUMAN:the web app commits by hand — next: commit phase 2, then /builder:agent', 'audited'] })
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.equal(r.calls.filter((l) => l.startsWith('start')).length, 1)
})

test('low persistence (rush) gets no automatic retry', () => {
  for (const line of ['profile: rush', 'tests: slice=own end=touched review=end persist=low']) {
    const root = makeRepo(['a'], { lines: ['auto_unpark: 2'], manifest: [line] })
    const r = runFleet(root, ['a'], { a: ['BLOCK:stuck', 'audited'] })
    assert.equal(r.fleet.features.a.status, 'parked', line)
    assert.equal(r.calls.filter((l) => l.startsWith('start')).length, 1, line)
    assert.equal(r.calls.filter((l) => /unpark/.test(l)).length, 0, line)
  }
})

test('a park waiting for your walk is a human step, never retried', () => {
  const root = makeRepo(['a'], { lines: ['auto_unpark: 2'], manifest: ['profile: thorough-you'] })
  const reason = 'waiting for your walk — next: /builder:resume --path docs/features/a'
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:' + reason, 'planned'] })
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.equal(r.fleet.features.a.reason, reason)
  assert.equal(r.calls.filter((l) => l.startsWith('start')).length, 2, 'the audited run and the parking run, no retry')
  const rec = readFileSync(wtFile(r, 'a', 'PARKED.md'), 'utf8')
  assert.match(rec, /^kind: human-step$/m)
  assert.match(rec, /^## Your choices\n1\. Walk it yourself now — `\/builder:resume --path docs\/features\/a`\n2\. Leave it for now/m)
  assert.match(readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8'), /  choices:\n    1\. Walk it yourself now — \/builder:resume --path docs\/features\/a\n/)
})

test('a human-step park record the run wrote itself gains the choices, committed', () => {
  const root = makeRepo(['a'])
  const reason = 'waiting for your walk — next: /builder:resume --path docs/features/a'
  const r = runFleet(root, ['a'], { a: ['audited', 'PARK-HUMAN:' + reason] })
  assert.equal(r.fleet.features.a.reason, reason)
  const rec = readFileSync(wtFile(r, 'a', 'PARKED.md'), 'utf8')
  assert.match(rec, /^## What is stuck\nwritten by the run$/m, 'kept as the run wrote it')
  assert.match(rec, /^## Your choices\n1\. Walk it yourself now — `\/builder:resume --path docs\/features\/a`\n2\. Leave it for now/m)
  assert.equal(git(r.fleet.features.a.worktree, 'status', '--porcelain', '--', 'docs'), '', 'committed')
})

test('the fleet writes a park record when the parking run left none; an unpark adds to its history', () => {
  const root = makeRepo(['a'])
  const first = runFleet(root, ['a'], { a: ['audited', 'BLOCK:the pane opens on a struck preview — next: a human walk'] })
  const rec = readFileSync(wtFile(first, 'a', 'PARKED.md'), 'utf8')
  assert.match(rec, /^# a — parked$/m)
  assert.match(rec, /^kind: stuck$/m)
  assert.match(rec, /^blocked: "the pane opens on a struck preview — next: a human walk"$/m)
  assert.match(rec, /^## What is stuck\nthe pane opens on a struck preview$/m)
  assert.match(rec, /^## Evidence\n- the run that parked it: .*a-02\.log/m)
  assert.match(rec, /^## Recommended next step\na human walk$/m)
  assert.match(rec, /^## History\n- \d{4}-\d{2}-\d{2} parked — the pane opens on a struck preview$/m)
  assert.equal(git(first.fleet.features.a.worktree, 'status', '--porcelain', '--', 'docs'), '', 'the record is committed')
  const second = runFleet(root, ['a'], { a: ['audited', 'BLOCK:the pane opens on a struck preview — next: a human walk', 'BLOCK:still the pane — next: a human walk'] })
  const again = readFileSync(wtFile(second, 'a', 'PARKED.md'), 'utf8')
  assert.match(again, /unparked by a person — named to \/builder:agent or \/builder:fleet/)
  assert.match(again, /^blocked: "still the pane — next: a human walk"$/m, 'the second park rewrote the record')
  assert.match(again, /parked — the pane opens on a struck preview[\s\S]*parked — still the pane/, 'history kept growing')
})

test('a park record the parking run wrote itself is kept as written', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a'], { a: ['PARK-RECORD:the pane default — next: a human walk'] })
  assert.match(readFileSync(wtFile(r, 'a', 'PARKED.md'), 'utf8'), /written by the run/)
})

test('a feature already in the archive is refused as shipped', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, 'docs/features/_archive/z'), { recursive: true })
  writeFileSync(join(root, 'docs/features/_archive/z/SPEC.md'), '# z — spec\n> ✅ SHIPPED 2026-09-01 — PR #3 · none\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'z archived')
  const r = runFleet(root, ['z', '--dry-run'], {})
  assert.match(r.stdout, /✗ z — .*already shipped/)
})

test('a child whose dependency landed in an earlier fleet run starts at once', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: 'api' })
  assertLanded(runFleet(root, ['api'], { api: HAPPY }), 'api')
  const r = runFleet(root, ['ui'], { ui: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assertLanded(r, 'ui')
})

test('a done row an older fleet left is archived on the next run, its logs with it', () => {
  const root = makeRepo(['a'])
  mkdirSync(join(root, '.builder/fleet/logs'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/logs/old-01.log'), 'x')
  writeFileSync(join(root, '.builder/fleet/logs/old-b-01.log'), 'another feature')
  writeFileSync(
    join(root, '.builder/fleet/fleet.json'),
    JSON.stringify({ target: 'release', features: { old: { status: 'done', runs: 5, branch: 'builder/old', worktree: null, pr: '#9', reason: null, merged: 'abc1234' } } })
  )
  const r = runFleet(root, [], {})
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(r.fleet.features, {})
  assert.equal(r.fleet.archived, 1)
  assert.deepEqual({ ...r.archived.old, landedAt: '-' }, { feature: 'old', branch: 'builder/old', target: 'release', merged: 'abc1234', pr: '#9', runs: 5, runsThisTime: 0, timing: [], lanes: {}, size: null, tests: 'walk=full review=slice', profile: null, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, costUsd: 0, byKind: {}, orchestrator: { runs: 0, turns: 0, sumCtx: 0, peakCtx: 0 }, costByModel: {}, quality: null, wallMs: null, stages: null, walkQueueMs: null, walk: null, verify: null, landedAt: '-' })
  assert.ok(existsSync(join(root, '.builder/fleet/logs/_archive/old/old-01.log')))
  assert.ok(existsSync(join(root, '.builder/fleet/logs/old-b-01.log')), 'a feature whose name starts the same keeps its logs')
})

test('--status --archived lists the latest landings', () => {
  const root = makeRepo(['a', 'b'])
  runFleet(root, ['a', 'b'], { a: HAPPY, b: HAPPY })
  assert.ok(!existsSync(join(root, '.builder/fleet/seen')), 'a landing is new until the status is opened')
  const st = runFleet(root, ['--status'], {})
  assert.ok(existsSync(join(root, '.builder/fleet/seen')), 'opening the status marks what landed as seen')
  assert.match(st.stdout, /^2 archived \(last: [ab], just now\) · \/builder:fleet:status --archived for the latest 20$/m)
  const ar = runFleet(root, ['--status', '--archived', '1'], {})
  assert.equal(ar.status, 0, ar.stderr)
  assert.match(ar.stdout, /# builder fleet — archive: latest 1 of 2/)
  assert.match(ar.stdout, /\| [ab] \| full · slice \| \d+s \| \$0\.40 \| — \| [0-9a-f]{7,} \| — \| just now \|/)
  const none = runFleet(makeRepo(['c']), ['--status', '--archived'], {})
  assert.match(none.stdout, /No feature has landed from this fleet yet\./)
})

test('archived logs older than keep_logs are pruned at fleet start', () => {
  const root = makeRepo(['a'], { lines: ['keep_logs: 1'] })
  const base = join(root, '.builder/fleet/logs/_archive')
  for (const n of ['stale', 'fresh']) {
    mkdirSync(join(base, n), { recursive: true })
    writeFileSync(join(base, n, `${n}-01.log`), 'x')
  }
  const old = new Date(Date.now() - 3 * 86400000)
  utimesSync(join(base, 'stale', 'stale-01.log'), old, old)
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(existsSync(join(base, 'stale')), false)
  assert.ok(existsSync(join(base, 'fresh')))
  assert.ok(existsSync(join(base, 'a', 'a-01.log')), 'this run’s landing is archived after the prune')
})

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
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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

// ---- 4.9.2: migrations a landing brings reach the dev DB this checkout serves ----------------
function readinessRepo(mode, sql = 'CREATE TABLE "a" ();') {
  const root = makeRepo(['a'])
  const cfg = join(root, '.claude/builder.md')
  const apply = `node -e "require('fs').writeFileSync('applied.txt','yes')"`
  const regen = `node -e "require('fs').writeFileSync('regenerated.txt','yes')"`
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('---\nbody\n',
    `---\n\n## Walk readiness\n\n\`\`\`\nmigrations: db/migrations\napply:      ${apply}\napply_mode: ${mode}   # test\nregenerate: ${regen}\n\`\`\`\n`))
  git(root, 'commit', '-qam', 'readiness')
  git(root, 'checkout', '-q', '-b', 'builder/a')
  mkdirSync(join(root, 'db/migrations/001'), { recursive: true })
  writeFileSync(join(root, 'db/migrations/001/migration.sql'), sql)
  git(root, 'add', 'db')
  git(root, 'commit', '-qm', 'a migration')
  git(root, 'checkout', '-q', 'main')
  return root
}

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
  assert.equal(r.status, 0, r.stderr)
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


// ---- 5.2: batched walks ------------------------------------------------------------------------

test('batched walks: two features walk together — one walk branch, one env, one session per step — then verify and ship in the pool', async () => {
  // both already built, so both wait for the walk lane when it starts: one batch
  const { root, starts } = await walkEnvRepo(['a', 'b'], { manifest: ['state: built', 'tests: slice=own end=risk review=end'] })
  const r = runFleet(root, ['a', 'b'], { a: ['signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST)
  assert.equal(r.status, 0, r.stderr)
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
  assert.equal(r.status, 0, r.stderr)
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

/**
 * Built features whose branches (the `stale` ones) each conflict with the target itself: `feat/<x>` rewrites
 * `<x>.txt`, and the target rewrote the same line after the branches were cut. Neither merges into
 * the walk worktree (the target) until it is synced.
 */
async function staleRepo(features, { stale = features } = {}) {
  const env = await walkEnvRepo(features, { manifest: ['state: built', 'tests: slice=own end=risk review=end'] })
  const { root } = env
  features = stale
  for (const x of features) writeFileSync(join(root, `${x}.txt`), 'base\n')
  for (const x of features) writeFileSync(join(root, 'docs/features', x, 'MANIFEST.md'), `size: md\nstate: built\nbranch: feat/${x}\ntests: slice=own end=risk review=end\nnext: x\n`)
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'built features')
  for (const x of features) {
    git(root, 'switch', '-q', '-c', `feat/${x}`)
    writeFileSync(join(root, `${x}.txt`), `${x}'s change\n`)
    git(root, 'commit', '-qam', `${x} changes ${x}.txt`)
    git(root, 'switch', '-q', 'main')
  }
  for (const x of features) writeFileSync(join(root, `${x}.txt`), 'the target moved on\n')
  git(root, 'commit', '-qam', 'the target changes every feature file')
  return env
}

test('batched walks: two built features that each conflict with the target are synced by an agent, then walk together', async () => {
  const { root } = await staleRepo(['a', 'b'])
  const r = runFleet(root, ['a', 'b'], { a: ['signed-off', 'verified', 'SHIP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST, { timeout: 90_000 })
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
  const r = runFleet(root, ['a', 'b'], { 'a:resolve': ['NOOP', 'NOOP'], b: ['signed-off', 'verified', 'SHIP'] }, FAST, { timeout: 90_000 })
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
  assert.equal(r.status, 0, r.stderr)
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
  for (let i = 0; i < 600 && !archiveOf(root).a; i++) await new Promise((res) => setTimeout(res, 100))
})

test('--detach whose child exits before taking the lock says so, with the tail of fleet.out', () => {
  const root = makeRepo(['a'])
  const r = runFleet(root, ['a', '--into', 'no-such-branch', '--detach'], {})
  assert.doesNotMatch(r.stdout, /fleet started detached/)
  assert.notEqual(r.status, 0)
  assert.match(r.stdout + r.stderr, /fleet exited at once/)
  assert.match(r.stdout + r.stderr, /no-such-branch/, 'the tail of fleet.out is shown')
})

test('a planned feature with a go-ahead starts its build lane on /builder:build; one not yet planned on /builder:resume', () => {
  const root = makeRepo(['p', 's'], { manifest: [] })
  writeFileSync(join(root, 'docs/features/p/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: t 2026-10-03\nnext: x\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'planned')
  const r = runFleet(root, ['p', 's'], { p: HAPPY.slice(HAPPY.indexOf('building')), s: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const first = (f) => r.calls.find((l) => l.startsWith(`start ${f} build`))
  assert.match(first('p'), / cmd=\/builder:build /)
  assert.match(first('s'), / cmd=\/builder:resume /)
})

test('an audited feature with nothing open starts on /builder:plan; one with an OPEN decision on /builder:resume', () => {
  const root = makeRepo(['a', 'o'], { manifest: ['state: audited'] })
  const spec = (row) => `# F\n\n## Decisions\n\n| # | Decision | Ruling | Who / date |\n|---|---|---|---|\n${row}\n\n## Findings & risks\n\n| # | Finding | Resolution |\n|---|---|---|\n`
  writeFileSync(join(root, 'docs/features/a/SPEC.md'), spec('| D1 | x | y — why; not z | auto (recommended) 2026-10-31 |'))
  writeFileSync(join(root, 'docs/features/o/SPEC.md'), spec('| D1 | x | OPEN — recommend y | |'))
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'audited')
  const r = runFleet(root, ['a', 'o'], { a: HAPPY.slice(1), o: HAPPY.slice(1) })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const first = (f) => r.calls.find((l) => l.startsWith(`start ${f} build`))
  assert.match(first('a'), / cmd=\/builder:plan /)
  assert.match(first('o'), / cmd=\/builder:resume /)
})

test('the build lane reads the worktree manifest, not the main tree\'s: planned with no go-ahead starts on /builder:resume, and once the worktree is building on /builder:build', () => {
  const root = makeRepo(['n'])
  writeFileSync(join(root, 'docs/features/n/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: none\nnext: x\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'planned')
  const r = runFleet(root, ['n'], { n: HAPPY.slice(HAPPY.indexOf('planned')) })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start n build'))
  assert.match(starts[0], / cmd=\/builder:resume /, 'planned, no go-ahead')
  assert.ok(starts.some((l) => / READY-PENDING /.test(l) && / cmd=\/builder:build /.test(l)), 'main tree still says planned; the worktree says building:\n' + starts.join('\n'))
})

test('fleet start: a feature whose branch overlaps the uncommitted changes in the target checkout gets a note, not a park', () => {
  const root = makeRepo(['u', 'v'])
  writeFileSync(join(root, 'shared.txt'), 'base\n')
  writeFileSync(join(root, 'docs/features/u/MANIFEST.md'), 'size: md\nstate: building\nbranch: feat/u\nnext: x\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'u building')
  git(root, 'switch', '-q', '-c', 'feat/u')
  writeFileSync(join(root, 'shared.txt'), 'the feature\n')
  git(root, 'commit', '-qam', 'u changes shared')
  git(root, 'switch', '-q', 'main')
  writeFileSync(join(root, 'shared.txt'), 'mine\n')
  writeFileSync(join(root, 'scratch.txt'), 'not the feature\n')
  const r = runFleet(root, ['u', 'v'], { u: ['BLOCK:stop here'], v: ['BLOCK:stop here'] })
  const notes = r.fleet.notes.filter((n) => /will need you to land/.test(n))
  assert.deepEqual(notes, ['⚠ u will need you to land: 1 file you are editing overlaps it — /builder:fleet:status'], JSON.stringify(r.fleet.notes))
  assert.doesNotMatch(r.fleet.features.u.reason ?? '', /uncommitted|overlap/)
  assert.equal(readFileSync(join(root, 'shared.txt'), 'utf8'), 'mine\n', 'the edit is left as it was')
  // Once the edit is gone, the next run says nothing about it.
  git(root, 'checkout', '--', 'shared.txt')
  const again = runFleet(root, ['u', 'v'], { u: ['BLOCK:stop here'], v: ['BLOCK:stop here'] })
  assert.deepEqual(again.fleet.notes.filter((n) => /will need you to land/.test(n)), [], JSON.stringify(again.fleet.notes))
})

// ---- group lanes: overlaps found while running (D10–D13) ------------------------------------------
test('D11: a ruling in rulings.md widens the feature’s footprint — two plans that share nothing group once it names the other’s path', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/a.txt'], b: ['app/b.txt'] })
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/rulings.md'), '- 2026-11-16 b: b moves the shared helper into a.txt (paths: app/a.txt)\n')
  const r = runFleet(root, ['a', 'b'], { a: ['BLOCK:hold here'], b: ['BLOCK:hold here'] })
  assert.equal(r.fleet.features.a.group, 'g-a', JSON.stringify(r.fleet.features))
  assert.equal(r.fleet.features.b.group, 'g-a')
  assert.deepEqual(r.fleet.groups['g-a'].members, ['a', 'b'])
})

test('D10: a lane that starts changing a path in another feature’s footprint after it started building waits for that one to land, then lands — a note names the path', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/b.txt'] })
  const r = runFleet(root, ['a', 'b'], {
    a: ['SLOW:COMMIT:app/a.txt:building', 'SLOW:READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'],
    b: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'],
  }, { STUB_SLOW_MS: '1500' }, { timeout: 120000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${JSON.stringify(r.fleet.features)}\n${r.calls.join('\n')}`)
  assertLanded(r, 'a')
  assertLanded(r, 'b')
  assert.ok((r.fleet.notes ?? []).includes('b now touches app/shared.txt, which a changes too — it has started building, so it waits for it to land'), JSON.stringify(r.fleet.notes))
  const merges = git(root, 'log', '--format=%s', '--first-parent', '--reverse', 'main').split('\n').filter((l) => /^merge\(/.test(l))
  assert.deepEqual(merges.map((l) => /^merge\((\w+)\)/.exec(l)[1]), ['a', 'b'], 'b landed after a')
})

test('D3/D16: the dry run lists each group, its members in order and why they overlap — and writes nothing', () => {
  const root = makeRepo(['a', 'b', 'c'])
  plannedWith(root, { a: ['app/shared.txt', 'app/a.txt'], b: ['app/shared.txt'], c: ['app/c.txt'] })
  const dry = runFleet(root, ['a', 'b', 'c', '--dry-run'], {})
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /^  group g-a: a → b — one lane, built in this order, landed as one \(a → b: share app\/shared\.txt\)$/m)
  assert.doesNotMatch(dry.stdout, /group g-c/)
  assert.equal(existsSync(join(root, '.builder/fleet/fleet.json')), false, 'nothing written')  // With rows already in the fleet (a stopped run), the dry run reads them too.
  runFleet(root, ['a', 'b'], { a: ['BLOCK:hold'], b: ['BLOCK:hold'] })
  const again = runFleet(root, ['a', 'b', 'c', '--dry-run'], {})
  assert.equal(again.status, 0, again.stderr)
  assert.match(again.stdout, /^  group g-a: a → b — /m)
})

test('D13: split advice when two grouped features share a few paths — once — and none for an interface-only overlap', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/one.txt', 'app/two.txt', 'app/a.txt'], b: ['app/one.txt', 'app/two.txt', 'app/b.txt'] })
  const r = runFleet(root, ['a', 'b'], { a: ['BLOCK:hold'], b: ['BLOCK:hold'] })
  const advice = (r.fleet.notes ?? []).filter((n) => /share \d+ paths?/.test(n))
  assert.deepEqual(advice, ['a and b share 2 paths (app/one.txt, app/two.txt) — a prerequisite feature that takes the shared change would let them build in parallel'])

  const iface = makeRepo(['c', 'd'])
  writeFileSync(join(iface, 'docs/features/c/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: auto (recommended) 2026-11-14\nnext: x\n')
  writeFileSync(join(iface, 'docs/features/d/MANIFEST.md'), 'size: md\nstate: planned\ngo-ahead: auto (recommended) 2026-11-14\nnext: x\n')
  writeFileSync(join(iface, 'docs/features/c/PLAN.md'), '# c\n\n### Task 1: c\n\n**Files:**\n- Modify: `app/c.txt`\n\n**Interfaces:**\n- Produces: `tagsFor(id)`\n\n- [ ] Step 1\n')
  writeFileSync(join(iface, 'docs/features/d/PLAN.md'), '# d\n\n### Task 1: d\n\n**Files:**\n- Modify: `app/d.txt`\n\n**Interfaces:**\n- Uses `tagsFor(id)`\n\n- [ ] Step 1\n')
  git(iface, 'add', '-A')
  git(iface, 'commit', '-qm', 'planned')
  const q = runFleet(iface, ['c', 'd'], { c: ['BLOCK:hold'], d: ['BLOCK:hold'] })
  assert.equal(q.fleet.features.d.group, 'g-c', 'an interface overlap groups them')
  assert.ok(!(q.fleet.notes ?? []).some((n) => /share \d+ path/.test(n)), JSON.stringify(q.fleet.notes))
})

test('D12: a spec edit that lands on the target while a feature builds pauses it for /builder:revise — a human step, never retried, said in its manifest', async () => {
  // Automatic retries on, as a person's config has them: a revision is not one an agent retries.
  const root = makeRepo(['a'], { lines: ['auto_unpark: 2'] })
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ a: ['audited', 'SLOW:planned', 'building', 'NOOP'] }))
  const fleet = spawn('node', [FLEET, 'a'], { cwd: root, stdio: 'ignore', env: ENV(root, { STUB_SLOW_MS: '2500', FLEET_KEEP_STOPPED_WORKTREES: '1' }) })
  const exited = new Promise((res) => fleet.on('exit', res))
  const calls = () => (existsSync(join(root, '.stub/calls.log')) ? readFileSync(join(root, '.stub/calls.log'), 'utf8') : '')
  for (let i = 0; i < 200 && !/start a \S+ \d+ SLOW:planned /.test(calls()); i++) await new Promise((res) => setTimeout(res, 50))
  // The human revises the spec on main while the slow run goes on.
  writeFileSync(join(root, 'docs/features/a/SPEC.md'), '# a — spec\n\nA changed requirement.\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'docs(a): a changed requirement')
  await exited
  const f = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).features.a
  assert.equal(f.status, 'parked', JSON.stringify(f))
  assert.equal(f.reason, 'revising: its spec changed on main — next: /builder:revise --path docs/features/a')
  assert.equal(f.autoUnparks ?? 0, 0, 'not retried')
  assert.ok(!/start a \S+ \d+ building /.test(calls()), `it never built on the old spec:\n${calls()}`)
  assert.match(git(root, 'show', `${f.branch}:docs/features/a/MANIFEST.md`), /^blocked: "revising: its spec changed on main — next: \/builder:revise --path docs\/features\/a"$/m)
})

test('D10: members of one overlap cut by group_max never wait on each other — the cut groups land in order', () => {
  const root = makeRepo(['a', 'b', 'c'], { lines: ['group_max: 2'] })
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'], c: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b', 'c'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail], c: ['COMMIT:app/c.txt:building', ...tail] }, {}, { timeout: 180000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 0, `${r.stderr}\n${JSON.stringify(r.fleet.features)}\n${r.calls.join('\n')}`)
  for (const x of ['a', 'b', 'c']) assertLanded(r, x)
  assert.ok(!(r.fleet.notes ?? []).some((n) => /now touches/.test(n)), `the cut is no new collision: ${JSON.stringify(r.fleet.notes)}`)
})


test('D12: the baseline is taken when the lane is admitted — a spec edit while the feature waits for a slot still pauses it', async () => {
  const root = makeRepo(['a', 'b'])
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ a: ['SLOW:audited', 'BLOCK:hold'], b: ['audited', 'planned'] }))
  const fleet = spawn('node', [FLEET, 'a', 'b', '--parallel', '1'], { cwd: root, stdio: 'ignore', env: ENV(root, { STUB_SLOW_MS: '2500', FLEET_KEEP_STOPPED_WORKTREES: '1' }) })
  const exited = new Promise((res) => fleet.on('exit', res))
  const calls = () => (existsSync(join(root, '.stub/calls.log')) ? readFileSync(join(root, '.stub/calls.log'), 'utf8') : '')
  for (let i = 0; i < 200 && !/start a \S+ \d+ SLOW:audited /.test(calls()); i++) await new Promise((res) => setTimeout(res, 50))
  assert.doesNotMatch(calls(), /start b /, 'b is still waiting for a slot')
  writeFileSync(join(root, 'docs/features/b/SPEC.md'), '# b — spec\n\nChanged while b waited.\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'docs(b): changed while it waited')
  await exited
  const f = JSON.parse(readFileSync(join(root, '.builder/fleet/fleet.json'), 'utf8')).features.b
  assert.equal(f.reason, 'revising: its spec changed on main — next: /builder:revise --path docs/features/b', JSON.stringify(f))
  assert.doesNotMatch(calls(), /start b /, 'b never ran on the old spec')
})
