import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { loadConfig } from '../config.mjs'
import { plan } from '../signoff-merged.mjs'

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
