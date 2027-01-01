// The fleet — which branch a fleet lands on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { git, makeRepo, runFleet, assertLanded, HAPPY, withVerify } from './fixtures/fleet-kit.mjs'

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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
  assert.equal(r.status, 0, r.stderr + r.stdout)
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
