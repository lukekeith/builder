// The fleet — where a build starts, and features that overlap.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { FLEET, git, makeRepo, runFleet, assertLanded, HAPPY, plannedWith, ENV } from './fixtures/fleet-kit.mjs'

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
