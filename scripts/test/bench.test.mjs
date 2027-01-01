import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync, readdirSync, cpSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync, execFileSync } from 'node:child_process'
import './fixtures/quick-path.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = realpathSync(join(HERE, '..', '..'))
const BENCH = join(REPO, 'scripts', 'bench.mjs')
const STUB = join(HERE, 'fixtures', 'bench', 'stub-claude.mjs')
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim()

/** A root that is NOT the builder repo (so results go to .builder/bench) with a stub state dir. */
export function makeRoot() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'bench-')))
  mkdirSync(join(root, '.stub'))
  return root
}

// BENCH_SUPERPOWERS_DIR defaults to the stub dir, so no test depends on this machine's plugin cache
// (CI has none); a test that wants superpowers missing passes 'none'.
export function runBench(root, args, scenario = {}, env = {}) {
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify(scenario))
  const r = spawnSync('node', [BENCH, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, BENCH_CLAUDE: STUB, BENCH_TMP: join(root, 'tmp'), BENCH_GSD_INSTALL: 'true', BENCH_FLEET: join(HERE, 'fixtures', 'bench', 'stub-fleet.mjs'), STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub'), BENCH_RUN_TIMEOUT_MS: '60000', BENCH_IDLE_TIMEOUT_MS: '60000', BENCH_SUPERPOWERS_DIR: join(root, '.stub'), ...env },
  })
  const calls = existsSync(join(root, '.stub/calls.log')) ? readFileSync(join(root, '.stub/calls.log'), 'utf8').trim().split('\n') : []
  return { ...r, calls }
}

test('resultsDir: bench/results inside the builder repo, .builder/bench elsewhere', async () => {
  const { resultsDir } = await import('../bench.mjs')
  assert.equal(resultsDir(REPO), join(REPO, 'bench', 'results'))
  const root = makeRoot()
  assert.equal(resultsDir(root), join(root, '.builder', 'bench'))
})

test('prepareCopy: a git repo on main with the fixture committed, settings written, claude_args filled, REQUEST.md excluded', async () => {
  const { prepareCopy } = await import('../bench.mjs')
  const root = makeRoot()
  process.env.BENCH_INSTALLED_PLUGINS = '/nonexistent'
  const { copy } = prepareCopy({ fixture: join(REPO, 'bench', 'fixtures', 'notes'), dest: join(root, 'c1'), claudeArgs: '--permission-mode bypassPermissions --plugin-dir /p --settings /s' })
  assert.equal(copy, join(root, 'c1'))
  assert.equal(git(copy, 'branch', '--show-current'), 'main')
  assert.equal(git(copy, 'log', '--format=%s'), 'fixture')
  assert.equal(git(copy, 'status', '--porcelain'), '')
  const settings = JSON.parse(readFileSync(join(copy, '.claude', 'bench-settings.json'), 'utf8'))
  assert.deepEqual(settings.enabledPlugins, { 'builder@claude-builder': false, 'superpowers@claude-plugins-official': false })
  delete process.env.BENCH_INSTALLED_PLUGINS
  assert.match(readFileSync(join(copy, '.claude', 'builder.md'), 'utf8'), /claude_args: --permission-mode bypassPermissions --plugin-dir \/p --settings \/s/)
  assert.match(readFileSync(join(copy, '.git', 'info', 'exclude'), 'utf8'), /^REQUEST\.md$/m)
  writeFileSync(join(copy, 'REQUEST.md'), 'x')
  assert.equal(git(copy, 'status', '--porcelain'), '')
})

test('prepareCopy refuses a destination with a space in it', async () => {
  const { prepareCopy } = await import('../bench.mjs')
  const root = makeRoot()
  assert.throws(() => prepareCopy({ fixture: join(REPO, 'bench', 'fixtures', 'notes'), dest: join(root, 'has space'), claudeArgs: '' }), /no spaces/)
})

