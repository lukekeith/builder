import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { spawnSync, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import './fixtures/quick-path.mjs'

const LIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'list-features.mjs')

function setup(manifests, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'lf-'))
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root })
  mkdirSync(join(root, '.claude'))
  writeFileSync(join(root, '.claude/builder.md'), '---\nproject: t\nregistry: docs/features\napps:\n  - name: app\n    path: app/\n    role: app\n---\n')
  mkdirSync(join(root, 'docs/features'), { recursive: true })
  for (const [name, body] of Object.entries(manifests)) {
    mkdirSync(join(root, 'docs/features', name), { recursive: true })
    writeFileSync(join(root, 'docs/features', name, 'MANIFEST.md'), `size: md\nnext: x\n${body}\n`)
  }
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, 'docs/features', path)), { recursive: true })
    writeFileSync(join(root, 'docs/features', path), body)
  }
  return root
}
const list = (root, ...args) => spawnSync('node', [LIST, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } })

function repo(manifests, files = {}) {
  const r = list(setup(manifests, files), '--json')
  assert.equal(r.status, 0, r.stderr)
  return Object.fromEntries(JSON.parse(r.stdout).features.map((f) => [f.feature, f]))
}

test('--json raises a fleet park that needs you, with its short why and where to choose — other parks are not in it', () => {
  const root = setup({ a: 'state: building\nbranch: builder/a', b: 'state: building\nbranch: builder/b' })
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: root })
  for (const b of ['builder/a', 'builder/b']) execFileSync('git', ['branch', b], { cwd: root })
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  const fleet = {
    features: {
      a: { status: 'parked', branch: 'builder/a', reason: 'needs you: your uncommitted changes overlap this feature — 2 files: app/x.txt, app/y.txt — next: /builder:fleet:status to choose', overlap: ['app/x.txt', 'app/y.txt'] },
      b: { status: 'parked', branch: 'builder/b', reason: 'the merge tier went red — next: /builder:agent to work the fixes' },
    },
  }
  writeFileSync(join(root, '.builder/fleet/fleet.json'), JSON.stringify(fleet))
  const r = list(root, '--json')
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.deepEqual(out.needsYou, [{ feature: 'a', why: 'your uncommitted changes overlap it (2 files)', choose: '/builder:fleet:status' }])
  // With no fleet, or none waiting on you, the field is absent.
  const quiet = list(setup({ c: 'state: building' }), '--json')
  assert.equal(JSON.parse(quiet.stdout).needsYou, undefined)
})

test('a parked feature says so, with its reason', () => {
  const rows = repo({ p: 'state: audited\nblocked: "plan wants to split — clears when you split it"' })
  assert.equal(rows.p.nextStep, '⛔ parked — plan wants to split — clears when you split it')
})

test('an agent-signed-off feature is not reported as human-walked; agent mode takes it to merged', () => {
  const rows = repo({
    a: 'state: built\nwalk: agent-pass 2026-09-26 abc123\nagent-walk: on 2026-09-26',
    s: 'state: signed-off\nwalk: agent-pass 2026-09-26 abc123\nagent-walk: on 2026-09-26',
    v: 'state: verified\nverify: READY 2026-09-26\nwalk: agent-pass 2026-09-26 abc123\npr: #5\nagent-walk: on 2026-09-26',
    h: 'state: verified\nverify: READY 2026-09-26\nwalk: agent-pass 2026-09-26 abc123\npr: #6\nagent-walk: off',
  })
  assert.equal(rows.a.lastDone, 'Agent-walked — not human-tested')
  assert.equal(rows.a.nextStep, 'Agent sign-off, then ship')
  assert.equal(rows.s.lastDone, 'Agent signed off — not human-tested')
  assert.equal(rows.s.nextStep, 'Quick check, then ship and merge into the fleet branch (agent)')
  assert.equal(rows.v.nextStep, 'Ship and merge into the fleet branch (agent)')
  assert.equal(rows.h.nextStep, 'Review the PR, then /builder:signoff')
})

