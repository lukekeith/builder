// The fleet — generated files, and a target that moved on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { git, makeRepo, runFleet, assertLanded, HAPPY, withGenerated, laggingBranch, conflictingBranch, plannedWith, BUILT } from './fixtures/fleet-kit.mjs'

test('D15: two features that both change a generated file land with no agent resolving it — the file is made again by generated.command', () => {
  const root = makeRepo(['a', 'b'])
  withGenerated(root)
  const tail = ['COMMIT:gen/index.txt:READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:PREPEND:gen/index.txt:building', ...tail], b: ['COMMIT:app/b.txt:APPEND:gen/index.txt:building', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', 'COMMIT:gen/index.txt:READY-PENDING', ...tail], b: ['COMMIT:app/b.txt:building', 'DELETE:gen/index.txt:READY-PENDING', ...tail] }, {}, { timeout: 300000 })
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
  const r = runFleet(root, ['a', 'b'], { a: ['COMMIT:app/a.txt:building', ...tail], b: ['COMMIT:app/b.txt:building', ...tail] }, {}, { timeout: 300000 })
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  assert.ok(!(r.fleet.notes ?? []).some((n) => /changed since its agent sign-off/.test(n)), JSON.stringify(r.fleet.notes))
  assert.equal(r.calls.filter((l) => /^start a walk .* SIGNOFF /.test(l)).length, 1, r.calls.join('\n'))
})

test('D15: agent_walk.after_land runs in the main checkout once per landing; a failing one is a note', () => {
  const out = join(tmpdir(), `after-land-${process.pid}-${Date.now()}`)
  const root = makeRepo(['a', 'b'], { lines: [`after_land: pwd >> ${out}; echo {feature} >> ${out}`] })
  const r = runFleet(root, ['a', 'b'], { a: HAPPY, b: HAPPY }, {}, { timeout: 300000 })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const lines = readFileSync(out, 'utf8').trim().split('\n')
  assert.equal(lines.length, 4, lines.join('\n'))
  assert.deepEqual([lines[0], lines[2]].map((l) => realpathSync(l)), [realpathSync(root), realpathSync(root)])
  assert.deepEqual([lines[1], lines[3]].sort(), ['a', 'b'])

  // A group lands as one merge: after_land runs once for it.
  const gout = join(tmpdir(), `after-land-g-${process.pid}-${Date.now()}`)
  const grp = makeRepo(['g1', 'g2'], { lines: [`after_land: echo {feature} >> ${gout}`] })
  plannedWith(grp, { g1: ['app/shared.txt'], g2: ['app/shared.txt'] })
  const gtail = ['READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']
  const g = runFleet(grp, ['g1', 'g2'], { g1: ['COMMIT:app/shared.txt:building', ...gtail], g2: ['COMMIT:app/g2.txt:building', ...gtail] }, {}, { timeout: 300000 })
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
