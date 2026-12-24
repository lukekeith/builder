#!/usr/bin/env node
/**
 * bench — run one feature through builder (the recommended test plan, and everything), superpowers
 * and GSD, unattended, and report time per step. Design: docs/specs/2026-10-13-benchmark-design.md.
 *
 *   node scripts/bench.mjs run <feature> [--only a,b] [--repeat N] [--model m] [--dry-run] [--detach]
 *   node scripts/bench.mjs report <run-id>
 *   node scripts/bench.mjs status
 *   node scripts/bench.mjs clean
 *
 * Env: BENCH_CLAUDE (the claude binary), BENCH_TMP (where copies go; $TMPDIR/bench),
 * BENCH_RUN_TIMEOUT_MS (2h), BENCH_IDLE_TIMEOUT_MS (20 min), BENCH_FLEET (the fleet script —
 * tests point it at a stub), BENCH_GSD_INSTALL (the install command — tests set `true`),
 * BENCH_SUPERPOWERS_DIR (a superpowers plugin dir, or `none` for "not installed"; wins over the
 * plugin-cache lookup), BENCH_INSTALLED_PLUGINS (a path to an installed_plugins.json — the plugins
 * a session must not load from user scope are read from it; default: the host's own file).
 */
import { spawn, execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, createWriteStream, openSync, renameSync, appendFileSync, realpathSync } from 'node:fs'
import { join, dirname, resolve, basename } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { readBrainstormHeader } from './brainstorm-file.mjs'
import { parseStream, deriveSteps, sessionTotals, runTotals, parseTap, renderReport, renderStatusTable, attachSplits } from './bench-core.mjs'
import { historyRowsFromRuns, parseHistory, historyKey } from './bench-suite-core.mjs'
import { effortFor } from './dispatch.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const BUILDER = resolve(HERE, '..')
const CLAUDE = process.env.BENCH_CLAUDE || 'claude'
const RUN_TIMEOUT_MS = Number(process.env.BENCH_RUN_TIMEOUT_MS) || 2 * 60 * 60 * 1000
const IDLE_TIMEOUT_MS = Number(process.env.BENCH_IDLE_TIMEOUT_MS) || 20 * 60 * 1000
const TMP = process.env.BENCH_TMP || join(process.env.TMPDIR || tmpdir(), 'bench')

const die = (msg) => {
  console.error(msg)
  process.exit(2)
}
const sh = (cmd, args, cwd, opts = {}) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim()
const git = (cwd, ...a) => sh('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@localhost', ...a], cwd)

/** bench/results inside the builder repo; .builder/bench (git-ignored) anywhere else. */
export function resultsDir(root) {
  const p = join(root, '.claude-plugin', 'plugin.json')
  try {
    if (JSON.parse(readFileSync(p, 'utf8')).name === 'builder') return join(root, 'bench', 'results')
  } catch {}
  return join(root, '.builder', 'bench')
}

export const OWNER_PROMPT = [
  'You are being benchmarked. The owner is not here. Whenever a step would ask the human a question,',
  'answer it yourself: take the option marked recommended, or the simplest one when none is. Never',
  'stop to wait for input and never ask the owner anything. The feature is done only when it is',
  'merged into `main` and the tests pass. Do not explain the benchmark in commits or files.',
].join(' ')

/** builder's id in the host's settings — `builder@<marketplace>`, the marketplace read from this plugin (a vendored copy has none, so bare `builder`). */
function builderPluginId() {
  try {
    const m = JSON.parse(readFileSync(join(BUILDER, '.claude-plugin', 'marketplace.json'), 'utf8')).name
    if (m) return `builder@${m}`
  } catch {}
  return 'builder'
}

/** The host's config dir: CLAUDE_CONFIG_DIR, else ~/.claude-home when it holds installed plugins, else ~/.claude. */
function configDir() {
  if (process.env.CLAUDE_CONFIG_DIR) return process.env.CLAUDE_CONFIG_DIR
  const home = process.env.HOME || homedir()
  return existsSync(join(home, '.claude-home', 'plugins', 'installed_plugins.json')) ? join(home, '.claude-home') : join(home, '.claude')
}

/** Every plugin a session would load from user scope, set to false — so only the pipeline under test (--plugin-dir) is loaded. */
export function disabledPlugins() {
  const file = process.env.BENCH_INSTALLED_PLUGINS || join(configDir(), 'plugins', 'installed_plugins.json')
  try {
    const plugins = JSON.parse(readFileSync(file, 'utf8')).plugins ?? {}
    const ids = Object.keys(plugins).filter((id) => (plugins[id] ?? []).some((e) => e?.scope === 'user'))
    return Object.fromEntries(ids.map((id) => [id, false]))
  } catch {
    return { [builderPluginId()]: false, 'superpowers@claude-plugins-official': false }
  }
}

/** The fixture, copied and made a repo on `main`; the fleet's claude_args filled in. */
export function prepareCopy({ fixture, dest, claudeArgs }) {
  if (/\s/.test(dest)) throw new Error(`the copy's path must contain no spaces (the fleet splits claude_args on whitespace): ${dest} — set BENCH_TMP`)
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(fixture, dest, { recursive: true })
  const cfg = join(dest, '.claude', 'builder.md')
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace('{claude_args}', claudeArgs))
  writeFileSync(join(dest, '.claude', 'bench-settings.json'), JSON.stringify({ enabledPlugins: disabledPlugins() }, null, 2) + '\n')
  git(dest, 'init', '-q', '-b', 'main')
  mkdirSync(join(dest, '.git', 'info'), { recursive: true })
  writeFileSync(join(dest, '.git', 'info', 'exclude'), 'REQUEST.md\n.claude/bench-settings.json\n')
  git(dest, 'add', '-A')
  git(dest, 'commit', '-qm', 'fixture')
  return { copy: dest }
}