test('signed off: verify is optional — the next step is the ship, the quick check offered; no "deep verify" required', () => {
  const rows = repo({
    n: 'state: signed-off\nwalk: Luke 2026-11-01\nverify: none',
    q: 'state: signed-off\nwalk: Luke 2026-11-01\nverify: QUICK 2026-11-02 abc1234',
    k: 'state: signed-off\nwalk: Luke 2026-11-01\nverify: SKIPPED 2026-11-02',
    i: 'state: signed-off\nwalk: Luke 2026-11-01\nverify: INCOMPLETE 2026-11-02',
  }, { 'c/SPEC.md': '# c — spec\n> ✅ SIGNED OFF 2026-11-01 — abc1234 · by Luke: "ok"\n' })
  assert.equal(rows.n.lastDone, 'Signed off')
  assert.equal(rows.n.nextStep, 'Ship (quick check offered)')
  assert.equal(rows.q.lastDone, 'Signed off — quick-checked')
  assert.equal(rows.q.nextStep, 'Open the PR, then ship')
  assert.equal(rows.k.lastDone, 'Signed off — verify skipped')
  assert.equal(rows.k.nextStep, 'Open the PR, then ship')
  assert.equal(rows.i.nextStep, 'Work the ## Fixes list, or ship as is')
  for (const r of Object.values(rows)) assert.doesNotMatch(`${r.nextStep} ${r.command ?? ''}`, /deep verify|builder:verify/i)
})

test('an agent-walk run at built says the agent walks next', () => {
  const rows = repo({ b: 'state: built\nready: yes 2026-09-26 abc\nagent-walk: on 2026-09-26' })
  assert.equal(rows.b.nextStep, 'Agent walk (fleet)')
})

test('a program child waiting on an unshipped dependency says so; its dependency does not wait', () => {
  const rows = repo({
    big: 'tier: program\nchild: api — building\nchild: ui — spec',
    api: 'state: building',
    ui: 'state: spec',
  }, {
    'big/PROGRAM.md': '# big — program\n\n## Children\n| # | Feature (folder) | Size | Apps | One line | Depends on |\n|---|---|---|---|---|---|\n| 1 | api | md | app | x | — |\n| 2 | ui | md | app | y | api |\n',
  })
  assert.deepEqual(rows.ui.waitsOn, [{ name: 'api', state: 'building' }])
  assert.equal(rows.ui.nextStep, '⏳ waits on api (building)')
  assert.deepEqual(rows.api.waitsOn, [])
})

const SHIPPED = (n, date, pr) => `# ${n} — spec\n> ✅ SHIPPED ${date} — PR #${pr} · none\n`

test('archived features are never rows; --status counts them in one line', () => {
  const root = setup({ live: 'state: building' }, {
    '_archive/old/SPEC.md': SHIPPED('old', '2026-09-01', 4),
    '_archive/older/SPEC.md': SHIPPED('older', '2026-08-01', 2),
  })
  const json = list(root, '--json')
  assert.equal(json.status, 0, json.stderr)
  assert.deepEqual(JSON.parse(json.stdout).features.map((f) => f.feature), ['live'])
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /📦 2 features archived · list-features\.mjs --archived lists them/)
})

test('--archived lists the archive newest first; --limit caps it', () => {
  const root = setup({}, {
    '_archive/old/SPEC.md': SHIPPED('old', '2026-09-01', 4),
    '_archive/mid/SPEC.md': SHIPPED('mid', '2026-08-15', 3),
    '_archive/older/SPEC.md': SHIPPED('older', '2026-08-01', 2),
  })
  const r = list(root, '--archived', '--limit', '2')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /3 archived — newest first, showing 2/)
  assert.match(r.stdout, /\| old \| 2026-09-01 \| #4 \| `docs\/features\/_archive\/old` \|/)
  assert.ok(r.stdout.indexOf('| old |') < r.stdout.indexOf('| mid |'))
  assert.doesNotMatch(r.stdout, /\| older \|/)
  const j = JSON.parse(list(root, '--archived', '--json').stdout)
  assert.equal(j.total, 3)
  assert.deepEqual(j.archived.map((a) => a.feature), ['old', 'mid', 'older'])
})

test('with nothing in flight, --status still says how many shipped', () => {
  const root = setup({}, { '_archive/old/SPEC.md': SHIPPED('old', '2026-09-01', 4) })
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /Nothing in progress in t — 1 shipped/)
})