test('runSession streams to the file, passes the flags, and sessionRecord reads it back', async () => {
  const { runSession, sessionRecord } = await import('../bench.mjs')
  const root = makeRoot()
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ hello: { skills: ['superpowers:brainstorming', 'superpowers:writing-plans'] } }))
  const out = join(root, 'session-01-sp.jsonl')
  const r = await runSession({ copy: root, name: 'sp', prompt: 'hello world', outFile: out, claudeArgs: ['--plugin-dir', '/p'], systemPrompt: 'OWNER', model: 'm1', runTimeoutMs: 20000, idleTimeoutMs: 20000, claude: STUB, env: { STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub') } })
  assert.equal(r.exit, 0)
  const calls = readFileSync(join(root, '.stub/calls.log'), 'utf8')
  assert.match(calls, /hello world \| .*--output-format.*--plugin-dir.*--append-system-prompt.*--model/)
  const s = sessionRecord({ name: 'sp', lane: null, prompt: 'hello world', file: out })
  assert.deepEqual(s.steps.map((x) => x.name), ['(prompt)', 'superpowers:brainstorming', 'superpowers:writing-plans'])
  assert.equal(s.totals.ended, 'result')
  assert.equal(s.sessionId, 'stub')
})

test('runSession kills a hung session on the idle timeout and reports exit null', async () => {
  const { runSession, sessionRecord } = await import('../bench.mjs')
  const root = makeRoot()
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ hang: { skills: ['a'], hang: true } }))
  const out = join(root, 'session-01-h.jsonl')
  const r = await runSession({ copy: root, name: 'h', prompt: 'hang', outFile: out, claudeArgs: [], systemPrompt: '', model: null, runTimeoutMs: 20000, idleTimeoutMs: 500, claude: STUB, env: { STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub') } })
  assert.equal(r.exit, null)
  assert.equal(sessionRecord({ name: 'h', lane: null, prompt: 'hang', file: out }).totals.ended, 'cut')
})

test('runSession kills what a session left running in its process group after a normal exit', async () => {
  const { runSession } = await import('../bench.mjs')
  const root = makeRoot()
  writeFileSync(join(root, '.stub/scenario.json'), JSON.stringify({ orphan: { orphan: true } }))
  const r = await runSession({ copy: root, name: 'o', prompt: 'orphan', outFile: join(root, 'session-01-o.jsonl'), claudeArgs: [], systemPrompt: '', model: null, runTimeoutMs: 20000, idleTimeoutMs: 20000, claude: STUB, env: { STUB_SCENARIO: join(root, '.stub/scenario.json'), STUB_STATE: join(root, '.stub') } })
  assert.equal(r.exit, 0)
  const pid = Number(readFileSync(join(root, '.stub/orphan.pid'), 'utf8'))
  let gone = false
  for (let i = 0; i < 160 && !gone; i++) {
    try {
      process.kill(pid, 0)
      await new Promise((res) => setTimeout(res, 50))
    } catch {
      gone = true
    }
  }
  assert.ok(gone, 'the grandchild is still running')
})

test('--dry-run prepares one copy, prints the sessions per config with their prompts, and runs nothing', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--dry-run'])
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^builder: 3 sessions/m)
  assert.match(r.stdout, /^builder-everything: 3 sessions/m)
  assert.doesNotMatch(r.stdout, /builder-(rush|standard|thorough)/)
  assert.match(r.stdout, /\[the recommended test plan\]/)
  assert.match(r.stdout, /\[tests: walk=full review=slice\]/)
  assert.match(r.stdout, /\/builder:brainstorm --auto/)
  assert.match(r.stdout, /superpowers: 1 session/)
  assert.match(r.stdout, /gsd: 4 sessions/)
  assert.match(r.stdout, /\/gsd-new-project --auto @REQUEST\.md/)
  assert.match(r.stdout, /--plugin-dir/)
  assert.match(r.stdout, /^baseline: 1 session/m)
  assert.match(r.stdout, /plugins a baseline session loads:/)
  assert.equal(r.calls.length, 4, 'one probe per pipeline')
  assert.ok(r.calls.every((c) => c.startsWith('reply with the single word ok')), 'only the probes')
  assert.match(r.stdout, /plugins a builder session loads:\n\s+stub-plugin 0\.0\.0/)
  assert.match(r.stdout, /plugins a gsd session loads:/)
})

test('run refuses an unknown feature and an unknown --only config', () => {
  const root = makeRoot()
  assert.match(runBench(root, ['run', 'nope', '--dry-run']).stderr, /no feature 'nope'/)
  assert.match(runBench(root, ['run', 'tags', '--only', 'x', '--dry-run']).stderr, /unknown config 'x'/)
})

const SP = { skills: ['superpowers:brainstorming', 'superpowers:writing-plans', 'superpowers:subagent-driven-development'], files: { 'src/tags.mjs': 'export const x = 1\n', 'test/cli.test.mjs': "import { test } from 'node:test'\ntest('ok', () => {})\n" }, commit: 'feat: tags' }

test('run: superpowers only — one session, scored, runs.json and REPORT.md written under .builder/bench', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8'))
  assert.equal(data.feature, 'tags')
  assert.equal(data.runs.length, 1)
  const run = data.runs[0]
  assert.equal(run.config, 'superpowers')
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['superpowers'])
  assert.deepEqual(run.sessions[0].steps.map((s) => s.name), ['/superpowers:brainstorming', ...SP.skills])
  assert.equal(run.installMs, 0)
  assert.deepEqual(run.sessions[0].plugins, ['stub-plugin 0.0.0'])
  assert.equal(run.score.fixture.total, 4)
  assert.equal(run.score.fixture.passed, 4)
  assert.ok(run.score.accept.total >= 7)
  assert.ok(run.score.accept.failed >= 5)
  assert.ok(run.gitLog.some((l) => /feat: tags/.test(l)))
  assert.match(readFileSync(join(dir, id, 'REPORT.md'), 'utf8'), /\| superpowers \| done \|/)
  assert.match(r.calls[0], /--append-system-prompt/)
  assert.ok(!existsSync(join(root, 'tmp', id, 'superpowers', 'REQUEST.md')))
})

