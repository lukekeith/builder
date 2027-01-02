// What the fleet tests share: a scratch repo, a fleet run in it with a stand-in for `claude`, and the readers of what it
// left. The tests are in several files (../fleet*.test.mjs) because `node --test` runs files side by side and the tests
// of one file in turn: in one file, all of them took longer than the verifier waits for a suite.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'
import { spawnSync, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import './quick-path.mjs'

export const HERE = join(dirname(fileURLToPath(import.meta.url)), '..')

export const FLEET = join(HERE, '..', 'fleet.mjs')

export const STUB = join(HERE, 'fixtures', 'stub-claude.mjs')

export const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim()

// Every fleet these tests spawn inherits it: the verifier service a landing starts exits a second
// after its queue empties, not ten minutes later.
process.env.BUILDER_VERIFY_IDLE_MS = '1000'

/** `lines` are extra `agent_walk:` keys, e.g. ['copy: .env.local', 'setup: pnpm i']. */
export function makeRepo(features, { reset, stop, lines = [], manifest = [] } = {}) {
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
export function runFleet(root, args, scenario, env = {}, { timeout } = {}) {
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
export function archiveOf(root) {
  const p = join(root, '.builder/fleet/archive.jsonl')
  if (!existsSync(p)) return {}
  return Object.fromEntries(readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.feature, r]))
}

/** A feature the fleet merged: gone from fleet.json, one line in archive.jsonl. Returns that line. */
export function assertLanded(r, name) {
  assert.equal(r.fleet.features[name], undefined, `${name} is still a row: ${JSON.stringify(r.fleet.features[name])}`)
  assert.ok(r.archived[name], `${name} is not in archive.jsonl`)
  return r.archived[name]
}

export const HAPPY = ['audited', 'planned', 'building', 'READY-PENDING', 'built', 'signed-off', 'verified', 'SHIP']

export const withVerify = (root, block) => {
  const p = join(root, '.claude/builder.md')
  writeFileSync(p, readFileSync(p, 'utf8').replace(/\n---\nbody\n$/, `\n${block}\n---\nbody\n`))
  git(root, 'commit', '-qam', 'verify block')
}

export const RED_CHECK = 'verify:\n  workers: 1\n  checks:\n    no-red: { run: "! git ls-files | grep -q /RED$", tiers: [merge] }'

export const BUILT = ['audited', 'planned', 'building', 'READY-PENDING', 'built']

// The timeout windows in these tests stay well above the stub's start-up (a node process behind a shebang: 100-450 ms on a
// busy machine, over 1.5 s with the whole suite running) — the idle and run timers start at spawn, so a window shorter than
// start-up kills the stub before it reaches its step, and the test proves nothing.
export const STUB_WINDOW_MS = 12000

/** How many runs reached `step` in the stub — a run killed while still starting never logs it. */
export const reached = (r, feature, step) => r.calls.filter((c) => c.startsWith(`start ${feature} `) && c.split(' ')[4] === step).length

// ---- D14: a test database per worktree ----------------------------------------------------------
export const DB_VERIFY = 'verify:\n  workers: 1\n  db: { kind: postgres, url: "postgres://u@localhost:5432/app" }\n  checks:\n    no-red: { run: "true", tiers: [merge] }'

export const SHARED_NOTE = "parallel 1: the verifier's test database is shared — set agent_walk.test_db_env (or a {feature} database in worktree_env) to build in parallel"

/**
 * A psql that only says what it was asked, in `<root>-psql.log`: the fleet's create, drop and list,
 * and the verifier's own. It remembers what it created and dropped: a list query answers with those
 * still there, and a stale lane database of this checkout (its root tag read back from the query);
 * `failDrop` makes the DROP of that stale one fail.
 */
export function fakePsql(root, { failDrop = false } = {}) {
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

export const LANE = (x) => `app_ln_[0-9a-f]{6}_${x}_[0-9a-f]{8}`

// ---- D15: generated files and after_land --------------------------------------------------------
/** A repo whose config names gen/* as generated: generated.command lists app/ into gen/index.txt. */
export function withGenerated(root) {
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', 'generated:\n  paths: gen/*\n  command: mkdir -p gen && ls app | sort > gen/index.txt\nagent_walk:\n'))
  git(root, 'commit', '-qam', 'generated block')
}

/** A feature underway on its own branch, recorded on main, with main then moving on. */
export function laggingBranch(root, feature, edits = () => {}) {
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

/** laggingBranch, with the branch and main both editing shared.txt. */
export function conflictingBranch(root, feature) {
  laggingBranch(root, feature, () => {
    git(root, 'switch', '-q', `feat/${feature}`)
    writeFileSync(join(root, 'shared.txt'), 'theirs\n')
    git(root, 'commit', '-qam', `${feature} edits shared`)
    git(root, 'switch', '-q', 'main')
    writeFileSync(join(root, 'shared.txt'), 'ours\n')
  })
}

// The walk env for the start/smoke tests: a tiny server on a port the test picks, which writes
// its pid once listening and exits on SIGTERM; smoke connects to that port.
export const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })

export const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export async function walkEnvRepo(feature, { smoke, extra = [], manifest = [] } = {}) {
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

export const FAST = { FLEET_SMOKE_INTERVAL_MS: '100' }

export function program(root, children, deps) {
  mkdirSync(join(root, 'docs/features/big'))
  writeFileSync(join(root, 'docs/features/big/MANIFEST.md'), `tier: program\nnext: x\n${children.map((c) => `child: ${c} — spec`).join('\n')}\n`)
  const rows = children.map((c, i) => `| ${i + 1} | ${c} | md | app | x | ${deps[c] ?? '—'} |`).join('\n')
  writeFileSync(join(root, 'docs/features/big/PROGRAM.md'), `# big — program\n\n## Children\n| # | Feature (folder) | Size | Apps | One line | Depends on |\n|---|---|---|---|---|---|\n${rows}\n`)
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'program')
}

// ---- group lanes (docs/specs/2026-11-14-group-lanes-design.md, D3–D7, D16) ----------------------
export const planOf = (feature, paths) => `# ${feature} — plan\n\n### Task 1: ${feature}\n\n**Files:**\n${paths.map((p) => `- Modify: \`${p}\``).join('\n')}\n\n- [ ] Step 1: build it\n`

/** Features already planned in the repo, with a go-ahead and a PLAN.md naming `paths[feature]`. */
export function plannedWith(root, paths) {
  for (const [feature, list] of Object.entries(paths)) {
    writeFileSync(join(root, `docs/features/${feature}/MANIFEST.md`), 'size: md\nstate: planned\ngo-ahead: auto (recommended) 2026-11-14\nnext: x\n')
    writeFileSync(join(root, `docs/features/${feature}/PLAN.md`), planOf(feature, list))
  }
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'planned')
}

export const stepOf = (l) => l.split(' ')[4]

/** The index of the `end` line of a feature's run that applied `step`. */
export const endOfStep = (calls, feature, step) => {
  const at = calls.findIndex((l) => l.startsWith(`start ${feature} `) && stepOf(l) === step)
  return at < 0 ? -1 : calls.findIndex((l, i) => i > at && l.startsWith(`end ${feature} `))
}

export const shaOf = (root, subject) => git(root, 'log', 'main', '--format=%H', '-F', `--grep=${subject}`).split('\n')[0]

// ---- group lanes: the barrier (D8, D8a) --------------------------------------------------------
/** Merge-tier requests the verifier has, oldest first. */
export const mergeRequests = (root) => {
  const dir = join(root, '.builder/verify/requests')
  if (!existsSync(dir)) return []
  return readdirSync(dir).map((n) => JSON.parse(readFileSync(join(dir, n), 'utf8'))).filter((q) => q.tier === 'merge').sort((x, y) => x.createdAt.localeCompare(y.createdAt))
}

export const startTs = (l) => Number(l.split(' ')[3])

// ---- group lanes: landing (D9) -------------------------------------------------------------------
export const firstParentMerges = (root) => git(root, 'log', '--format=%s', '--first-parent', 'main').split('\n').filter((l) => /^merge\(/.test(l))

export const onMain = (root, sha) => spawnSync('git', ['merge-base', '--is-ancestor', sha, 'main'], { cwd: root }).status === 0

// A merge-tier check that files a pause for a — as a person would, mid-landing — when the tree it runs
// on holds app/PAUSE-A, a shipped a and no RED: only a landing's run, after its first gate, sees that.
export const PAUSING_CHECK = (root) => {
  const req = join(root, '.builder/fleet/requests')
  return `verify:\n  workers: 1\n  checks:\n    no-red: { run: "if git ls-files | grep -q /RED$; then exit 1; fi; if git ls-files | grep -q /PAUSE-A$ && git ls-files | grep -q _archive/a/SPEC.md$; then mkdir -p ${req} && touch ${req}/a.pause; fi", tiers: [merge] }`
}

export const stopBlocks = (root, x) => (readFileSync(join(root, '.builder/fleet/fleet.out'), 'utf8').match(new RegExp(`⛔ ${x} parked\n`, 'g')) ?? []).length

/**
 * A feature parked on the user's uncommitted changes (D2): app/x.txt is tracked and both sides change
 * it — the feature by `step` (APPEND merges around the user's edit to its first line; COMMIT
 * rewrites it). notes.txt is untracked and not the feature's; ignored.txt is ignored. `before`
 * dirties the checkout further before the fleet runs.
 */
export function parkedOnOverlap(step = 'APPEND:app/x.txt:building', before = () => {}) {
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

export const land = (root, ...args) => runFleet(root, ['--land', 'a', ...args], { a: [] })

export const stashList = (root) => git(root, 'stash', 'list', '--format=%H %gs')

// ---- adding to a running fleet: the inbox ----------------------------------------------------

export const ENV = (root, env = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: root, FLEET_CLAUDE: STUB, STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub'), ...env })

export const until = async (pred, what, ms = 60000) => {
  for (const deadline = Date.now() + ms; !pred(); ) {
    assert.ok(Date.now() < deadline, what)
    await new Promise((r) => setTimeout(r, 50))
  }
}

// ---- the park record and automatic retries -----------------------------------------------

export const wtFile = (r, feature, name) => join(r.fleet.features[feature].worktree, 'docs/features', feature, name)

// ---- 4.9.2: migrations a landing brings reach the dev DB this checkout serves ----------------
export function readinessRepo(mode, sql = 'CREATE TABLE "a" ();') {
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

/**
 * Built features whose branches (the `stale` ones) each conflict with the target itself: `feat/<x>` rewrites
 * `<x>.txt`, and the target rewrote the same line after the branches were cut. Neither merges into
 * the walk worktree (the target) until it is synced.
 */
export async function staleRepo(features, { stale = features } = {}) {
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