const draft = (root, name, header) => {
  mkdirSync(join(root, '.builder', name), { recursive: true })
  writeFileSync(join(root, '.builder', name, 'brainstorm.md'), `# ${name} — brainstorm\n${header}\n\n## Intent\nx\n`)
}

test('a conversation in progress is listed in --json and --status with its command', () => {
  const root = setup({ live: 'state: building' })
  draft(root, 'idea', 'status: exploring\nsource: brainstorm\ninput: abstract idea\nupdated: 2026-09-29T10:00:00Z\nsettled: 2 of 7')
  const json = JSON.parse(list(root, '--json').stdout).features
  const idea = json.find((f) => f.feature === 'idea')
  assert.equal(idea.layout, 'brainstorm')
  assert.equal(idea.nextStep, 'Continue the brainstorm')
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /\| \*\*idea\*\* \|.*brainstorming \(2\/7 settled\).*`\/builder:brainstorm --path docs\/features\/idea`/)
})

test('a registry with only a conversation in progress is not "nothing"', () => {
  const root = setup({})
  draft(root, 'idea', 'status: exploring\nsource: brainstorm\ninput: abstract idea\nupdated: 2026-09-29T10:00:00Z\nsettled: 0 of 3')
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /1 in progress/)
})

test('a new SPEC with §Idea instead of §Overview describes itself from its Why', () => {
  const root = setup({ f: 'state: spec' }, { 'f/SPEC.md': '# f — spec\n\n## Idea\n**Why.** Owners need to see which sheets changed since the last issue. More text.\n\n## Apps\n' })
  const f = JSON.parse(list(root, '--json').stdout).features.find((r) => r.feature === 'f')
  assert.equal(f.description, 'Owners need to see which sheets changed since the last issue.')
})

test('a live feature with a revision conversation still open says to finish it', () => {
  const root = setup({ f: 'state: audited', g: 'state: audited' }, { 'kept/NOTES.md': '# kept — notes\n\nA parked idea.\n' })
  draft(root, 'kept', 'status: parked\nsource: brainstorm\ninput: abstract idea\nupdated: 2026-09-29T10:00:00Z\nsettled: 2 of 8')
  draft(root, 'f', 'status: exploring\nsource: brainstorm\ninput: spec\nupdated: 2026-09-29T10:00:00Z\nsettled: 1 of 4')
  draft(root, 'g', 'status: handed-off\nsource: brainstorm\ninput: spec\nupdated: 2026-09-29T10:00:00Z\nsettled: 4 of 4')
  const rows = Object.fromEntries(JSON.parse(list(root, '--json').stdout).features.map((r) => [r.feature, r]))
  assert.equal(rows.f.nextStep, 'Finish the revision conversation')
  assert.equal(rows.f.command, '/builder:brainstorm --path docs/features/f')
  assert.equal(rows.f.lastDone, 'Audit done')
  assert.equal(rows.g.nextStep, 'Settle open decisions, then plan')
  assert.equal(rows.g.command, '/builder:resume --path docs/features/g')
  assert.notEqual(rows.kept.nextStep, 'Finish the revision conversation', 'a parked idea kept as notes is not a revision')
})

test('a conversation stopped at understanding (handed-off, no folder) is not listed', () => {
  const root = setup({ live: 'state: building' })
  draft(root, 'understood', 'status: handed-off\nsource: brainstorm\ninput: abstract idea\nupdated: 2026-09-29T10:00:00Z\nsettled: 5 of 5')
  const json = JSON.parse(list(root, '--json').stdout).features
  assert.deepEqual(json.map((f) => f.feature), ['live'])
})