test('run: builder — brainstorm, spec, then the fleet; its logs become sessions; the go-ahead takes the recommendation', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: ['builder:spec'], manifest: 'tags', commit: 'spec(tags)' } })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.equal(run.status, 'done')
  assert.equal(run.path, 'pipeline')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'spec', 'fleet 01'])
  assert.equal(run.sessions[2].lane, 'walk') // from the fleet's timing record, not the step names
  assert.deepEqual(run.sessions[2].steps.map((s) => s.name), ['/builder:resume', 'builder:audit', 'builder:plan', 'builder:build'])
  assert.deepEqual(run.sessions[2].steps[1].toolCalls, { Skill: 1, Edit: 1 })
  assert.equal(run.totals.turns, 1 + 1 + 3)
  assert.match(r.calls[0], /\/builder:brainstorm --auto/)
  assert.ok(r.calls.length === 2, `expected 2 claude calls, got ${r.calls.length}`)
  assert.equal(run.tests, null)
  assert.equal('profile' in run, false)
  assert.doesNotMatch(r.calls.join('\n'), /choose the test plan/)
  assert.doesNotMatch(readFileSync(join(root, 'tmp', id, 'builder', 'docs', 'features', 'tags', 'MANIFEST.md'), 'utf8'), /^tests:/m, 'no plan pre-set')
})

test('run: builder-everything pre-sets its test plan on the manifest before the fleet, and names it in the owner prompt', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder-everything'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: ['builder:spec'], manifest: 'tags', commit: 'spec(tags)' } })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.equal(run.config, 'builder-everything')
  assert.equal(run.tests, 'walk=full review=slice')
  assert.match(r.calls[0], /choose the test plan \*\*tests: walk=full review=slice\*\*/)
  const copy = join(root, 'tmp', id, 'builder-everything')
  assert.match(readFileSync(join(copy, 'docs', 'features', 'tags', 'MANIFEST.md'), 'utf8'), /^tests: walk=full review=slice$/m)
  assert.match(git(copy, 'log', '--format=%s', 'main'), /bench\(tags\): test plan walk=full review=slice/)
})

test('presetTests replaces a tests: line already there and is a no-op without a plan or a manifest', async () => {
  const { presetTests } = await import('../bench.mjs')
  const copy = makeRoot()
  mkdirSync(join(copy, 'docs', 'features', 'a'), { recursive: true })
  const mf = join(copy, 'docs', 'features', 'a', 'MANIFEST.md')
  writeFileSync(mf, 'state: spec\ntests: walk=none review=end\nnext: x\n')
  assert.equal(presetTests(copy, 'a', null), false)
  assert.equal(presetTests(copy, 'missing', 'walk=full'), false)
  assert.equal(presetTests(copy, 'a', 'walk=full review=slice'), true)
  assert.equal(readFileSync(mf, 'utf8'), 'state: spec\ntests: walk=full review=slice\nnext: x\n')
})

test('run: builder config sized xs/sm in the brainstorm record is in-chat — spec and fleet are not run', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized sm', files: { 'src/tags.mjs': 'x' }, commit: 'feat: tags in chat' }, '/builder:spec': { skills: [] } })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1, 'spec and fleet are skipped')
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.equal(run.path, 'in-chat')
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm'])
  assert.match(readFileSync(join(dir, id, 'REPORT.md'), 'utf8'), /built in chat/)
})

const readRun = (root) => {
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  return { run: JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0], report: readFileSync(join(dir, id, 'REPORT.md'), 'utf8') }
}

test('run: builder — the owner line forbids running the fleet from a session', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: [] } })
  assert.match(r.calls[0], /do not run \/builder:agent, \/builder:fleet or any agent/)
})

test('run: builder — a brainstorm that launches the fleet itself is waited on and its record taken', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm', 'builder:spec', 'builder:agent'], brainstormRecord: 'sized md', manifest: 'tags', commit: 'spec', launchFleet: true } }, { STUB_FLEET_DELAY_MS: '3000', BENCH_FLEET_POLL_MS: '100' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  const { run } = readRun(root)
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'fleet 01'])
  assert.equal(run.fleetLaunchedBy, 'brainstorm')
})

test('run: builder — a fleet that finished before the session ended is found by its record (rule d)', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md', manifest: 'tags', commit: 'spec', launchFleet: true } }, { STUB_FLEET_DELAY_MS: '0', BENCH_FLEET_POLL_MS: '100' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  const { run } = readRun(root)
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'fleet 01'])
  assert.equal(run.fleetLaunchedBy, 'brainstorm')
})