/**
 * One headless session. Its stream goes to outFile as it arrives. Killed (exit null) after
 * idleTimeoutMs with no output, or runTimeoutMs in all — the whole process group, as the fleet does.
 */
export function runSession({ copy, name, prompt, outFile, claudeArgs, systemPrompt, model, runTimeoutMs = RUN_TIMEOUT_MS, idleTimeoutMs = IDLE_TIMEOUT_MS, claude = CLAUDE, env = {} }) {
  return new Promise((done) => {
    const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', ...claudeArgs]
    if (systemPrompt) args.push('--append-system-prompt', systemPrompt)
    if (model) args.push('--model', model)
    const out = createWriteStream(outFile)
    const child = spawn(claude, args, { cwd: copy, env: { ...process.env, ...env, CLAUDE_PROJECT_DIR: copy }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    let timedOut = false
    let settled = false
    const kill = () => {
      timedOut = true
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {}
    }
    let idle = setTimeout(kill, idleTimeoutMs)
    const hard = setTimeout(kill, runTimeoutMs)
    const touch = () => {
      clearTimeout(idle)
      idle = setTimeout(kill, idleTimeoutMs)
    }
    child.stdout.on('data', (c) => {
      touch()
      out.write(c)
    })
    child.stderr.on('data', (c) => {
      touch()
      out.write(c)
    })
    const finish = (exit) => {
      if (settled) return
      settled = true
      clearTimeout(idle)
      clearTimeout(hard)
      // Whatever the session left in its process group (a server, an MCP process) must not outlive it.
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {}
      // A grandchild may still hold the pipes: stop reading before the file is closed.
      try {
        child.stdout.destroy()
      } catch {}
      try {
        child.stderr.destroy()
      } catch {}
      out.end(() => done({ exit, file: outFile }))
    }
    child.on('error', (e) => {
      out.write(`\n[bench] could not start ${claude}: ${e.message}\n`)
      finish(127)
    })
    child.on('exit', (code) => setTimeout(() => finish(timedOut ? null : (code ?? 1)), 500))
    child.on('close', (code) => finish(timedOut ? null : (code ?? 1)))
  })
}

/** A session file → the Session row of runs.json. */
export function sessionRecord({ name, lane, prompt, file, copy = null }) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const parsed = parseStream(text)
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('{'))
  const rec = { name, file, lane, sessionId: parsed.sessionId, model: parsed.model, models: parsed.models, prompt, totals: sessionTotals(parsed), plugins: parsed.plugins.filter((x) => x.path !== 'builtin').map((x) => `${x.name} ${x.version ?? ''}`.trim()), steps: deriveSteps(parsed, { prompt, root: copy }), tail: lines.slice(-10) }
  return attachSplits(rec, parsed)
}

/**
 * A runs.json from before the time split: each session without one gets it from its raw stream —
 * at its recorded path, else beside runs.json under <config>/ — and each run's totals are re-added.
 * A session whose stream is gone keeps none (the report shows —). True when anything was added.
 */
export function backfillSplits(data, dir) {
  let added = false
  for (const run of data.runs ?? []) {
    let touched = false
    for (const s of run.sessions ?? []) {
      if (s.split || !s.file) continue
      const file = [s.file, join(dir, run.config, basename(s.file)), join(dir, basename(dirname(s.file)), basename(s.file))].find((f) => existsSync(f))
      if (!file) continue
      attachSplits(s, parseStream(readFileSync(file, 'utf8')))
      if (s.split) touched = added = true
    }
    if (touched && run.totals) {
      const { split } = runTotals(run.sessions)
      if (split) run.totals.split = split
    }
  }
  return added
}

// ---- the matrix and the drivers ------------------------------------------------------------------

