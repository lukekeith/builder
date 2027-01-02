import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { loadConfig } from '../config.mjs'
import { plan, apply } from '../signoff-merged.mjs'
import { openFeature } from '../feature-core.mjs'
import { signoffHuman } from '../condense.mjs'
import './fixtures/quick-path.mjs'

process.env.BUILDER_TODAY = '2026-12-15'

const REG = 'docs/features'
const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const text = (root, p) => readFileSync(join(root, p), 'utf8')
const short = (root, ref) => git(root, ['rev-parse', '--short', ref])

function write(root, files) {
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true })
    writeFileSync(join(root, p), body)
  }
}
function commit(root, files, msg) {
  write(root, files)
  git(root, ['add', '-A'])
  git(root, ['commit', '-qm', msg])
  return git(root, ['rev-parse', 'HEAD'])
}

const SPEC = (n, header = '') => `# ${n} — spec\n${header}> md · no ticket\n\n## Idea\nx\n\n## Plan\n\n- Phase 1 · Task 1\n\n## Testing\ny\n`
const MF = (extra) => `size: md\napps: app\n${extra}next: x\n`

/** A repo on main with an origin, and one feature per eligibility case. */
function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'som-')))
  const root = join(base, 'repo')
  mkdirSync(root)
  git(root, ['init', '-q', '-b', 'main'])
  git(root, ['config', 'user.email', 't@t'])
  git(root, ['config', 'user.name', 't'])
  write(root, {
    '.claude/builder.md': '---\nproject: t\nregistry: docs/features\nbase_branch: main\napps:\n  - name: app\n    path: app/\n    role: app\n---\n',
    '.gitignore': '.builder/\n',
  })
  commit(root, { 'app/base.js': '1\n' }, 'base')

  // merged-branch: built on its branch, merged --no-ff, then a registry-only commit on the branch.
  commit(root, { [`${REG}/merged-branch/MANIFEST.md`]: MF('state: building\nbranch: builder/merged-branch\n'), [`${REG}/merged-branch/SPEC.md`]: SPEC('merged-branch'), [`${REG}/merged-branch/PLAN.md`]: 'plan\n' }, 'mb spec')
  git(root, ['switch', '-q', '-c', 'builder/merged-branch'])
  commit(root, { 'app/mb.js': 'mb\n', [`${REG}/merged-branch/MANIFEST.md`]: MF('state: built\nwalk: none\nbranch: builder/merged-branch\n') }, 'mb built')
  git(root, ['switch', '-q', 'main'])
  git(root, ['merge', '-q', '--no-ff', '--no-edit', 'builder/merged-branch'])
  const mbMerge = git(root, ['rev-parse', 'HEAD'])
  git(root, ['switch', '-q', 'builder/merged-branch'])
  commit(root, { [`${REG}/merged-branch/notes.md`]: 'after the merge\n' }, 'mb registry-only')
  git(root, ['switch', '-q', 'main'])

  // here: built on main itself, no branch.
  const hereHead = commit(root, { 'app/here.js': 'h\n' }, 'here code')
  commit(root, { [`${REG}/here/MANIFEST.md`]: MF(`state: built\nwalk: none\nbuild: here\nhead: ${hereHead.slice(0, 7)}\n`), [`${REG}/here/SPEC.md`]: SPEC('here'), [`${REG}/here/PLAN.md`]: 'plan\n' }, 'here built')

  // unmerged: its branch carries code main does not have.
  commit(root, { [`${REG}/unmerged/MANIFEST.md`]: MF('state: built\nwalk: none\nbranch: builder/unmerged\n'), [`${REG}/unmerged/SPEC.md`]: SPEC('unmerged') }, 'unmerged spec')
  git(root, ['switch', '-q', '-c', 'builder/unmerged'])
  commit(root, { 'app/x.js': 'x\n' }, 'unmerged code')
  git(root, ['switch', '-q', 'main'])

  // agent: an agent pass, its branch merged.
  git(root, ['switch', '-q', '-c', 'builder/agent'])
  commit(root, { 'app/g.js': 'g\n', [`${REG}/agent/MANIFEST.md`]: MF('state: signed-off\nwalk: agent-pass 2026-12-01 abc1234\nagent-walk: on\nbranch: builder/agent\n'), [`${REG}/agent/SPEC.md`]: SPEC('agent', '> 🤖 AGENT SIGNED OFF 2026-12-01 — abc1234 · not human-tested\n').replace(/\n## Plan\n\n- Phase 1 · Task 1\n/, '') }, 'agent built')
  git(root, ['switch', '-q', 'main'])
  git(root, ['merge', '-q', '--no-ff', '--no-edit', 'builder/agent'])

  // human: already signed off by a human, in main, not shipped.
  commit(root, { [`${REG}/human/MANIFEST.md`]: MF(`state: signed-off\nwalk: Luke 2026-12-01\nhold: none\nhead: ${hereHead.slice(0, 7)}\n`), [`${REG}/human/SPEC.md`]: `# human — spec\n> ✅ SIGNED OFF 2026-12-01 — ${hereHead.slice(0, 7)} · by Luke: "works"\n> md\n\n## Idea\nx\n` }, 'human signed')

  // pr-only: no branch, no head — only a PR.
  commit(root, { [`${REG}/pr-only/MANIFEST.md`]: MF('state: built\nwalk: none\npr: 7\n'), [`${REG}/pr-only/SPEC.md`]: SPEC('pr-only') }, 'pr-only built')

  const origin = join(base, 'origin.git')
  git(base, ['clone', '-q', '--bare', root, origin])
  git(root, ['remote', 'add', 'origin', origin])
  git(root, ['fetch', '-q', 'origin'])
  git(root, ['branch', '-q', '--set-upstream-to=origin/main', 'main'])
  return { root, base, origin, mbMerge, hereHead }
}

const merged = (sha) => () => ({ state: 'MERGED', mergeCommit: { oid: sha } })
const names = (p) => p.items.map((i) => i.name).sort()

test('plan lists built and agent-passed features whose code is in main', () => {
  const fx = fixture()
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  assert.equal(p.blocked, null)
  assert.deepEqual(names(p).filter((n) => n !== 'human'), ['agent', 'here', 'merged-branch', 'pr-only'])
  const by = Object.fromEntries(p.items.map((i) => [i.name, i]))
  assert.equal(by['merged-branch'].via, 'branch')
  assert.equal(by['merged-branch'].sha, short(fx.root, fx.mbMerge))
  assert.equal(by['merged-branch'].action, 'signoff')
  assert.equal(by.here.via, 'head')
  assert.equal(by.here.sha, short(fx.root, fx.hereHead))
  assert.equal(by.agent.walk, 'agent-pass')
  assert.equal(by['merged-branch'].walk, 'none')
  assert.equal(by['pr-only'].via, 'pr')
  assert.equal(by['merged-branch'].apps, 'app')
})

test('unmerged code is left alone with the count', () => {
  const fx = fixture()
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  const u = p.left.find((l) => l.name === 'unmerged')
  assert.ok(u, 'unmerged is left alone')
  assert.match(u.why, /1 commit on builder\/unmerged not in main/)
  assert.ok(!names(p).includes('unmerged'))
})

test('a human sign-off in main is listed as a ship to finish, not a new sign-off', () => {
  const fx = fixture()
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  const h = p.items.find((i) => i.name === 'human')
  assert.equal(h?.action, 'resume')
})

test('a human sign-off under a hold is left alone', () => {
  const fx = fixture()
  commit(fx.root, { [`${REG}/human/MANIFEST.md`]: MF(`state: signed-off\nwalk: Luke 2026-12-01\nhold: "waiting on legal"\nhead: ${fx.hereHead.slice(0, 7)}\n`) }, 'hold')
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead), fetch: false })
  assert.ok(!names(p).includes('human'))
  assert.match(p.left.find((l) => l.name === 'human')?.why ?? '', /held/)
})