test('a vendored copy behind the newest release on this machine says so in --status and --json', async () => {
  const { cpSync } = await import('node:fs')
  const root = setup({ live: 'state: planned' })
  const copy = join(root, 'plugins/builder')
  cpSync(join(dirname(LIST)), join(copy, 'scripts'), { recursive: true, filter: (p) => !p.includes(`${join('scripts', 'test')}`) })
  mkdirSync(join(copy, '.claude-plugin'), { recursive: true })
  writeFileSync(join(copy, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'builder', version: '4.1.1' }))
  const config = mkdtempSync(join(tmpdir(), 'lf-config-'))
  const rel = join(config, 'plugins/cache/m/builder/4.2.0')
  mkdirSync(join(rel, '.claude-plugin'), { recursive: true })
  mkdirSync(join(rel, 'scripts'), { recursive: true })
  writeFileSync(join(rel, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'builder', version: '4.2.0' }))
  writeFileSync(join(rel, 'scripts/vendor.mjs'), '')
  const run = (...args) => spawnSync('node', [join(copy, 'scripts/list-features.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, CLAUDE_CONFIG_DIR: config } })
  const status = run('--status')
  assert.equal(status.status, 0, status.stderr)
  assert.match(status.stdout, /⬆️ builder 4\.2\.0 is available — this repo carries 4\.1\.1\. Run \/builder:vendor to update it\./)
  assert.deepEqual(JSON.parse(run('--json').stdout).builder, { vendored: true, have: '4.1.1', latest: '4.2.0', behind: true })
  // Run as a plugin install (not inside the repo), there is no line.
  assert.doesNotMatch(list(root, '--status').stdout, /⬆️/)
})

test('a feature with a go-ahead (or a tests: line written ahead) reports its test plan label; before one, null', () => {
  const rows = repo({
    a: 'state: planned\ngo-ahead: x\ntests: slice=own end=touched review=end',
    b: 'state: planned\ngo-ahead: x',
    c: 'state: audited\nprofile: rush',
    d: 'state: planned\ngo-ahead: x\nprofile: bogus',
    e: 'state: planned\ngo-ahead: x\nprofile: rush',
    f: 'state: audited\ntests: slice=own end=risk review=app walk=you',
    g: 'state: planned\ngo-ahead: x\nprofile: rush\ntests: slice=own end=everything review=end',
  })
  assert.equal(rows.a.tests, 'none · end')
  assert.equal(rows.b.tests, 'full · slice', 'neither line: the thorough mapping')
  assert.equal(rows.c.tests, null)
  assert.equal(rows.d.tests, 'full · slice')
  assert.equal(rows.e.tests, 'none · end')
  assert.equal(rows.f.tests, 'risk · app · you', 'written ahead by /builder:agent')
  assert.equal(rows.g.tests, 'full · end', 'tests: wins over profile:')
  assert.equal('profile' in rows.a, false)
})

test('--status shows each feature\'s Tests, and a dash before a go-ahead', () => {
  const root = setup({ a: 'state: planned\ngo-ahead: x\ntests: slice=own end=touched review=end', b: 'state: audited', c: 'state: planned\ngo-ahead: x\nprofile: rush' })
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /\| Feature \| Tests \|/)
  assert.match(st.stdout, /\| \*\*a\*\* \| none · end \|/)
  assert.match(st.stdout, /\| \*\*b\*\* \| — \|/)
  assert.match(st.stdout, /\| \*\*c\*\* \| none · end \|/)
})

test('a feature the fleet landed elsewhere says to merge its target, not its manifest step', () => {
  const root = setup({ a: 'state: planned\ngo-ahead: t 2026-10-03', b: 'state: building' })
  mkdirSync(join(root, '.builder/fleet'), { recursive: true })
  writeFileSync(join(root, '.builder/fleet/archive.jsonl'), JSON.stringify({ feature: 'a', target: 'release', merged: 'abc1234', landedAt: '2026-10-03T00:00:00Z' }) + '\n')
  const r = list(root, '--json')
  assert.equal(r.status, 0, r.stderr)
  const rows = Object.fromEntries(JSON.parse(r.stdout).features.map((f) => [f.feature, f]))
  assert.equal(rows.a.nextStep, 'Landed on release — merge release into this branch')
  assert.equal(rows.a.landed, 'release')
  assert.equal(rows.b.nextStep, 'Continue the build')
  assert.equal(rows.b.landed ?? null, null)
})

test('a feature built here reports `here`, from the moment it is chosen, never a fleet profile', () => {
  const rows = repo({
    a: 'state: audited\nbuild: here',
    b: 'state: built\ngo-ahead: x (here)\nbuild: here',
  })
  assert.equal(rows.a.tests, 'here')
  assert.equal(rows.b.tests, 'here')
})