test('run: builder — a dead fleet (stale lock, entry still walking) is failed, and no second fleet starts', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md', manifest: 'tags', commit: 'spec', fleetState: { lock: 'dead', entry: { status: 'walking' } } } })
  assert.equal(r.status, 0, r.stderr)
  const { run } = readRun(root)
  assert.match(run.status, /^failed: fleet stopped \(walking\)/)
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm'])
  const id = readdirSync(join(root, '.builder', 'bench')).find((n) => n.endsWith('-tags'))
  assert.ok(!existsSync(join(root, 'tmp', id, 'builder', '.builder', 'fleet', 'logs', '_archive')), 'the stub fleet must not have run')
})

test('run: builder — a session cut by the idle timeout while waiting on its fleet still yields the fleet record', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md', manifest: 'tags', commit: 'spec', launchFleet: true, hang: true } }, { STUB_FLEET_DELAY_MS: '2000', BENCH_FLEET_POLL_MS: '100', BENCH_IDLE_TIMEOUT_MS: '700' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  const { run, report } = readRun(root)
  assert.equal(run.status, 'done')
  assert.equal(run.sessionTimedOut, 'brainstorm')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'fleet 01'])
  assert.equal(run.sessions[0].totals.ended, 'cut')
  assert.match(report, /session brainstorm was cut by the timeout while waiting on the fleet/)
})

test('run: builder — a manifest after brainstorm skips the spec session', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md', manifest: 'tags', commit: 'spec' } })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  assert.match(r.calls[0], /^\/builder:brainstorm/)
  const { run } = readRun(root)
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'fleet 01'])
})

test('run: builder — a brainstorm record handed-off with no manifest, archive or fleet record is in-chat', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'handed-off', files: { 'src/tags.mjs': 'x' }, commit: 'feat: tags in chat' } })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  const { run } = readRun(root)
  assert.equal(run.path, 'in-chat')
  assert.equal(run.status, 'done')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm'])
})

test('run: a spec session that leaves no manifest on a sized md feature is a failure, not in-chat', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: [] } })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.match(run.status, /^failed: spec left no manifest/)
  assert.equal(run.path, 'pipeline')
  assert.deepEqual(run.sessions.map((s) => s.name), ['brainstorm', 'spec'])
})

test('run: a parked fleet feature ends the config as parked with the reason', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: ['builder:spec'], manifest: 'tags', commit: 'spec(tags)' } }, { STUB_FLEET_PARK: '1' })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.match(run.status, /^parked: spec leaves the tag format open/)
})

test('run: a failing gsd install marks the row not run and the other configs still run', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'gsd,superpowers'], { '/superpowers:brainstorming': SP }, { BENCH_GSD_INSTALL: 'sh -c "echo no network >&2; exit 1"' })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8'))
  assert.deepEqual(data.runs.map((x) => x.config), ['superpowers', 'gsd']) // the matrix's order, whatever --only says
  assert.equal(data.runs[0].status, 'done')
  assert.match(data.runs[1].status, /^not run: gsd install failed: no network/)
})

test('run: gsd — four sessions in order, REQUEST.md in the copy, the version recorded', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'gsd'], { '/gsd-new-project': { skills: [] }, '/gsd-plan-phase': { skills: [] }, '/gsd-execute-phase': { files: { 'src/tags.mjs': 'x' }, commit: 'tags' }, '/gsd-verify-work': { skills: [] } }, { BENCH_GSD_INSTALL: 'echo "gsd-core 1.7.0 installed"' })
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(r.calls.map((c) => c.split(' ')[0]), ['/gsd-new-project', '/gsd-plan-phase', '/gsd-execute-phase', '/gsd-verify-work'])
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8'))
  assert.equal(data.versions.gsd, '1.7.0')
  // the builder under test: its version and commit, not the version alone — unreleased work reads as itself
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim().slice(0, 7)
  const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: REPO, encoding: 'utf8' }).trim() ? '-dirty' : ''
  assert.equal(data.versions.builder, `${JSON.parse(readFileSync(join(REPO, '.claude-plugin', 'plugin.json'), 'utf8')).version}+${sha}${dirty}`)
  assert.equal(data.runs[0].sessions[1].steps[0].name, '/gsd-plan-phase')
  assert.ok(existsSync(join(root, 'tmp', id, 'gsd', 'REQUEST.md')))
  assert.ok(data.runs[0].installMs >= 0)
})