test('a PR that is not merged is left alone', () => {
  const fx = fixture()
  const p = plan(fx.root, loadConfig(fx.root), { prState: () => ({ state: 'OPEN' }) })
  assert.ok(!names(p).includes('pr-only'))
  assert.ok(p.left.some((l) => l.name === 'pr-only'))
})

test('blocked off the target', () => {
  const fx = fixture()
  git(fx.root, ['switch', '-q', '-c', 'other'])
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  assert.match(p.blocked ?? '', /runs on main/)
  assert.deepEqual(p.items, [])
})

test('blocked on a dirty tree', () => {
  const fx = fixture()
  write(fx.root, { 'app/y.js': 'y\n' })
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  assert.match(p.blocked ?? '', /uncommitted changes/)
  assert.deepEqual(p.items, [])
})

test('behind origin fast-forwards; diverged blocks', () => {
  const fx = fixture()
  const other = join(fx.base, 'other')
  git(fx.base, ['clone', '-q', fx.origin, other])
  git(other, ['config', 'user.email', 't@t'])
  git(other, ['config', 'user.name', 't'])
  commit(other, { 'app/remote.js': 'r\n' }, 'remote work')
  git(other, ['push', '-q', 'origin', 'main'])
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  assert.equal(p.blocked, null)
  assert.match(p.sync, /fast-forwarded/)
  assert.equal(git(fx.root, ['rev-parse', 'main']), git(fx.root, ['rev-parse', 'origin/main']))

  commit(other, { 'app/remote2.js': 'r2\n' }, 'more remote work')
  git(other, ['push', '-q', 'origin', 'main'])
  commit(fx.root, { 'app/local.js': 'l\n' }, 'local work')
  const q = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead) })
  assert.match(q.blocked ?? '', /diverged/)
})

