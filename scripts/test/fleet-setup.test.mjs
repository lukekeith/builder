// The fleet — what a new worktree is given: copies, setup, environment and its test database.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync, chmodSync } from 'node:fs'
import { join, basename } from 'node:path'
import { git, makeRepo, runFleet, assertLanded, HAPPY, withVerify, DB_VERIFY, SHARED_NOTE, fakePsql, LANE } from './fixtures/fleet-kit.mjs'

test('no agent_walk block refuses with the fix', () => {
  const root = makeRepo(['a'])
  writeFileSync(join(root, '.claude/builder.md'), '---\nproject: t\napps:\n  - name: app\n    path: app/\n    role: app\n---\n')
  const r = runFleet(root, ['a'], {})
  assert.equal(r.status, 2)
  assert.match(r.stderr, /\/builder:init --update/)
})

// ---- the walk env: copy, setup, env, start, smoke ------------------------------------------

test('copy brings untracked files into a new worktree; a missing path is noted', () => {
  const root = makeRepo(['a'], { lines: ['copy: .env.local, secrets, missing.txt'] })
  writeFileSync(join(root, '.env.local'), 'KEY=1\n')
  mkdirSync(join(root, 'secrets/deep'), { recursive: true })
  writeFileSync(join(root, 'secrets/deep/k'), 'shh\n')
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  const wt = r.fleet.features.a.worktree
  assert.equal(readFileSync(join(wt, '.env.local'), 'utf8'), 'KEY=1\n')
  assert.equal(readFileSync(join(wt, 'secrets/deep/k'), 'utf8'), 'shh\n')
  assert.match(readFileSync(join(root, '.builder/fleet/STATUS.md'), 'utf8'), /missing\.txt/)
})

test('copy never overwrites a tracked file', () => {
  const root = makeRepo(['a'], { lines: ['copy: app, extra.txt'] })
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app/tracked.txt'), 'committed\n')
  git(root, 'add', 'app/tracked.txt')
  git(root, 'commit', '-qm', 'tracked')
  writeFileSync(join(root, 'app/tracked.txt'), 'local edit\n')
  writeFileSync(join(root, 'app/untracked.txt'), 'local only\n')
  writeFileSync(join(root, 'extra.txt'), 'extra\n')
  const r = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] })
  const wt = r.fleet.features.a.worktree
  assert.equal(readFileSync(join(wt, 'app/tracked.txt'), 'utf8'), 'committed\n')
  assert.equal(readFileSync(join(wt, 'app/untracked.txt'), 'utf8'), 'local only\n')
  assert.equal(readFileSync(join(wt, 'extra.txt'), 'utf8'), 'extra\n')
})

test('setup runs once per new worktree, not again when the worktree is reused', () => {
  const root = makeRepo(['a'])
  // setup's command names a file under the repo, so the repo path is needed first — write it in.
  const count = join(root, '.stub/setup-count')
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', `agent_walk:\n  setup: pwd >> ${count}\n`))
  git(root, 'commit', '-qam', 'setup')
  const scenario = { a: ['audited', 'BLOCK:wait'] }
  const first = runFleet(root, ['a'], scenario)
  assert.equal(first.fleet.features.a.status, 'parked', first.stderr)
  runFleet(root, [], scenario)
  const lines = readFileSync(count, 'utf8').trim().split('\n')
  assert.equal(lines.length, 1, 'setup ran once')
  assert.equal(realpathSync(lines[0]), realpathSync(first.fleet.features.a.worktree), 'in the worktree')
})