/** Where the superpowers plugin is on this machine, newest version — or null. */
export function superpowersDir() {
  const forced = process.env.BENCH_SUPERPOWERS_DIR
  if (forced) return forced === 'none' ? null : forced
  const base = join(process.env.CLAUDE_CONFIG_DIR || join(process.env.HOME || '', '.claude'), 'plugins', 'cache', 'claude-plugins-official', 'superpowers')
  const alt = join(process.env.HOME || '', '.claude-home', 'plugins', 'cache', 'claude-plugins-official', 'superpowers')
  for (const d of [base, alt]) {
    if (!existsSync(d)) continue
    const vs = readdirSync(d).filter((n) => /^\d/.test(n)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    if (vs.length) return join(d, vs[0])
  }
  return null
}

const GSD_INSTALL = process.env.BENCH_GSD_INSTALL || 'npx -y @opengsd/gsd-core@latest --claude --local'

/**
 * A driver: (ctx) → the sessions to run, in order. ctx = { copy, request, tests, flags }.
 * A session is { name, prompt, system?: extra owner line, lane?: 'brainstorm'|…, fleet?: true }.
 * `fleet: true` is builder's third step: the fleet engine, not a claude -p (see runFleet).
 */
export const DRIVERS = {
  builder: ({ request, tests }) => {
    // No `tests` → the go-ahead takes the recommended test plan, as a user who says "go" gets.
    const pick = tests ? `At the go-ahead, choose the test plan **tests: ${tests}**. ` : ''
    const system = `${pick}After /builder:spec has committed SPEC.md and MANIFEST.md, stop: do not run /builder:agent, /builder:fleet or any agent — the benchmark runs the fleet itself.`
    return [
      { name: 'brainstorm', prompt: `/builder:brainstorm --auto ${request}`, system },
      { name: 'spec', prompt: '/builder:spec --auto', system },
      { name: 'fleet', fleet: true, system },
    ]
  },
  superpowers: ({ request }) => [
    { name: 'superpowers', prompt: `/superpowers:brainstorming — Build this feature end to end: ${request}\n\nBrainstorm it, write the plan, execute the plan with subagent-driven development, then finish the branch by merging it into \`main\`.` },
  ],
  // No plugin at all: what Claude Code does with the same request and no workflow on top.
  baseline: ({ request }) => [
    { name: 'claude', prompt: `Build this feature end to end: ${request}\n\nWrite tests for it, make them pass, commit the work on a branch, then merge it into \`main\` and leave \`main\` checked out.` },
  ],
  gsd: () => [
    { name: 'new-project', prompt: '/gsd-new-project --auto @REQUEST.md', system: 'Plan the whole request as ONE phase.' },
    { name: 'plan-phase', prompt: '/gsd-plan-phase 1' },
    { name: 'execute-phase', prompt: '/gsd-execute-phase 1' },
    { name: 'verify-work', prompt: '/gsd-verify-work 1 — then merge the work into `main` and leave `main` checked out.' },
  ],
}

/**
 * `tests` is the test plan a builder config pre-sets on the manifest before the fleet runs (as
 * /builder:agent writes it ahead); null takes the go-ahead's recommendation. Results from before the
 * test plan (builder-rush / -standard / -thorough, with a `profile` key) still render: a report reads
 * configs by name.
 */
export const MATRIX = [
  { config: 'builder', pipeline: 'builder', tests: null },
  { config: 'builder-everything', pipeline: 'builder', tests: 'walk=full review=slice' },
  { config: 'superpowers', pipeline: 'superpowers', tests: null },
  { config: 'gsd', pipeline: 'gsd', tests: null },
  { config: 'baseline', pipeline: 'baseline', tests: null },
]

/** Write `tests: <value>` into the feature's MANIFEST.md in the copy (replacing one there) and commit it. */
export function presetTests(copy, feature, tests) {
  const file = join(copy, 'docs', 'features', feature, 'MANIFEST.md')
  if (!tests || !existsSync(file)) return false
  const text = readFileSync(file, 'utf8')
  const line = `tests: ${tests}`
  const next = /^tests:.*$/m.test(text) ? text.replace(/^tests:.*$/m, line) : `${text.replace(/\n*$/, '\n')}${line}\n`
  if (next === text) return false
  writeFileSync(file, next)
  try {
    git(copy, 'add', '--', file)
    git(copy, 'commit', '-qm', `bench(${feature}): test plan ${tests}`, '--', file)
  } catch {}
  return true
}

/**
 * The claude flags every session of a pipeline gets: permissions, the plugin under test, the settings,
 * and no MCP servers — the owner's connectors loaded 214 tools (14 servers) into every session, ~33k
 * tokens of first-turn cache write that measure the machine, not the pipeline. The fixtures use none.
 * The fleet's own sessions get the same flags through the copy's `agent_walk.claude_args`.
 */
export function flagsFor(pipeline, copy) {
  const flags = ['--permission-mode', 'bypassPermissions', '--strict-mcp-config', '--settings', join(copy, '.claude', 'bench-settings.json')]
  if (pipeline === 'builder') flags.push('--plugin-dir', BUILDER)
  if (pipeline === 'superpowers') {
    const sp = superpowersDir()
    if (sp) flags.push('--plugin-dir', sp)
  }
  return flags
}

export const runId = (feature, now = new Date()) => `${now.toISOString().slice(0, 10)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}-${feature}`

// ---- running one config ----------------------------------------------------------------------------

const FLEET = process.env.BENCH_FLEET || join(BUILDER, 'scripts', 'fleet.mjs')

/** The feature folder builder's spec session left, or null (xs/sm: built in chat; or nothing). */
export function featureOf(copy) {
  const reg = join(copy, 'docs', 'features')
  if (!existsSync(reg)) return null
  return readdirSync(reg).find((n) => !n.startsWith('_') && existsSync(join(reg, n, 'MANIFEST.md'))) ?? null
}

/** The first <copy>/.builder/<name>/ holding a brainstorm.md → { feature, header }, or null. */
export function brainstormOf(copy) {
  const base = join(copy, '.builder')
  if (!existsSync(base)) return null
  for (const n of readdirSync(base).sort()) {
    if (n.startsWith('.') || ['fleet', 'verify', 'bench'].includes(n)) continue
    const f = join(base, n, 'brainstorm.md')
    if (!existsSync(f)) continue
    let header = null
    try {
      header = readBrainstormHeader(f)
    } catch {}
    return { feature: n, header }
  }
  return null
}

const pidAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}
/** True when a fleet running in the copy holds .builder/fleet/lock with a live pid. */
export function fleetLive(copy) {
  try {
    const pid = Number(readFileSync(join(copy, '.builder', 'fleet', 'lock'), 'utf8'))
    return Number.isInteger(pid) && pid > 0 && pidAlive(pid)
  } catch {
    return false
  }
}
/** True when the copy's fleet has a record of the feature (an archive row, or a fleet.json entry). */
export function hasFleetRecord(copy, feature) {
  const dir = join(copy, '.builder', 'fleet')
  try {
    if (readFileSync(join(dir, 'archive.jsonl'), 'utf8').split('\n').some((l) => { try { return JSON.parse(l).feature === feature } catch { return false } })) return true
  } catch {}
  try {
    return !!JSON.parse(readFileSync(join(dir, 'fleet.json'), 'utf8'))?.features?.[feature]
  } catch {
    return false
  }
}