test('run: gsd stops after the session that verifies the phase', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'gsd'], { '/gsd-new-project': { files: { '.planning/phases/01-tags/01-VERIFICATION.md': 'phase: 1\nstatus: passed\n', 'src/tags.mjs': 'x' }, commit: 'tags' } }, { BENCH_GSD_INSTALL: 'echo "gsd-core 1.7.0 installed"' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls.length, 1)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8'))
  assert.deepEqual(data.runs[0].sessions.map((x) => x.name), ['new-project'])
  assert.equal(data.runs[0].status, 'done')
  assert.equal(data.runs[0].stoppedEarly, 'phase verified after new-project')
  assert.match(readFileSync(join(dir, id, 'REPORT.md'), 'utf8'), /stopped early: phase verified after new-project/)
})

test('run: a timed-out session ends the config as timed out; runs.json is still written', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': { skills: ['a'], hang: true } }, { BENCH_IDLE_TIMEOUT_MS: '500' })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.equal(run.status, 'timed out')
  assert.equal(run.sessions[0].totals.ended, 'cut')
})

test('run: --repeat 2 gives two reps and the report says median (min–max) of 2', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers', '--repeat', '2'], { '/superpowers:brainstorming': SP })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8'))
  assert.deepEqual(data.runs.map((x) => x.rep), [1, 2])
  assert.match(readFileSync(join(dir, id, 'REPORT.md'), 'utf8'), /median \(min–max\) of 2 reps/)
})

test('run: --model reaches every session, the fleet\'s included', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder', '--model', 'm1'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: ['builder:spec'], manifest: 'tags', commit: 'spec(tags)' } })
  assert.equal(r.status, 0, r.stderr)
  const id = readdirSync(join(root, '.builder', 'bench')).find((n) => n.endsWith('-tags'))
  const cfg = readFileSync(join(root, 'tmp', id, 'builder', '.claude', 'builder.md'), 'utf8')
  const line = cfg.split('\n').find((l) => /claude_args/.test(l))
  assert.equal(line.split('--model m1').length - 1, 1, line)
  assert.match(r.calls[0], /--model/)
})

test('run: a fleet script that cannot start is a failed row', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'builder'], { '/builder:brainstorm': { skills: ['builder:brainstorm'], brainstormRecord: 'sized md' }, '/builder:spec': { skills: ['builder:spec'], manifest: 'tags', commit: 'spec(tags)' } }, { BENCH_FLEET: '/nonexistent/fleet.mjs' })
  assert.equal(r.status, 0, r.stderr)
  const id = readdirSync(join(root, '.builder', 'bench')).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(root, '.builder', 'bench', id, 'runs.json'), 'utf8')).runs[0]
  assert.match(run.status, /^failed: fleet (could not start|exit)/)
})

test('run: a config that throws is recorded as crashed and the next config still runs', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers,gsd'], {}, { BENCH_TMP: join(root, 'has space') })
  assert.equal(r.status, 0, r.stderr)
  const id = readdirSync(join(root, '.builder', 'bench')).find((n) => n.endsWith('-tags'))
  const data = JSON.parse(readFileSync(join(root, '.builder', 'bench', id, 'runs.json'), 'utf8'))
  assert.equal(data.runs.length, 2)
  for (const x of data.runs) assert.match(x.status, /^crashed: .*no spaces/)
})

test('status: nothing has run', () => {
  const root = makeRoot()
  const r = runBench(root, ['status'])
  assert.equal(r.status, 0)
  assert.match(r.stdout, /no benchmark has run/)
})

test('status after a run shows the table and not running; report rebuilds REPORT.md', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  const s = runBench(root, ['status'])
  assert.match(s.stdout, /\| superpowers \| done \|/)
  assert.match(s.stdout, /not running/)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  writeFileSync(join(dir, id, 'REPORT.md'), 'stale')
  const rp = runBench(root, ['report', id])
  assert.equal(rp.status, 0, rp.stderr)
  assert.match(readFileSync(join(dir, id, 'REPORT.md'), 'utf8'), /^# benchmark/)
  assert.match(rp.stdout, /\| superpowers \| done \|/)
})