test('a copy that throws still leaves setup owed, so the next run does it', { skip: process.getuid?.() === 0 && 'root reads a chmod 000 file' }, () => {
  const root = makeRepo(['a'])
  const count = join(root, '.stub/setup-count')
  const cfg = join(root, '.claude/builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('agent_walk:\n', `agent_walk:\n  copy: locked.txt\n  setup: pwd >> ${count}\n`))
  git(root, 'commit', '-qam', 'copy+setup')
  const locked = join(root, 'locked.txt')
  writeFileSync(locked, 'secret\n')
  chmodSync(locked, 0o000)
  const scenario = { a: ['audited', 'BLOCK:wait'] }
  const first = runFleet(root, ['a'], scenario)
  chmodSync(locked, 0o644)
  assert.equal(first.fleet.features.a.status, 'failed', first.stderr)
  assert.match(first.fleet.features.a.reason, /^worktree: /)
  assert.ok(!existsSync(count), 'setup did not run past a failed copy')
  runFleet(root, [], scenario)
  assert.equal(readFileSync(count, 'utf8').trim().split('\n').length, 1, 'setup ran on the re-run')
})

test('a failed setup fails the feature, naming the setup log', () => {
  const root = makeRepo(['a'], { lines: ['setup: echo nope; exit 4'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 1)
  assert.equal(r.fleet.features.a.status, 'failed')
  assert.match(r.fleet.features.a.reason, /^setup failed — see .*a-setup\.log$/)
  assert.match(readFileSync(join(root, '.builder/fleet/logs/a-setup.log'), 'utf8'), /nope/)
  assert.equal(r.calls.length, 0, 'no claude run')
  assert.equal(r.fleet.features.a.setupOwed, true, 'setup stays owed on disk, so a re-run retries it')
})

test('env reaches walk-lane claude children with {feature} filled in, never build-lane ones; CLAUDE_PROJECT_DIR stays out', () => {
  const root = makeRepo(['a'], { lines: ['env: WALK_MARK=x-{feature} OTHER="y z"'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.endsWith('project_dir=-')), starts.join('\n'))
  const walk = starts.filter((l) => l.startsWith('start a walk '))
  const build = starts.filter((l) => l.startsWith('start a build '))
  assert.ok(walk.length > 0 && build.length > 0, starts.join('\n'))
  assert.ok(walk.every((l) => l.includes(' walk_mark=x-a ')), walk.join('\n'))
  assert.ok(build.every((l) => l.includes(' walk_mark=- ')), build.join('\n'))
})

test('worktree_env reaches every lane with {feature} filled in; env still only the walk lane', () => {
  const root = makeRepo(['a'], { lines: ['worktree_env: WT_MARK=db-{feature}', 'env: WALK_MARK=x-{feature}'] })
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.equal(starts.length, 8)
  assert.ok(starts.every((l) => l.includes(' wt_mark=db-a ')), starts.join('\n'))
  assert.ok(starts.filter((l) => l.startsWith('start a build ')).every((l) => l.includes(' walk_mark=- ')), starts.join('\n'))
  assert.ok(starts.filter((l) => l.startsWith('start a walk ')).every((l) => l.includes(' walk_mark=x-a ')), starts.join('\n'))
})

test('a verify.db with no per-worktree database builds one at a time, and says why', () => {
  const root = makeRepo(['a', 'b'])
  withVerify(root, DB_VERIFY)
  const dry = runFleet(root, ['a', 'b', '--dry-run'], {})
  assert.equal(dry.status, 0, dry.stderr)
  assert.ok(dry.stdout.includes(SHARED_NOTE), dry.stdout)
  assert.match(dry.stdout, /build lane: {2}1 at a time/)
  const r = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assert.ok((r.fleet.notes ?? []).includes(SHARED_NOTE), JSON.stringify(r.fleet.notes))
  // --parallel on the command line is held to one too, and the note says what was asked.
  const asked = runFleet(root, ['a', 'b', '--dry-run', '--parallel', '4'], {})
  assert.ok(asked.stdout.includes(SHARED_NOTE.replace('parallel 1:', 'parallel 1 (asked 4):')), asked.stdout)
})

test('test_db_env, or a {feature} database in worktree_env, keeps builds in parallel with a verify.db — no note', () => {
  for (const lines of [['test_db_env: DATABASE_URL'], ['worktree_env: DATABASE_URL=postgres://u@localhost:5432/app_{feature}']]) {
    const root = makeRepo(['a', 'b'], { lines })
    withVerify(root, DB_VERIFY)
    const dry = runFleet(root, ['a', 'b', '--dry-run'], {})
    assert.equal(dry.status, 0, dry.stderr)
    assert.ok(!dry.stdout.includes('parallel 1:'), dry.stdout)
    assert.match(dry.stdout, /build lane: {2}3 at a time/)
  }
})

test('test_db_env points every lane of a worktree at its own database on verify.db’s server — never the launching shell’s', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: WT_MARK'] })
  withVerify(root, DB_VERIFY)
  const psql = fakePsql(root)
  const r = runFleet(root, ['a'], { a: HAPPY }, { ...psql.env, WT_MARK: 'postgres://elsewhere:5432/staging' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const starts = r.calls.filter((l) => l.startsWith('start'))
  assert.ok(starts.some((l) => l.startsWith('start a build ')) && starts.some((l) => l.startsWith('start a walk ')), starts.join('\n'))
  assert.ok(starts.every((l) => new RegExp(` wt_mark=postgres://u@localhost:5432/${LANE('a')} `).test(l)), starts.join('\n'))
  assert.ok(!psql.lines().some((l) => /elsewhere|staging/.test(l)), psql.lines().join('\n'))
})

test('test_db_env with a postgres verify.db: the lane database is dropped, created and migrated with the worktree — the lane URL in the migrate’s env — and dropped when it lands; a stale one is reaped', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  const psql = fakePsql(root)
  const out = join(root, '..', `${basename(root)}-migrate.log`)
  // A compound prepare: a shell prefix would reach only its first part.
  withVerify(root, DB_VERIFY.replace('url: "postgres://u@localhost:5432/app" }', `url: "postgres://u@localhost:5432/app", prepare: "true && echo migrate $DATABASE_URL $LANE_DB >> ${out}" }`))
  const r = runFleet(root, ['a'], { a: HAPPY }, psql.env)
  assert.equal(r.status, 0, r.stderr + r.stdout)
  assertLanded(r, 'a')
  const lines = psql.lines()
  const at = (re) => lines.findIndex((l) => re.test(l))
  const first = at(new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}"`))
  const create = at(new RegExp(`^psql postgres://u@localhost:5432/app .*CREATE DATABASE "${LANE('a')}"$`))
  const last = lines.findLastIndex((l) => new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}" WITH \\(FORCE\\)$`).test(l))
  assert.ok(first >= 0 && create > first && last > create, lines.join('\n'))
  assert.match(readFileSync(out, 'utf8'), new RegExp(`^migrate postgres://u@localhost:5432/${LANE('a')} postgres://u@localhost:5432/${LANE('a')}$`, 'm'))
  // The reaper: a lane database of this checkout with no worktree is dropped, at the start and the end.
  assert.ok(lines.filter((l) => /DROP DATABASE IF EXISTS "app_ln_[0-9a-f]{6}_gone_deadbeef"/.test(l)).length >= 2, lines.join('\n'))
})

test('test_db_env: a reused worktree whose row names no database gets one — and a drop that fails says so without the password', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  withVerify(root, DB_VERIFY.replace('postgres://u@localhost', 'postgres://u:s3cret@localhost'))
  const psql = fakePsql(root, { failDrop: true })
  const first = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop here so the worktree stays'] }, psql.env)
  assert.ok(first.fleet.features.a.worktree && first.fleet.features.a.laneDb, JSON.stringify(first.fleet.features.a))
  // As a row from before test_db_env: the worktree is there, the database is not recorded.
  const fj = join(root, '.builder/fleet/fleet.json')
  const j = JSON.parse(readFileSync(fj, 'utf8'))
  delete j.features.a.laneDb
  writeFileSync(fj, JSON.stringify(j))
  const creates = () => psql.lines().filter((l) => new RegExp(`CREATE DATABASE "${LANE('a')}"`).test(l)).length
  const before = creates()
  const mark = psql.lines().length
  const again = runFleet(root, ['a'], { a: ['audited', 'BLOCK:stop again'] }, psql.env)
  assert.equal(creates(), before + 1, psql.lines().join('\n'))
  // The reaper listed a's database — its worktree is there — and kept it: a's only drop is the prepare's own.
  const run2 = psql.lines().slice(mark)
  assert.ok(run2.some((l) => /SELECT datname/.test(l)), run2.join('\n'))
  assert.equal(run2.filter((l) => new RegExp(`DROP DATABASE IF EXISTS "${LANE('a')}"`).test(l)).length, 1, run2.join('\n'))
  // The reaper's drop failed: the note names the database and the command, the password hidden.
  const notes = (again.fleet.notes ?? []).join('\n')
  assert.match(notes, /the stale test database app_ln_[0-9a-f]{6}_gone_deadbeef could not be dropped — drop it by hand: psql 'postgres:\/\/u:\*\*\*@localhost/)
  assert.doesNotMatch(notes + again.stderr + again.stdout, /s3cret/)
})

test('test_db_env: a migration that reaches the worktree after its database was made makes it again at the next run', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: LANE_DB'] })
  withVerify(root, DB_VERIFY.replace('url: "postgres://u@localhost:5432/app" }', 'url: "postgres://u@localhost:5432/app", inputs: [db/migrations] }'))
  const psql = fakePsql(root)
  const r = runFleet(root, ['a'], { a: ['audited', 'COMMIT:db/migrations/001.sql:planned', 'NOOP', 'BLOCK:stop here'] }, psql.env)
  assert.equal(r.fleet.features.a.status, 'parked', JSON.stringify(r.fleet.features.a))
  const creates = psql.lines().filter((l) => new RegExp(`CREATE DATABASE "${LANE('a')}"`).test(l)).length
  assert.equal(creates, 2, `made with the worktree, and again once 001.sql was in it:\n${psql.lines().join('\n')}`)
})

test('test_db_env with no verify.db refuses to start, naming the variable', () => {
  const root = makeRepo(['a'], { lines: ['test_db_env: DATABASE_URL'] })
  const r = runFleet(root, ['a'], { a: HAPPY }, { DATABASE_URL: 'postgres://h/app' })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /agent_walk\.test_db_env: DATABASE_URL needs a verify\.db \(kind postgres, with a url\) — the fleet makes each worktree's database on that server\. Add verify\.db, or remove test_db_env\./)  // A verify: block that does not load is named, not taken for a missing one.
  withVerify(root, 'verify:\n  db: { kind: mysql, url: "mysql://h/app" }\n  checks:\n    ok: { run: "true", tiers: [merge] }')
  const broken = runFleet(root, ['a'], { a: HAPPY })
  assert.equal(broken.status, 2)
  assert.match(broken.stderr, /needs a verify\.db .* The verify: block does not load: verify\.db: kind postgres with a url/)
})