/** The fleet engine on one feature; its stream logs become this config's sessions. */
export function runFleet({ copy, feature, outDir, env }) {
  const log = join(outDir, 'fleet.out')
  const r = spawnSync(process.execPath, [FLEET, feature, '--parallel', '1'], { cwd: copy, encoding: 'utf8', env: { ...process.env, ...env, CLAUDE_PROJECT_DIR: copy }, timeout: RUN_TIMEOUT_MS * 3, maxBuffer: 64 * 1024 * 1024 })
  writeFileSync(log, `${r.stdout ?? ''}\n${r.stderr ?? ''}`)
  return fleetRecord({ copy, feature, outDir, r })
}

/** The sessions and status of a fleet that has finished in the copy; `r` is its exit info ({ status, error? }). */
export function fleetRecord({ copy, feature, outDir, r }) {
  const fleetDir = join(copy, '.builder', 'fleet')
  const readJson = (f) => {
    try {
      return JSON.parse(readFileSync(f, 'utf8'))
    } catch {
      return null
    }
  }
  const rows = existsSync(join(fleetDir, 'archive.jsonl')) ? readFileSync(join(fleetDir, 'archive.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) : []
  const archived = rows.filter((x) => x.feature === feature).at(-1) ?? null
  const entry = readJson(join(fleetDir, 'fleet.json'))?.features?.[feature] ?? null
  const timing = archived?.timing ?? entry?.timing ?? []
  // a landed feature's logs are moved to logs/_archive/<feature>/; a parked or failed one's stay in logs/
  const byName = new Map()
  for (const dir of [join(fleetDir, 'logs'), join(fleetDir, 'logs', '_archive', feature)]) {
    if (!existsSync(dir)) continue
    for (const n of readdirSync(dir)) if (n.startsWith(`${feature}-`) && n.endsWith('.jsonl') && !byName.has(n)) byName.set(n, join(dir, n))
  }
  const sessions = [...byName.keys()].sort().map((n) => {
    const nn = n.slice(feature.length + 1, -6)
    const file = join(outDir, `session-fleet-${n}`)
    cpSync(byName.get(n), file)
    const prompt = `/builder:resume --path docs/features/${feature} --agent-walk`
    const rec = sessionRecord({ name: `fleet ${nn}`, lane: null, prompt, file, copy })
    rec.lane = timing.find((t) => t.n === Number(nn))?.lane ?? (rec.steps.some((x) => /walk|signoff/.test(x.name)) ? 'walk' : rec.steps.some((x) => /verify|ship/.test(x.name)) ? 'ship' : 'build')
    return rec
  })
  let status
  if (r.error?.code === 'ENOBUFS') status = 'failed: fleet output exceeded the buffer'
  else if (r.error?.code === 'ETIMEDOUT') status = 'timed out'
  else if (r.error) status = `failed: fleet could not start: ${r.error.message}`
  else if (r.status === null) status = 'timed out'
  else if (entry?.status === 'parked') status = `parked: ${entry.reason}`
  else if (entry?.status === 'failed') status = `failed: ${entry.reason}`
  else if (r.status === undefined) {
    // no real exit code (a fleet a session launched): only a record of landing counts as done
    if (entry?.status === 'done' || (!entry && archived)) status = 'done'
    else if (entry) status = `failed: fleet stopped (${entry.status})`
    else status = 'failed: fleet left no record'
  } else if (!entry && archived) status = 'done'
  else status = r.status === 0 ? 'done' : `failed: fleet exit ${r.status}`
  return { sessions, status }
}

export function installGsd(copy) {
  const r = spawnSync('sh', ['-c', GSD_INSTALL], { cwd: copy, encoding: 'utf8', timeout: 10 * 60 * 1000 })
  if (r.status !== 0) return { ok: false, version: null, reason: `gsd install failed: ${(r.stderr || r.stdout || `exit ${r.status}`).trim().split('\n').pop()}` }
  return { ok: true, version: /(\d+\.\d+\.\d+)/.exec(`${r.stdout}\n${r.stderr}`)?.[1] ?? null, reason: null }
}

/** The fixture a feature runs on: features/<f>/feature.json `{ "fixture": "<name>" }`, absent → `notes`. */
/** `in-chat` when the feature is sized to be built in the chat (feature.json `expect`), else null. */
export function expectOf(featureDir) {
  try {
    return JSON.parse(readFileSync(join(featureDir, 'feature.json'), 'utf8')).expect === 'in-chat' ? 'in-chat' : null
  } catch {
    return null
  }
}

export function fixtureOf(featureDir) {
  const file = join(featureDir, 'feature.json')
  if (!existsSync(file)) return 'notes'
  let fixture
  try {
    fixture = JSON.parse(readFileSync(file, 'utf8')).fixture
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${e.message}`)
  }
  if (fixture == null) return 'notes'
  if (typeof fixture !== 'string' || !fixture || fixture !== basename(fixture) || fixture.startsWith('.')) throw new Error(`${file}: fixture must be a plain directory name under bench/fixtures/`)
  return fixture
}

/** Every *.test.mjs in a fixture (its own suites), as paths relative to it. */
export function fixtureTests(fixture, rel = '') {
  const out = []
  for (const d of readdirSync(join(fixture, rel), { withFileTypes: true })) {
    if (d.name === 'node_modules' || d.name === '.git' || d.name.startsWith('.')) continue
    const p = rel ? join(rel, d.name) : d.name
    if (d.isDirectory()) out.push(...fixtureTests(fixture, p))
    else if (d.name.endsWith('.test.mjs')) out.push(p)
  }
  return out.sort()
}

/**
 * After the run: main checked out, the fixture's own tests (the pristine copies) and the hidden
 * acceptance tests (at <copy>/test/accept.test.mjs), both TAP. SLOW_TESTS_MS=0: a fixture's
 * deliberate per-file delay is for the pipeline's gates, not for scoring.
 */
export function score(copy, feature, fixture) {
  try {
    git(copy, 'checkout', '-q', 'main')
  } catch {}
  const env = { ...process.env, SLOW_TESTS_MS: '0' }
  delete env.NODE_TEST_CONTEXT // set when bench itself runs under `node --test`; it makes a nested run report as a child instead of printing TAP
  const tap = (files) => {
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: copy, encoding: 'utf8', env, timeout: 5 * 60 * 1000 })
    return parseTap(`${r.stdout}\n${r.stderr}`)
  }
  // the agent may have edited the fixture's tests: score the pristine ones, beside the originals so their relative imports resolve
  const pristine = fixtureTests(fixture).map((f) => {
    const dest = join(dirname(f), `.bench-fixture-${basename(f)}`)
    mkdirSync(join(copy, dirname(f)), { recursive: true })
    cpSync(join(fixture, f), join(copy, dest))
    return dest
  })
  const fixtureScore = tap(pristine)
  for (const f of pristine) rmSync(join(copy, f), { force: true })
  const testDir = join(copy, 'test')
  const madeTestDir = !existsSync(testDir)
  mkdirSync(testDir, { recursive: true })
  cpSync(join(FEATURES, feature, 'accept.test.mjs'), join(testDir, 'accept.test.mjs'))
  const accept = tap([join('test', 'accept.test.mjs')])
  if (madeTestDir) rmSync(testDir, { recursive: true, force: true })
  else rmSync(join(testDir, 'accept.test.mjs'), { force: true })
  return { accept, fixture: fixtureScore }
}

const writeJson = (p, o) => {
  writeFileSync(`${p}.tmp`, JSON.stringify(o, null, 2) + '\n')
  renameSync(`${p}.tmp`, p)
}

/** True when a phase's VERIFICATION.md in the copy holds a `status: passed` line. */
export function gsdVerified(copy) {
  const base = join(copy, '.planning', 'phases')
  try {
    for (const d of readdirSync(base, { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      for (const n of readdirSync(join(base, d.name))) {
        if (n.endsWith('VERIFICATION.md') && /^status:\s*passed\b/m.test(readFileSync(join(base, d.name, n), 'utf8'))) return true
      }
    }
  } catch {}
  return false
}

export async function runConfig(plan, m, rep, data, outRoot) {
  const label = plan.repeat > 1 ? `${m.config}-${rep}` : m.config
  const copy = join(TMP, plan.id, label)
  const outDir = join(outRoot, label)
  mkdirSync(outDir, { recursive: true })
  const flags = flagsFor(m.pipeline, copy)
  prepareCopy({ fixture: join(FIXTURES, plan.fixture), dest: copy, claudeArgs: [...flags, ...(plan.model ? ['--model', plan.model] : [])].join(' ') })
  if (m.pipeline === 'gsd') writeFileSync(join(copy, 'REQUEST.md'), plan.request + '\n')
  const run = { config: m.config, pipeline: m.pipeline, tests: m.tests, rep, status: 'done', path: 'pipeline', startedAt: Date.now(), endedAt: null, ms: 0, installMs: 0, sessions: [], totals: null, score: null, copy, gitLog: [] }
  const progress = (session) => writeJson(join(outRoot, 'progress.json'), { config: m.config, rep, session, startedAt: Date.now() })
  if (m.pipeline === 'gsd') {
    progress('install gsd')
    const t0 = Date.now()
    const g = installGsd(copy)
    run.installMs = Date.now() - t0
    run.startedAt = Date.now()
    data.versions.gsd ??= g.version
    if (!g.ok) run.status = `not run: ${g.reason}`
  }
  if (m.pipeline === 'superpowers' && !superpowersDir()) run.status = 'not run: superpowers is not in the plugin cache'
  const sessions = sessionsFor(m, copy, plan.request)
  const hasManifest = (f) => existsSync(join(copy, 'docs', 'features', f, 'MANIFEST.md'))
  const pollMs = Number(process.env.BENCH_FLEET_POLL_MS) || 5000
  let n = 0
  let skipToFleet = false
  let feature = null
  let lastSession = null
  // wait for a fleet running in the copy (launched by a session), then take its record
  const adoptFleet = async (by) => {
    if (fleetLive(copy)) {
      progress(`fleet (launched by ${by})`)
      const deadline = Date.now() + RUN_TIMEOUT_MS * 3
      while (fleetLive(copy) && Date.now() < deadline) await new Promise((res) => setTimeout(res, pollMs))
      if (fleetLive(copy)) {
        run.status = 'timed out'
        return
      }
    }
    const f = fleetRecord({ copy, feature, outDir, r: {} })
    run.sessions.push(...f.sessions)
    run.status = f.status
    run.fleetLaunchedBy = by
  }
  for (const s of sessions) {
    if (run.status !== 'done') break
    if (skipToFleet && !s.fleet) continue
    n++
    progress(s.name)
    if (s.fleet) {
      feature ??= brainstormOf(copy)?.feature ?? featureOf(copy)
      if (feature && fleetLive(copy)) {
        // the session launched the fleet and left before its lock/record landed: wait, never start a second
        await adoptFleet(lastSession)
        break
      }
      if (!feature || !hasManifest(feature)) {
        run.status = 'failed: spec left no manifest'
        break
      }
      presetTests(copy, feature, m.tests)
      const f = runFleet({ copy, feature, outDir, env: {} })
      run.sessions.push(...f.sessions)
      run.status = f.status
      continue
    }
    const file = join(outDir, `session-${String(n).padStart(2, '0')}-${s.name}.jsonl`)
    const r = await runSession({ copy, name: s.name, prompt: s.prompt, outFile: file, claudeArgs: s.flags, systemPrompt: s.system, model: plan.model })
    run.sessions.push(sessionRecord({ name: s.name, lane: null, prompt: s.prompt, file, copy }))
    lastSession = s.name
    const ok = r.exit === 0
    if (m.pipeline === 'builder') {
      const rec = brainstormOf(copy)
      if (!rec) {
        if (ok) run.status = 'failed: brainstorm left no record'
      } else {
        feature = rec.feature
        const handedOffInChat = rec.header?.status === 'handed-off' && !hasManifest(feature) && !existsSync(join(copy, 'docs', 'features', '_archive', feature)) && !hasFleetRecord(copy, feature)
        if (ok && ((rec.header?.status === 'sized' && (rec.header.size === 'xs' || rec.header.size === 'sm')) || handedOffInChat)) {
          // a feature meant for the small path (feature.json `expect: in-chat`) is not flagged for it
          run.path = plan.expect === 'in-chat' ? 'small-path' : 'in-chat'
          break
        }
        // a fleet the session launched is taken whatever way the session ended
        if (fleetLive(copy) || hasFleetRecord(copy, feature)) {
          await adoptFleet(s.name)
          if (r.exit === null && run.status !== 'timed out') run.sessionTimedOut = s.name
          break
        }
        if (ok && hasManifest(feature)) skipToFleet = true
        else if (ok && s.name === 'spec') run.status = 'failed: spec left no manifest'
      }
    }
    if (run.status === 'done') {
      if (r.exit === null) run.status = 'timed out'
      else if (!ok) run.status = `failed: session ${s.name} exit ${r.exit}`
    }
    // GSD's --auto may run the whole pipeline in one session: once the phase is verified the rest is noise
    if (m.pipeline === 'gsd' && gsdVerified(copy)) {
      run.stoppedEarly = `phase verified after ${s.name}`
      break
    }
  }
  if (!run.status.startsWith('not run')) {
    run.score = score(copy, plan.feature, join(FIXTURES, plan.fixture))
    try {
      run.gitLog = git(copy, 'log', '--oneline', 'main').split('\n')
    } catch {}
  }
  run.endedAt = Date.now()
  run.ms = run.endedAt - run.startedAt
  run.totals = runTotals(run.sessions)
  return run
}

/**
 * A builder checkout as a run records it: `<plugin.json version>+<short sha>`, `-dirty` when its
 * tracked files differ from that commit — unreleased work on a branch never reads as the last
 * release. Outside git, the version alone; with no plugin.json, null.
 */
export function builderLabel(dir) {
  let version
  try {
    version = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8')).version ?? null
  } catch {
    return null
  }
  let sha, changes
  try {
    // the checkout itself, never a repo it happens to sit inside
    if (realpathSync(git(dir, 'rev-parse', '--show-toplevel')) !== realpathSync(dir)) return version
    sha = git(dir, 'rev-parse', '--verify', 'HEAD')
    changes = git(dir, 'status', '--porcelain', '--untracked-files=no')
  } catch {
    return version
  }
  return `${version}+${sha.slice(0, 7)}${changes ? '-dirty' : ''}`
}

function versions() {
  const sp = superpowersDir()
  return { builder: builderLabel(BUILDER), superpowers: sp ? basename(sp) : null, gsd: null }
}

/**
 * Append history rows to `file` (bench/results/history.jsonl): only the rows it does not already hold (historyKey),
 * oldest first, after every line already there — a line is never rewritten or reordered. No file: nothing. → rows appended
 */
export function appendHistory(file, rows) {
  if (!file || !rows?.length) return 0
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const held = new Set(parseHistory(text).map(historyKey))
  const fresh = []
  for (const r of [...rows].sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')))) {
    if (held.has(historyKey(r))) continue
    held.add(historyKey(r))
    fresh.push(r)
  }
  if (!fresh.length) return 0
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${fresh.map((r) => JSON.stringify(r)).join('\n')}\n`)
  return fresh.length
}

/** A fixture feature's size from its feature.json, or null. */
const featureSize = (feature) => {
  try {
    return JSON.parse(readFileSync(join(FEATURES, feature, 'feature.json'), 'utf8')).size ?? null
  } catch {
    return null
  }
}

export async function runAll(plan) {
  const outRoot = join(RESULTS, plan.id)
  mkdirSync(outRoot, { recursive: true })
  const data = { runId: plan.id, feature: plan.feature, fixture: plan.fixture, model: plan.model, effort: process.env.BUILDER_EFFORT || null, startedAt: Date.now(), endedAt: null, versions: versions(), runs: [] }
  const save = () => {
    writeJson(join(outRoot, 'runs.json'), data)
    writeFileSync(join(outRoot, 'REPORT.md'), renderReport({ ...data, budgets: budgetsFor(data.feature) }))
  }
  save()
  for (let rep = 1; rep <= plan.repeat; rep++) {
    for (const m of plan.configs) {
      console.log(`▶ ${m.config}${plan.repeat > 1 ? ` rep ${rep}` : ''}`)
      const t0 = Date.now()
      try {
        data.runs.push(await runConfig(plan, m, rep, data, outRoot))
      } catch (err) {
        data.runs.push({ config: m.config, pipeline: m.pipeline, tests: m.tests, rep, status: `crashed: ${String(err?.message ?? err).split('\n')[0]}`, path: 'pipeline', startedAt: t0, endedAt: Date.now(), ms: Date.now() - t0, sessions: [], totals: runTotals([]), score: null, copy: null, gitLog: [] })
      }
      data.endedAt = Date.now()
      save()
      console.log(`  ${data.runs.at(-1).status} in ${Math.round(data.runs.at(-1).ms / 1000)}s`)
    }
  }
  rmSync(join(outRoot, 'progress.json'), { force: true })
  // one history row per config; BENCH_CONTROL=1 is the suite running a control
  appendHistory(HISTORY, historyRowsFromRuns(data, { size: featureSize(data.feature), control: process.env.BENCH_CONTROL === '1' }))
  console.log(`\n${renderStatusTable(data, null)}\nreport: ${join(outRoot, 'REPORT.md')}`)
}

// ---- CLI -----------------------------------------------------------------------------------------

const argv = process.argv.slice(2)
const flag = (f) => argv.includes(f)
const opt = (f) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : null)
const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd()
const RESULTS = resultsDir(ROOT)
/** The history a fixture run appends to: $BENCH_HISTORY, else bench/results/history.jsonl in the builder repo, else none — a run in another repo is not builder's history. */
const HISTORY = process.env.BENCH_HISTORY || (RESULTS === join(ROOT, 'bench', 'results') ? join(RESULTS, 'history.jsonl') : null)
const FEATURES = join(BUILDER, 'bench', 'features')
const FIXTURES = join(BUILDER, 'bench', 'fixtures')
/** A feature's turn budgets per config (bench/budgets.json), or none. */
const budgetsFor = (feature) => { try { return JSON.parse(readFileSync(join(BUILDER, 'bench', 'budgets.json'), 'utf8'))[feature] ?? {} } catch { return {} } }

function planRun() {
  const feature = argv[1]
  if (!feature || feature.startsWith('--')) die('usage: bench.mjs run <feature> [--only a,b] [--repeat N] [--model m] [--dry-run] [--detach]')
  if (feature !== basename(feature) || feature.startsWith('.')) die('feature must be a plain directory name')
  if (!existsSync(join(FEATURES, feature, 'request.md'))) die(`no feature '${feature}' — bench/features/ has: ${readdirSync(FEATURES).join(', ') || 'nothing'}`)
  const only = opt('--only')?.split(',').map((s) => s.trim()).filter(Boolean) ?? null
  for (const c of only ?? []) if (!MATRIX.some((m) => m.config === c)) die(`unknown config '${c}' — one of ${MATRIX.map((m) => m.config).join(', ')}`)
  const repeat = Math.max(1, Number(opt('--repeat')) || 1)
  const model = opt('--model')
  const request = readFileSync(join(FEATURES, feature, 'request.md'), 'utf8').trim()
  let fixture
  try {
    fixture = fixtureOf(join(FEATURES, feature))
  } catch (e) {
    die(e.message)
  }
  if (!existsSync(join(FIXTURES, fixture, '.claude', 'builder.md'))) die(`feature '${feature}' names fixture '${fixture}' — bench/fixtures/ has: ${readdirSync(FIXTURES).join(', ') || 'nothing'}`)
  try {
    effortFor({ kind: 'implementer' }) // a bad BUILDER_EFFORT fails here, not at the first dispatch of a paid run
  } catch (e) {
    die(e.message)
  }
  const configs = MATRIX.filter((m) => !only || only.includes(m.config))
  return { feature, fixture, request, configs, repeat, model, expect: expectOf(join(FEATURES, feature)), id: process.env.BENCH_RUN_ID ?? runId(feature) }
}

/** The sessions a config would run in a copy, with the flags and the owner prompt each gets. */
export function sessionsFor(m, copy, request) {
  const flags = flagsFor(m.pipeline, copy)
  return DRIVERS[m.pipeline]({ copy, request, tests: m.tests }).map((s) => ({ ...s, flags, system: s.system ? `${OWNER_PROMPT}\n\n${s.system}` : OWNER_PROMPT }))
}

function dryRun(plan) {
  const dest = join(TMP, plan.id, '_dry')
  const m0 = plan.configs[0]
  prepareCopy({ fixture: join(FIXTURES, plan.fixture), dest, claudeArgs: flagsFor('builder', dest).join(' ') })
  console.log(`benchmark ${plan.id} — feature ${plan.feature} on fixture ${plan.fixture}, ${plan.configs.length} config(s) × ${plan.repeat} rep(s)${plan.model ? `, model ${plan.model}` : ''}`)
  console.log(`copies under ${join(TMP, plan.id)}; results in ${join(RESULTS, plan.id)}`)
  console.log('')
  for (const m of plan.configs) {
    const sessions = sessionsFor(m, dest, plan.request)
    console.log(`${m.config}: ${sessions.length} session${sessions.length === 1 ? '' : 's'}  (claude ${sessions[0].flags.join(' ')})`)
    for (const s of sessions) console.log(`  ${s.name}: ${s.fleet ? `node ${process.env.BENCH_FLEET || join(BUILDER, 'scripts', 'fleet.mjs')} <feature> --parallel 1` : s.prompt.split('\n')[0].slice(0, 110)}${m.pipeline === 'builder' ? `   [${m.tests ? `tests: ${m.tests}` : 'the recommended test plan'}]` : ''}`)
  }
  console.log('')
  for (const pipeline of [...new Set(plan.configs.map((m) => m.pipeline))]) {
    const r = spawnSync(CLAUDE, ['-p', 'reply with the single word ok', '--max-turns', '1', '--output-format', 'stream-json', '--verbose', ...flagsFor(pipeline, dest)], { cwd: dest, encoding: 'utf8', timeout: 120000 })
    try {
      if (r.status !== 0) throw new Error((r.stderr || '').trim().split('\n').pop() || `exit ${r.status}`)
      const init = (r.stdout || '').split('\n').find((l) => l.includes('"subtype":"init"'))
      if (!init) throw new Error('no init event')
      const loaded = (JSON.parse(init).plugins ?? []).filter((x) => x.path !== 'builtin')
      console.log(`plugins a ${pipeline} session loads:${loaded.length ? '' : ' (none)'}`)
      for (const x of loaded) console.log(`  ${x.name} ${x.version} (${x.path})`)
    } catch (e) {
      console.log(`could not probe ${pipeline}'s plugins (${e.message})`)
    }
  }
  console.log(`gsd install: ${GSD_INSTALL}`)
}

// ---- the lock, status, report, clean, detach ------------------------------------------------------

const LOCK = join(RESULTS, 'lock')
const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}
/** { pid, runId } of a live benchmark, 'dead' with the stale lock's runId, or null. */
function lockState() {
  let l
  try {
    l = JSON.parse(readFileSync(LOCK, 'utf8'))
  } catch {
    return null
  }
  return Number.isInteger(l.pid) && alive(l.pid) ? { live: true, ...l } : { live: false, ...l }
}
/** Take the lock atomically (wx). A dead holder's lock is cleared; a live other holder is a refusal. */
function acquireLock(pid, runId) {
  const held = lockState()
  if (held && !held.live) rmSync(LOCK, { force: true })
  try {
    writeFileSync(LOCK, JSON.stringify({ pid, runId }), { flag: 'wx' })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    const l = lockState()
    if (l?.pid === pid || l?.pid === process.pid) return // the lock is already ours (the detach parent wrote it for this child)
    die(`a benchmark is running (pid ${l?.pid}, ${l?.runId}) — /builder:benchmark --status`)
  }
}
const latestRun = () => (existsSync(RESULTS) ? readdirSync(RESULTS).filter((n) => existsSync(join(RESULTS, n, 'runs.json'))).sort().at(-1) ?? null : null)
const readRun = (id) => JSON.parse(readFileSync(join(RESULTS, id, 'runs.json'), 'utf8'))

