// The fleet — specs named while a fleet runs, unparking and retries.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { FLEET, git, makeRepo, runFleet, archiveOf, assertLanded, HAPPY, program, ENV, until, wtFile } from './fixtures/fleet-kit.mjs'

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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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

test('a park is retried automatically, up to agent_walk.auto_unpark times in one fleet run', () => {
  const root = makeRepo(['a'], { lines: ['auto_unpark: 1'] })
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:plan wants to split — next: /builder:agent', 'planned', 'READY-PENDING', 'verified', 'SHIP'] })
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.equal(existsSync(join(base, 'stale')), false)
  assert.ok(existsSync(join(base, 'fresh')))
  assert.ok(existsSync(join(base, 'a', 'a-01.log')), 'this run’s landing is archived after the prune')
})