// ── apply ────────────────────────────────────────────────────────────────────────────────────────

const subjects = (root, n) => git(root, ['log', `-${n}`, '--format=%s']).split('\n').reverse()
const opts = (fx, extra = {}) => ({ name: 'Luke', words: 'been using it', prState: merged(fx.hereHead), fetch: false, ...extra })

test('apply signs off and ships each feature', () => {
  const fx = fixture()
  const before = git(fx.root, ['rev-parse', 'HEAD'])
  const r = apply(fx.root, loadConfig(fx.root), ['merged-branch', 'here'], opts(fx))
  assert.equal(r.ok, true, r.lines.join('\n'))
  const mb = short(fx.root, fx.mbMerge)
  const spec = text(fx.root, `${REG}/_archive/merged-branch/SPEC.md`)
  assert.match(spec, /^> ✅ SHIPPED/m)
  assert.match(spec, /^> ✅ SHIPPED 2026-12-15 — merged \w+ · .*signed off by Luke: "been using it" · batch, no walk · /m)
  const signedSpec = git(fx.root, ['show', `${git(fx.root, ['log', '-1', '--format=%H', '--grep', 'merged-branch signed off$'])}:${REG}/merged-branch/SPEC.md`])
  assert.match(signedSpec, /^> ✅ SIGNED OFF 2026-12-15 — \w+ · by Luke: "been using it" · batch, no walk$/m)
  assert.ok(!existsSync(join(fx.root, REG, 'merged-branch')))
  assert.ok(existsSync(join(fx.root, REG, '_archive/here/SPEC.md')))
  assert.deepEqual(subjects(fx.root, 4), [
    'docs(merged-branch): merged-branch signed off',
    `docs(merged-branch): merged-branch shipped — merged ${mb}`,
    'docs(here): here signed off',
    `docs(here): here shipped — merged ${short(fx.root, fx.hereHead)}`,
  ])
  const body = git(fx.root, ['log', '-1', '--format=%b', `${before}..HEAD`, '--grep', 'merged-branch signed off'])
  assert.match(body, /batch sign-off \(--merged\) of 2 merged features — no walk run; walk readiness and per-app coverage not checked/)
  assert.ok(r.lines.some((l) => l === `✓ merged-branch — signed off + shipped (merged ${mb})`), r.lines.join('\n'))
})

test('over an agent pass the human line replaces the robot one', () => {
  const fx = fixture()
  const r = apply(fx.root, loadConfig(fx.root), ['agent'], opts(fx))
  assert.equal(r.ok, true, r.lines.join('\n'))
  const spec = text(fx.root, `${REG}/_archive/agent/SPEC.md`)
  assert.doesNotMatch(spec, /🤖/)
  assert.match(spec, /signed off by Luke: "been using it"/)
  const signed = git(fx.root, ['log', '-1', '--format=%H', '--grep', 'agent signed off$'])
  assert.match(git(fx.root, ['show', `${signed}:${REG}/agent/MANIFEST.md`]), /^agent-walk: off$/m)
})

test('a name that is not eligible is refused and the rest go on', () => {
  const fx = fixture()
  const r = apply(fx.root, loadConfig(fx.root), ['unmerged', 'here'], opts(fx))
  assert.equal(r.ok, false)
  assert.ok(r.lines.some((l) => l.startsWith('✗ unmerged — left alone:')), r.lines.join('\n'))
  assert.ok(r.lines.some((l) => l === `✓ here — signed off + shipped (merged ${short(fx.root, fx.hereHead)})`), r.lines.join('\n'))
  assert.ok(existsSync(join(fx.root, REG, '_archive/here/SPEC.md')))
  assert.ok(existsSync(join(fx.root, REG, 'unmerged/MANIFEST.md')))
})