function status() {
  const lock = lockState()
  const id = lock?.runId && existsSync(join(RESULTS, lock.runId, 'runs.json')) ? lock.runId : latestRun()
  if (!id) return console.log('no benchmark has run here yet — /builder:benchmark starts one')
  const data = readRun(id)
  const pf = join(RESULTS, id, 'progress.json')
  const progress = existsSync(pf) ? JSON.parse(readFileSync(pf, 'utf8')) : null
  console.log(`# benchmark ${id} — ${data.feature}\n`)
  if (lock?.live) console.log(renderStatusTable(data, progress))
  else {
    console.log(renderStatusTable(data, null))
    if (lock && !lock.live && progress) console.log(`⚠ benchmark stopped mid-run (config ${progress.config}) — its process is gone; the finished configs are in the table. Re-run with --only for the rest.`)
  }
  console.log(`report: ${join(RESULTS, id, 'REPORT.md')}`)
}

// imported (by the tests) the file only exports; the CLI runs when it is the script
const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()
const cmd = isMain ? argv[0] : null
if (cmd === 'status') {
  status()
  process.exit(0)
}
if (cmd === 'report') {
  const id = argv[1]
  if (!id || id !== basename(id) || id.startsWith('.')) die(`run id must be a plain directory name: '${id ?? ''}'`)
  if (!existsSync(join(RESULTS, id, 'runs.json'))) die(`no run '${id ?? ''}' under ${RESULTS}`)
  const data = readRun(id)
  if (backfillSplits(data, join(RESULTS, id))) writeJson(join(RESULTS, id, 'runs.json'), data)
  writeFileSync(join(RESULTS, id, 'REPORT.md'), renderReport({ ...data, budgets: budgetsFor(data.feature) }))
  console.log(renderStatusTable(data, null))
  console.log(`report: ${join(RESULTS, id, 'REPORT.md')}`)
  process.exit(0)
}
if (cmd === 'clean') {
  const lock = lockState()
  if (lock?.live) die(`a benchmark is running (pid ${lock.pid}, ${lock.runId}) — not cleaning`)
  rmSync(TMP, { recursive: true, force: true })
  console.log(`removed ${TMP}`)
  process.exit(0)
}
if (cmd === 'run') {
  const plan = planRun()
  if (flag('--dry-run')) {
    dryRun(plan)
    process.exit(0)
  }
  const held = lockState()
  if (held?.live && held.pid !== process.pid) die(`a benchmark is running (pid ${held.pid}, ${held.runId}) — /builder:benchmark --status`)
  mkdirSync(RESULTS, { recursive: true })
  if (!resultsDir(ROOT).endsWith(join('bench', 'results'))) {
    const ignore = join(ROOT, '.builder', '.gitignore')
    if (!existsSync(ignore)) writeFileSync(ignore, '*\n')
  }
  if (flag('--detach')) {
    const outFd = openSync(join(RESULTS, 'bench.out'), 'a')
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...argv.filter((a) => a !== '--detach')], { cwd: process.cwd(), env: { ...process.env, BENCH_RUN_ID: plan.id }, detached: true, stdio: ['ignore', outFd, outFd] })
    child.unref()
    try {
      acquireLock(child.pid, plan.id)
    } catch (e) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {}
      throw e
    }
    console.log(`bench started detached (pid ${child.pid}) — output in ${join(RESULTS, 'bench.out')} · /builder:benchmark --status`)
    process.exit(0)
  }
  acquireLock(process.pid, plan.id)
  try {
    await runAll(plan)
  } finally {
    if (lockState()?.pid === process.pid) rmSync(LOCK, { force: true })
  }
  process.exit(0)
}
if (isMain) die('usage: bench.mjs run <feature> [--only a,b] [--repeat N] [--model m] [--dry-run] [--detach] | report <run-id> | status | clean')