test('rows say when a session is building a feature, and which features share its branch', () => {
  const rows = repo({
    a: 'state: building\nbranch: feat/x',
    b: 'state: built\nbranch: feat/x',
    c: 'state: spec\nbranch: main',
  })
  assert.deepEqual(rows.a.sharedWith, ['b'])
  assert.deepEqual(rows.b.sharedWith, ['a'])
  assert.deepEqual(rows.c.sharedWith, [])
  assert.equal(rows.a.inSession, false)
})

test('a feature whose workspace was just written is active — a session is building it', () => {
  const root = setup({ a: 'state: building', b: 'state: building', s: 'state: spec' })
  for (const f of ['a', 's']) {
    mkdirSync(join(root, '.builder', f), { recursive: true })
    writeFileSync(join(root, '.builder', f, 'ledger.md'), 'x\n')
  }
  const rows = Object.fromEntries(JSON.parse(list(root, '--json').stdout).features.map((f) => [f.feature, f]))
  assert.equal(rows.a.inSession, true)
  assert.equal(rows.b.inSession, false, 'no fresh workspace')
  assert.equal(rows.s.inSession, false, 'just specced in a session is not being built')
})

test('a folder that says it shipped is done everywhere: manifest state: shipped, a SHIPPED program — never an in-progress row', () => {
  const root = setup({
    live: 'state: building',
    gone: 'state: shipped',
    prog: 'tier: program\nchild: a — shipped',
  }, { 'prog/PROGRAM.md': '# prog — program\n> ✅ SHIPPED 2026-10-01 — every child shipped · last: a\n', 'gone/SPEC.md': '# gone — spec\n' })
  const rows = Object.fromEntries(JSON.parse(list(root, '--json').stdout).features.map((f) => [f.feature, f]))
  assert.equal(rows.gone.done, true)
  assert.equal(rows.prog.done, true)
  assert.equal(rows.live.done, false)
  const st = list(root, '--status')
  assert.equal(st.status, 0, st.stderr)
  assert.match(st.stdout, /1 in progress/)
  assert.doesNotMatch(st.stdout, /\*\*gone\*\*|\*\*prog\*\*/)
  assert.match(st.stdout, /🔒 2 shipped, not shown — \/builder:archive moves them out of the registry\./)
})

test('a brainstorm.md left for an archived feature is not a draft', () => {
  const root = setup({ live: 'state: building' }, { '_archive/old/SPEC.md': SHIPPED('old', '2026-09-01', 4) })
  draft(root, 'old', 'status: exploring\nsource: brainstorm\nupdated: 2026-09-29T10:00:00Z\nsettled: 1 of 2')
  // Left behind: written before the folder was archived (the archived SPEC is rewritten then).
  const before = new Date(Date.now() - 86400000)
  utimesSync(join(root, '.builder', 'old', 'brainstorm.md'), before, before)
  const json = JSON.parse(list(root, '--json').stdout).features
  assert.deepEqual(json.map((f) => f.feature), ['live'])
  // Written after: the name is being reused for a new conversation, which is a draft.
  const after = new Date(Date.now() + 60000)
  utimesSync(join(root, '.builder', 'old', 'brainstorm.md'), after, after)
  assert.deepEqual(JSON.parse(list(root, '--json').stdout).features.map((f) => f.feature).sort(), ['live', 'old'])
})

test('--archived says which archived folders were closed or dropped rather than shipped', () => {
  const root = setup({}, {
    '_archive/s/SPEC.md': SHIPPED('s', '2026-09-01', 4),
    '_archive/c/SPEC.md': '# c — spec\n> ✅ CLOSED 2026-10-27 — merged abc1234, not walked\n',
    '_archive/d/SPEC.md': '# d — spec\n> ✖ DROPPED 2026-10-26 — superseded\n',
  })
  const r = list(root, '--archived')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /\| c \| 2026-10-27 \(closed\) \|/)
  assert.match(r.stdout, /\| d \| 2026-10-26 \(dropped\) \|/)
  assert.match(r.stdout, /\| s \| 2026-09-01 \| #4 \|/)
})
