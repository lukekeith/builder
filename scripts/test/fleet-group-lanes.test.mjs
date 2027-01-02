// The fleet — a group walks and lands as one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import { spawnSync, execFileSync } from 'node:child_process'
import { git, makeRepo, runFleet, assertLanded, withVerify, RED_CHECK, walkEnvRepo, FAST, program, planOf, plannedWith, endOfStep, shaOf, mergeRequests, startTs, firstParentMerges, onMain, PAUSING_CHECK, stopBlocks } from './fixtures/fleet-kit.mjs'

test('group lanes: a group of two walks once, in one batch, only once both are built — and only the tip’s merge tier is requested at walk start', async () => {
  const { root, starts } = await walkEnvRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'SIGNOFF', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, FAST, { timeout: 300000 })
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
  }, FAST, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['BLOCK:walked'], b: ['BLOCK:walked'] }, FAST, { timeout: 300000 })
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
  }, FAST, { timeout: 300000 })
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
  }, FAST, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 300000 })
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

test('group lanes: a group of two lands as one — one merge into the target, through the tip, an archive row each', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, RED_CHECK)
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/RED:building', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail, `TOUCH:${pause}:SHIP`], b: ['COMMIT:app/b.txt:building', ...tail, 'SHIP'] }, {}, { timeout: 300000 })
  assert.equal(r.signal, null, 'the fleet never finished:\n' + r.calls.join('\n'))
  assert.equal(r.status, 1, `${r.stderr}\n${r.calls.join('\n')}`)
  assert.deepEqual(firstParentMerges(root), [], 'nothing landed')
  assert.deepEqual(r.archived, {})
  assert.equal(r.fleet.features.a.status, 'parked')
  assert.match(r.fleet.features.a.reason, /^revising — next: \/builder:revise --path docs\/features\/a$/)
  assert.equal(r.fleet.features.b.status, 'parked')
  assert.equal(r.fleet.features.b.reason, 'group g-a did not land: a is blocked: paused for a revision — next: settle a, then pick a, b in /builder:agent')
})

test('group lanes: a pause filed while the tip’s merge tier runs shuts the gate before the release — nothing lands, each member told once', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, PAUSING_CHECK(root))
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  // b's code after its walk-start run: the held run can't carry, so the landing asks for a new one — the run that files the pause.
  const r = runFleet(root, ['a', 'b'], {
    a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'],
    b: ['COMMIT:app/b.txt:building', 'READY-PENDING', 'built', 'signed-off', 'COMMIT:app/PAUSE-A:verified', 'SHIP'],
  }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/PAUSE-A:building', ...tail], b: ['COMMIT:app/RED:building', ...tail] }, {}, { timeout: 300000 })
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
  }, {}, { timeout: 300000 })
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