test('report rebuilds a run from before the test plan (builder-rush / -standard / -thorough, a profile key)', () => {
  const root = makeRoot()
  const id = '2026-10-14-0136-tags'
  const dir = join(root, '.builder', 'bench', id)
  mkdirSync(dir, { recursive: true })
  cpSync(join(REPO, 'bench', 'results', id, 'runs.json'), join(dir, 'runs.json'))
  assert.ok(JSON.parse(readFileSync(join(dir, 'runs.json'), 'utf8')).runs.some((x) => x.profile === 'rush'), 'the old run carries profile keys')
  const rp = runBench(root, ['report', id])
  assert.equal(rp.status, 0, rp.stderr)
  const md = readFileSync(join(dir, 'REPORT.md'), 'utf8')
  assert.match(md, /^# benchmark/)
  assert.match(md, /\| builder-rush/)
})

test('report backfills the time split of a run from before it, from the raw stream beside runs.json', () => {
  const root = makeRoot()
  const id = '2026-10-23-0000-tags'
  const dir = join(root, '.builder', 'bench', id)
  mkdirSync(join(dir, 'builder'), { recursive: true })
  const at = (s) => new Date(Date.parse('2026-10-23T10:00:00Z') + s * 1000).toISOString()
  const line = (s, content, type = 'assistant') => JSON.stringify({ type, parent_tool_use_id: null, timestamp: at(s), message: { content } })
  writeFileSync(join(dir, 'builder', 'session-01-x.jsonl'), [line(0, [{ type: 'text', text: 'go' }]), line(10, [{ type: 'tool_use', id: 'a', name: 'Agent', input: {} }]), line(70, [{ type: 'tool_result', tool_use_id: 'a' }], 'user'), line(80, [{ type: 'tool_use', id: 'b', name: 'Bash', input: { command: 'ls' } }]), line(110, [{ type: 'tool_result', tool_use_id: 'b' }], 'user'), line(120, [{ type: 'text', text: 'done' }])].join('\n'))
  const totals = { ms: 120000, turns: 3, tokens: { input: 0, output: 0, cacheRead: 0 }, costUsd: 0 }
  const session = (file) => ({ name: 'x', file, prompt: 'p', totals, steps: [{ name: 'p', start: Date.parse(at(0)), end: Date.parse(at(120)), ms: 120000, turns: 3, toolCalls: {}, files: [], commands: [], tests: [], subagents: [], gaps: [] }] })
  const runs = [
    { config: 'builder', rep: 1, status: 'done', ms: 120000, sessions: [session('/gone/elsewhere/builder/session-01-x.jsonl')], totals, score: null },
    { config: 'gsd', rep: 1, status: 'done', ms: 120000, sessions: [session('/gone/gsd/session-01-x.jsonl')], totals, score: null },
  ]
  writeFileSync(join(dir, 'runs.json'), JSON.stringify({ runId: id, feature: 'tags', startedAt: 1, versions: {}, runs }))
  const rp = runBench(root, ['report', id])
  assert.equal(rp.status, 0, rp.stderr)
  const data = JSON.parse(readFileSync(join(dir, 'runs.json'), 'utf8'))
  assert.deepEqual(data.runs[0].totals.split, { ms: 120000, orchestrator: 30000, agents: 60000, tools: 30000 })
  assert.deepEqual(data.runs[0].sessions[0].steps[0].split, data.runs[0].totals.split)
  assert.equal(data.runs[1].sessions[0].split, undefined)
  const md = readFileSync(join(dir, 'REPORT.md'), 'utf8')
  assert.match(md, /\| 0\.5m 25% · 1\.0m 50% · 0\.5m 25% \|/)
  assert.match(md, /^split: orchestrator 0\.5m \(25%\) · agents 1\.0m \(50%\) · tools 0\.5m \(25%\)$/m)
  assert.match(md, /\| gsd \| done \|.*\| — \|$/m)
})

test('status with a dead lock says the run stopped; a second run refuses while a live lock is held', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  writeFileSync(join(dir, 'lock'), JSON.stringify({ pid: 999999, runId: id }))
  writeFileSync(join(dir, id, 'progress.json'), JSON.stringify({ config: 'gsd', rep: 1, session: 'plan-phase', startedAt: Date.now() }))
  assert.match(runBench(root, ['status']).stdout, /⚠ benchmark stopped mid-run \(config gsd\)/)
  writeFileSync(join(dir, 'lock'), JSON.stringify({ pid: process.pid, runId: id }))
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /a benchmark is running \(pid/)
  assert.match(runBench(root, ['status']).stdout, /running: gsd \(session plan-phase/)
})

test('--detach starts the run in its own process and returns at once', async () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers', '--detach'], { '/superpowers:brainstorming': SP })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /bench started detached \(pid \d+\)/)
  const dir = join(root, '.builder', 'bench')
  for (let i = 0; i < 400 && !readdirSync(dir).some((n) => n.endsWith('-tags') && existsSync(join(dir, n, 'runs.json')) && JSON.parse(readFileSync(join(dir, n, 'runs.json'), 'utf8')).runs.length); i++) await new Promise((res) => setTimeout(res, 200))
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  assert.equal(JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0].status, 'done')
  assert.ok(existsSync(join(dir, 'bench.out')))
})

test('clean removes the copies', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  assert.ok(existsSync(join(root, 'tmp')))
  const r = runBench(root, ['clean'])
  assert.equal(r.status, 0)
  assert.ok(!existsSync(join(root, 'tmp')))
})