test('re-run after a crash finishes the ship without a second sign-off', () => {
  const fx = fixture()
  signoffHuman(openFeature(join(fx.root, REG, 'here')), { name: 'Luke', words: 'been using it', set: ['state=signed-off', 'walk=Luke 2026-12-15'], commit: 'docs({key}): {feature} signed off' })
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead), fetch: false })
  assert.equal(p.items.find((i) => i.name === 'here')?.action, 'resume')
  const r = apply(fx.root, loadConfig(fx.root), ['here'], opts(fx))
  assert.equal(r.ok, true, r.lines.join('\n'))
  assert.ok(r.lines.includes(`✓ here — shipped (merged ${short(fx.root, fx.hereHead)}; already signed off)`), r.lines.join('\n'))
  assert.equal(git(fx.root, ['log', '--format=%s', '--grep', '^docs(here): here signed off$']).split('\n').length, 1)
})

test('refuses without --name and --words', () => {
  const fx = fixture()
  const before = git(fx.root, ['rev-parse', 'HEAD'])
  const r = apply(fx.root, loadConfig(fx.root), ['here'], opts(fx, { words: '' }))
  assert.equal(r.ok, false)
  assert.match(r.lines.join('\n'), /--name and --words/)
  assert.equal(git(fx.root, ['rev-parse', 'HEAD']), before)
})

test('a blocked plan changes nothing', () => {
  const fx = fixture()
  git(fx.root, ['switch', '-q', '-c', 'other'])
  const before = git(fx.root, ['rev-parse', 'HEAD'])
  const r = apply(fx.root, loadConfig(fx.root), ['here'], opts(fx))
  assert.equal(r.ok, false)
  assert.match(r.lines.join('\n'), /runs on main/)
  assert.equal(git(fx.root, ['rev-parse', 'HEAD']), before)
})

// ── the final review's findings ──────────────────────────────────────────────────────────────────

test('a commit that fails leaves the tree clean, and a re-run finishes the batch', () => {
  const fx = fixture()
  const hook = join(fx.root, '.git/hooks/pre-commit')
  write(fx.root, { '.git/hooks/pre-commit': '#!/bin/sh\nexit 1\n' })
  execFileSync('chmod', ['+x', hook])
  const r = apply(fx.root, loadConfig(fx.root), ['here', 'merged-branch'], opts(fx))
  assert.equal(r.ok, false)
  assert.equal(git(fx.root, ['status', '--porcelain']), '', 'the failed features are put back')
  assert.ok(r.lines.every((l) => /put back as it was/.test(l)), r.lines.join('\n'))
  execFileSync('rm', [hook])
  const again = apply(fx.root, loadConfig(fx.root), ['here', 'merged-branch'], opts(fx))
  assert.equal(again.ok, true, again.lines.join('\n'))
})

test('a PR merged into another branch is left alone', () => {
  const fx = fixture()
  git(fx.root, ['switch', '-q', '-c', 'develop'])
  const elsewhere = commit(fx.root, { 'app/dev.js': 'd\n' }, 'develop work')
  git(fx.root, ['switch', '-q', 'main'])
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(elsewhere), fetch: false })
  assert.ok(!names(p).includes('pr-only'))
  assert.match(p.left.find((l) => l.name === 'pr-only')?.why ?? '', /PR #7 merged .*not in main/)
})

test('a branch with no code of its own is not evidence; head decides', () => {
  const fx = fixture()
  git(fx.root, ['branch', 'builder/here', short(fx.root, fx.hereHead) + '~1'])
  git(fx.root, ['switch', '-q', 'builder/here'])
  commit(fx.root, { [`${REG}/here/draft.md`]: 'spec draft\n' }, 'here spec draft')
  git(fx.root, ['switch', '-q', 'main'])
  const p = plan(fx.root, loadConfig(fx.root), { prState: merged(fx.hereHead), fetch: false })
  const h = p.items.find((i) => i.name === 'here')
  assert.equal(h?.via, 'head')
  assert.equal(h?.sha, short(fx.root, fx.hereHead))
})

test('a squash-merged PR counts even with its branch still present', () => {
  const fx = fixture()
  commit(fx.root, { [`${REG}/unmerged/MANIFEST.md`]: MF('state: built\nwalk: none\nbranch: builder/unmerged\npr: 8\n') }, 'unmerged pr')
  const squash = commit(fx.root, { 'app/x.js': 'x\n' }, 'squash of unmerged (#8)')
  const p = plan(fx.root, loadConfig(fx.root), { prState: (root, pr) => (pr === '8' ? { state: 'MERGED', mergeCommit: { oid: squash } } : null), fetch: false })
  const u = p.items.find((i) => i.name === 'unmerged')
  assert.equal(u?.via, 'pr')
  assert.equal(u?.sha, short(fx.root, squash))
})
