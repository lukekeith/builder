// The fleet — chains, and features whose plans share a path.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { git, makeRepo, runFleet, assertLanded, HAPPY, program, plannedWith, stepOf, endOfStep, shaOf } from './fixtures/fleet-kit.mjs'

// Group lanes (D4): a child whose dependency is in the same run joins its group — it plans beside it,
// stacks on its built branch, and lands after it — instead of waiting for it to merge.
test('a program chain runs to the end in one fleet run: the child joins its dependency\'s group and the two land together', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: 'api' })
  const dry = runFleet(root, ['api', 'ui', '--dry-run'], {})
  assert.match(dry.stdout, /✓ api → builder\/api/)
  assert.match(dry.stdout, /✓ ui → builder\/ui — ui joins api's group \(declared: Depends on api\)/)
  const r = runFleet(root, ['api', 'ui'], { api: HAPPY, ui: HAPPY }, {}, { timeout: 300000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'api')
  assertLanded(r, 'ui')
  // No member lands alone (D9): the group lands as one merge, through its tip.
  const merges = git(root, 'log', '--format=%s', '--first-parent', 'main').split('\n').filter((l) => /^merge\(/.test(l))
  assert.deepEqual(merges, ['merge(api, ui): agent-verified, not human-tested'])
})

test('a child whose dependency parks is parked too, saying why', () => {
  const root = makeRepo(['api', 'ui'])
  program(root, ['api', 'ui'], { ui: '#1' })
  const r = runFleet(root, ['api', 'ui'], { api: ['audited', 'BLOCK:needs a human'], ui: ['audited', 'PLAN:app/ui.txt:planned', 'building'] }, {}, { timeout: 300000 })
  assert.equal(r.signal, null)
  assert.equal(r.fleet.features.api.status, 'parked')
  assert.equal(r.fleet.features.ui.status, 'parked')
  assert.equal(r.fleet.features.ui.reason, 'waits on api (parked) to build first (group g-api), which it never did — next: settle api, then pick both in /builder:agent')
  assert.ok(!r.calls.some((l) => l.startsWith('start ui ') && l.split(' ')[4] === 'building'), 'ui never built')
})

test('two planned features whose plans share a path stack in one lane: the second builds only once the first is built, on top of its commits', () => {
  const root = makeRepo(['a', 'b'])
  plannedWith(root, { a: ['app/shared.txt'], b: ['app/shared.txt'] })
  const tail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['SLOW:building', 'READY-PENDING', 'verified', 'SHIP'], b: ['SLOW:building', 'READY-PENDING', 'verified', 'SHIP'] }, { STUB_SLOW_MS: '600' }, { timeout: 300000 })
  assert.equal(r.signal, null)
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/shared.txt:building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP'], b: ['building'] }, {}, { timeout: 300000 })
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
  }, { STUB_SLOW_MS: '3000' }, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['SLOW:signed-off', 'verified', 'SHIP'], b: ['SHIP'] }, { STUB_SLOW_MS: '1000' }, { timeout: 300000 })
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