test('the lock names the detached child while it runs and is gone when it ends', async () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers', '--detach'], { '/superpowers:brainstorming': { skills: ['a'], hang: true } }, { BENCH_IDLE_TIMEOUT_MS: '1500' })
  assert.equal(r.status, 0, r.stderr)
  const pid = Number(/bench started detached \(pid (\d+)\)/.exec(r.stdout)[1])
  const dir = join(root, '.builder', 'bench')
  const lock = JSON.parse(readFileSync(join(dir, 'lock'), 'utf8'))
  assert.equal(lock.pid, pid)
  assert.match(lock.runId, /-tags$/)
  const rows = () => {
    try {
      return JSON.parse(readFileSync(join(dir, lock.runId, 'runs.json'), 'utf8')).runs.length
    } catch {
      return 0
    }
  }
  for (let i = 0; i < 400 && !rows(); i++) await new Promise((res) => setTimeout(res, 200))
  assert.equal(rows(), 1)
  for (let i = 0; i < 100 && existsSync(join(dir, 'lock')); i++) await new Promise((res) => setTimeout(res, 200))
  assert.ok(!existsSync(join(dir, 'lock')))
})

test('report refuses a run id that is not a plain directory name', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  for (const id of ['../x', '.hidden']) {
    const r = runBench(root, ['report', id])
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /plain directory name/)
  }
})

test('prepareCopy disables every user-scope plugin in the installed list, and only those', async () => {
  const { prepareCopy } = await import('../bench.mjs')
  const root = makeRoot()
  const f = join(root, 'installed.json')
  writeFileSync(f, JSON.stringify({ version: 2, plugins: { 'figma@claude-plugins-official': [{ scope: 'user' }], 'railway@claude-plugins-official': [{ scope: 'project' }], 'builder@claude-builder': [{ scope: 'project' }, { scope: 'user' }] } }))
  process.env.BENCH_INSTALLED_PLUGINS = f
  try {
    const { copy } = prepareCopy({ fixture: join(REPO, 'bench', 'fixtures', 'notes'), dest: join(root, 'c2'), claudeArgs: '' })
    assert.deepEqual(JSON.parse(readFileSync(join(copy, '.claude', 'bench-settings.json'), 'utf8')).enabledPlugins, { 'figma@claude-plugins-official': false, 'builder@claude-builder': false })
    process.env.BENCH_INSTALLED_PLUGINS = '/nonexistent'
    const c3 = prepareCopy({ fixture: join(REPO, 'bench', 'fixtures', 'notes'), dest: join(root, 'c3'), claudeArgs: '' }).copy
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(c3, '.claude', 'bench-settings.json'), 'utf8')).enabledPlugins), ['builder@claude-builder', 'superpowers@claude-plugins-official'])
  } finally {
    delete process.env.BENCH_INSTALLED_PLUGINS
  }
})

test('run: superpowers missing from the plugin cache is a not-run row, with no session', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP }, { BENCH_SUPERPOWERS_DIR: 'none' })
  assert.equal(r.status, 0, r.stderr)
  const dir = join(root, '.builder', 'bench')
  const id = readdirSync(dir).find((n) => n.endsWith('-tags'))
  const run = JSON.parse(readFileSync(join(dir, id, 'runs.json'), 'utf8')).runs[0]
  assert.match(run.status, /^not run: superpowers/)
  assert.equal(run.sessions.length, 0)
  assert.equal(r.calls.length, 0)
})

test('clean refuses while a live lock is held', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP })
  const dir = join(root, '.builder', 'bench')
  writeFileSync(join(dir, 'lock'), JSON.stringify({ pid: process.pid, runId: 'x-tags' }))
  const r = runBench(root, ['clean'])
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /a benchmark is running \(pid \d+, x-tags\) — not cleaning/)
  assert.ok(existsSync(join(root, 'tmp')))
})

test('run refuses a feature name that is not a plain directory name', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', '../x', '--dry-run'])
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /feature must be a plain directory name/)
})

test('fixtureOf: no feature.json → notes; a named fixture; a bad name refused', async () => {
  const { fixtureOf } = await import('../bench.mjs')
  const root = makeRoot()
  assert.equal(fixtureOf(root), 'notes')
  writeFileSync(join(root, 'feature.json'), '{ "fixture": "notes-hub" }')
  assert.equal(fixtureOf(root), 'notes-hub')
  writeFileSync(join(root, 'feature.json'), '{}')
  assert.equal(fixtureOf(root), 'notes')
  writeFileSync(join(root, 'feature.json'), '{ "fixture": "../x" }')
  assert.throws(() => fixtureOf(root), /plain directory name/)
  writeFileSync(join(root, 'feature.json'), '{ nope')
  assert.throws(() => fixtureOf(root), /not valid JSON/)
  assert.equal(fixtureOf(join(REPO, 'bench', 'features', 'tags')), 'notes')
  assert.equal(fixtureOf(join(REPO, 'bench', 'features', 'share')), 'notes-hub')
})

test('fixtureTests: every *.test.mjs of a fixture, its helpers and dot-dirs left out', async () => {
  const { fixtureTests } = await import('../bench.mjs')
  assert.deepEqual(fixtureTests(join(REPO, 'bench', 'fixtures', 'notes')), ['test/cli.test.mjs'])
  const hub = fixtureTests(join(REPO, 'bench', 'fixtures', 'notes-hub'))
  assert.ok(hub.length >= 6)
  assert.ok(hub.every((f) => /^apps\/(cli|server)\/test\/[^/]+\.test\.mjs$/.test(f)), hub.join(', '))
})

test('--dry-run of a feature on another fixture copies that fixture', () => {
  const root = makeRoot()
  const r = runBench(root, ['run', 'share', '--only', 'builder', '--dry-run'], {}, { BENCH_RUN_ID: 'dry-share' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /feature share on fixture notes-hub/)
  const dry = join(root, 'tmp', 'dry-share', '_dry')
  assert.ok(existsSync(join(dry, 'apps', 'server', 'src', 'server.mjs')))
  assert.doesNotMatch(readFileSync(join(dry, '.claude', 'builder.md'), 'utf8'), /\{claude_args\}/)
})

test('run refuses a BUILDER_EFFORT dispatch.mjs would reject, before any session starts', () => {
  const r = runBench(makeRoot(), ['run', 'tags', '--only', 'builder', '--dry-run'], {}, { BUILDER_EFFORT: 'implementor=low' })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /BUILDER_EFFORT: implementor=low is not <kind>=<level>/)
})

test('expectOf: a feature meant for the small path says so in feature.json', async () => {
  const { expectOf } = await import('../bench.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'feat-'))
  assert.equal(expectOf(dir), null)
  writeFileSync(join(dir, 'feature.json'), '{ "expect": "in-chat" }')
  assert.equal(expectOf(dir), 'in-chat')
})

// ── history: a fixture run appends one row per config to BENCH_HISTORY ──
const historyRows = (f) => (existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
test('history: a fixture run appends exactly one row per config, with no project name and schema 1', () => {
  const root = makeRoot()
  const hist = join(root, 'hist', 'history.jsonl')
  const r = runBench(root, ['run', 'tags', '--only', 'gsd,superpowers'], { '/superpowers:brainstorming': SP }, { BENCH_GSD_INSTALL: 'sh -c "echo no network >&2; exit 1"', BENCH_HISTORY: hist, BUILDER_EFFORT: 'implementer=low' })
  assert.equal(r.status, 0, r.stderr)
  const rows = historyRows(hist)
  const id = readdirSync(join(root, '.builder', 'bench')).find((n) => n.endsWith('-tags'))
  assert.deepEqual(rows.map((x) => [x.suite, x.case, x.size, x.kind, x.config, x.outcome, x.control, x.schema]), [[id, 'tags', 'sm', 'fixture', 'superpowers', 'landed', false, 1], [id, 'tags', 'sm', 'fixture', 'gsd', 'failed', false, 1]])
  assert.deepEqual(rows.map((x) => x.effort), ['implementer=low', 'implementer=low'])
  assert.doesNotMatch(readFileSync(hist, 'utf8'), new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})
test('history: a fixture run outside the builder repo with no BENCH_HISTORY writes none; BENCH_CONTROL marks a control', () => {
  const root = makeRoot()
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP }, { BENCH_HISTORY: '' })
  assert.deepEqual(readdirSync(join(root, '.builder', 'bench')).filter((n) => n.includes('history')), [])
  const hist = join(root, 'h.jsonl')
  runBench(root, ['run', 'tags', '--only', 'superpowers'], { '/superpowers:brainstorming': SP }, { BENCH_HISTORY: hist, BENCH_CONTROL: '1' })
  assert.deepEqual(historyRows(hist).map((x) => x.control), [true])
})
test('appendHistory: appends only rows it does not hold, never rewrites a line, oldest first', async () => {
  const { appendHistory } = await import('../bench.mjs')
  const root = makeRoot()
  const f = join(root, 'd', 'history.jsonl')
  const row = (suite, at) => ({ at, suite, case: 'a', config: null, control: false })
  assert.equal(appendHistory(f, [row('s2', '2026-10-02'), row('s1', '2026-10-01')]), 2)
  const before = readFileSync(f, 'utf8')
  assert.equal(appendHistory(f, [row('s1', '2026-10-01'), row('s3', '2026-10-03')]), 1, 'the same run again adds nothing')
  const after = readFileSync(f, 'utf8')
  assert.ok(after.startsWith(before), 'existing lines untouched')
  assert.deepEqual(historyRows(f).map((x) => x.suite), ['s1', 's2', 's3'])
  assert.equal(appendHistory(f, [row('s1', '2026-10-04')]), 1, 'a re-run of a case inside one suite id keeps its row')
  assert.equal(appendHistory(null, [row('s9', 'x')]), 0, 'no file: nothing written')
})
