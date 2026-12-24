#!/usr/bin/env node
/**
 * bench-case — one archived case end to end: an already-merged feature's spec run again through the
 * fleet, in a scratch clone of its project at the feature's base commit, on the builder under test.
 * Design: docs/specs/2026-10-29-benchmark-suite-design.md.
 *
 *   node scripts/bench-case.mjs <case-id> --builder <checkout> --out <dir> [--clone-root <dir>] [--dry-run] [--replan]
 *
 * --replan starts the fleet before the plan (replanStart): the spec commits before the audit
 * (`prefix`), else every spec commit squashed with the reset that takes the plan and the go-ahead back out
 * into one commit on the base, "spec (re-plan from audited)" (`from-audited`); result.json's `replan` says which.
 *
 * Reads $BENCH_LOCAL/cases/<id>.json and $BENCH_LOCAL/projects/<project>.json. Writes <out>/result.json
 * and exits 0 whether the case landed or not; exits 2 on a refusal, the reasons on stderr. Every
 * refusal comes before the clone is made, and nothing ever writes into the project repo. The clone is
 * <clone-root>/clone, outside every repo (a repo's CLAUDE.md would load into every session); the
 * clone root defaults to $BENCH_TMP/<out's parent's name>/<out's name>.
 *
 * Setup, fleet and teardown run in the profile's `env`, never the shell's DATABASE_URL, DIRECT_URL,
 * TEST_DATABASE_URL, SUPABASE_DB_URL, REDIS_URL / _HOST / _PORT, MONGODB_URI, MONGO_URL, PG*, POSTGRES_*, MYSQL_* or DB_*. After the fleet — on every path — the profile's `teardown` runs in the clone
 * and whatever its `setup` started is stopped; the clone's .builder/ is saved to <out>/builder/ (saveEvidence), and once
 * result.json is written the clone is removed (BENCH_KEEP_CLONES=1 keeps it). The fleet runs with FLEET_KEEP_STREAMS=1 and
 * FLEET_KEEP_WORKSPACES=1, so its transcripts and each landed feature's workspace are there to save.
 * SIGTERM stops the case: the fleet and every group it records, the setup's group, then the teardown,
 * and result.json says `failed: stopped`.
 *
 * Env: BENCH_LOCAL (<builder>/bench/local), BENCH_TMP ($TMPDIR/bench-suite), BENCH_FLEET (the fleet script — tests point it at a stub),
 * BENCH_CASE_FLEET_TIMEOUT_MS (24h, the fleet's whole run; the suite passes 3× the estimate), BENCH_SETUP_TIMEOUT_MS (20 min, the
 * profile's setup and teardown), BENCH_CASE_KILL_GRACE_MS (10s, SIGTERM to SIGKILL on a timeout or a stop),
 * BENCH_MIN_FREE_GB (20, the free disk preflight asks for — under the clone root and in the Postgres's Docker container),
 * BENCH_PREFLIGHT (0 skips preflight — tests only), BENCH_EVIDENCE_CAP_BYTES (50 MB, the largest file saveEvidence copies), BENCH_EVIDENCE_JSONL_CAP_BYTES (500 MB, the
 * same for a .jsonl transcript), BENCH_EVIDENCE_TOTAL_CAP_BYTES (2 GB, all of it), BENCH_KEEP_CLONES, BENCH_INSTALLED_PLUGINS (as bench.mjs).
 */
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, copyFileSync, openSync, closeSync, realpathSync, rmSync, rmdirSync, readdirSync, statSync, lstatSync, statfsSync } from 'node:fs'
import { join, dirname, resolve, relative, isAbsolute, basename, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { applyProfile, safetyRefusals, textRefusals, portsNamed, measureFromRow, estimateFromRow, profileEnv, caseEnv, envLines, walkClaudeArgs, applyReplacements, ownClaudeArgs, bodyWarnings, frontMatterText, mcpConfigs, mcpScanText, agentWalkValue } from './bench-suite-core.mjs'
import { featureRange } from './bench-replay-core.mjs'
import { landedRow } from './fleet-core.mjs'
import { reapStrays } from './verify/run.mjs'
import { parseManifest, isSet } from './manifest.mjs'
import { setManifestKeys } from './feature-core.mjs'
import { stripPlan } from './condense.mjs'
import { BUILDER, disabledPlugins, fleetRecord, builderLabel } from './bench.mjs'

const FLEET_TIMEOUT_MS = Number(process.env.BENCH_CASE_FLEET_TIMEOUT_MS) || 24 * 60 * 60 * 1000
const SETUP_TIMEOUT_MS = Number(process.env.BENCH_SETUP_TIMEOUT_MS) || 20 * 60 * 1000
const KILL_GRACE_MS = Number(process.env.BENCH_CASE_KILL_GRACE_MS) || 10 * 1000
const MB = 1024 * 1024
const envBytes = (k, d) => Number(process.env[k]) || d
const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const git = (cwd, ...a) => sh('git', ['-c', 'user.name=bench', '-c', 'user.email=bench@localhost', ...a], cwd)
const tryGit = (cwd, ...a) => {
  try {
    return git(cwd, ...a)
  } catch {
    return null
  }
}
/** A git failure's own words: its stderr's first line, else the message's. */
const why = (e) => String(e?.stderr || e?.message || e).trim().split('\n')[0].replace(/^fatal:\s*/, '')
const lineCount = (s) => (s ? s.replace(/\n$/, '').split('\n').length : 0)
const readJson = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'))
  } catch {
    return null
  }
}

/** A path with symlinks resolved, though it may not exist yet (its nearest existing ancestor is resolved). */
function real(p) {
  const abs = resolve(p)
  let head = abs
  const tail = []
  while (!existsSync(head) && dirname(head) !== head) {
    tail.unshift(head.slice(dirname(head).length).replace(/^[/\\]/, ''))
    head = dirname(head)
  }
  return join(realpathSync.native(head), ...tail)
}
const within = (child, parent) => child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep)
/** The root clones go under: $BENCH_TMP, else $TMPDIR/bench-suite — outside every repo. */
export const benchTmp = () => process.env.BENCH_TMP || join(tmpdir(), 'bench-suite')

const GB = 1024 ** 3
/** Free bytes on the filesystem holding `path` (its nearest existing ancestor). */
const freeBytesAt = (path) => {
  let p = path
  while (!existsSync(p) && dirname(p) !== p) p = dirname(p)
  const s = statfsSync(p)
  return s.bavail * s.bsize
}
const execOut = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 20000 })
/** Where the env's Postgres is: PGHOST/PGPORT, else the first postgres URL among its values; null when it names none. */
const pgOf = (env) => {
  if (env.PGHOST || env.PGPORT) return { host: env.PGHOST || 'localhost', port: env.PGPORT || '5432' }
  for (const v of Object.values(env)) {
    if (!/^postgres(?:ql)?:\/\//.test(String(v))) continue
    try {
      const u = new URL(v)
      return { host: u.hostname || 'localhost', port: u.port || '5432' }
    } catch {}
  }
  return null
}

/**
 * Is this machine fit to run a case? → the reasons it is not ([] when it is). Checked before a case
 * clones anything, and again by its dry run, so a suite never starts — or a later case never begins —
 * on an environment that would only park or crash it hours in (seen: the bench Postgres's Docker disk
 * filled mid-suite, every case on it parked or timed out).
 *   - free disk under the clone root ≥ minFreeGb (BENCH_MIN_FREE_GB, default 20)
 *   - the Postgres the profile's env names accepts connections (pg_isready)
 *   - the Docker container publishing that port, if one does, has ≥ minFreeGb free for its data
 * A tool that is not installed (pg_isready, docker) skips its check rather than refusing.
 */
export function preflight(env, { cloneRoot = benchTmp(), minFreeGb = Number(process.env.BENCH_MIN_FREE_GB) || 20, freeBytes = freeBytesAt, exec = execOut, enabled = process.env.BENCH_PREFLIGHT !== '0' } = {}) {
  const out = []
  if (!enabled) return out
  const ran = (r) => r && !r.error && r.status !== null
  const free = Math.floor(freeBytes(cloneRoot) / GB)
  if (free < minFreeGb) out.push(`only ${free}GB free under ${cloneRoot} (BENCH_MIN_FREE_GB ${minFreeGb}) — clones, node_modules and test databases need room; free some space`)
  const pg = pgOf(env)
  if (!pg) return out
  const ready = exec('pg_isready', ['-h', pg.host, '-p', pg.port, '-t', '10'])
  // the container publishing the port, running or not — its name and state
  const ps = exec('docker', ['ps', '-a', '--filter', `publish=${pg.port}`, '--format', '{{.Names}}\t{{.Status}}'])
  const [name, state = ''] = ran(ps) && ps.status === 0 ? String(ps.stdout).trim().split('\n')[0].split('\t') : []
  if (ran(ready) && ready.status !== 0) {
    const stopped = name && !/^Up\b/.test(state) && state ? ` — its container ${name} is ${state} — docker start ${name}` : ''
    out.push(`Postgres at ${pg.host}:${pg.port} is not accepting connections (pg_isready: ${String(ready.stdout || ready.stderr).trim() || `exit ${ready.status}`})${stopped}`)
    return out
  }
  if (!name || (state && !/^Up\b/.test(state))) return out
  const df = exec('docker', ['exec', name, 'df', '-Pk', '/var/lib/postgresql/data'])
  const kb = ran(df) && df.status === 0 ? Number(String(df.stdout).trim().split('\n').at(-1).split(/\s+/)[3]) : NaN
  if (Number.isFinite(kb) && Math.floor(kb / 1024 / 1024) < minFreeGb) out.push(`the Docker container ${name} serving Postgres :${pg.port} has only ${Math.floor(kb / 1024 / 1024)}GB free (BENCH_MIN_FREE_GB ${minFreeGb}) — Postgres crashes when it fills; raise Docker Desktop's disk limit (Settings → Resources) or free space (docker builder prune, unused volumes)`)
  return out
}
/** The git work tree a path (which may not exist yet) would be inside, or null. */
function gitTop(p) {
  let head = p
  while (!existsSync(head) && dirname(head) !== head) head = dirname(head)
  return tryGit(head, 'rev-parse', '--show-toplevel')
}

/** The TCP ports listening now; no lsof or no output is []. */
export function listeningPorts() {
  const r = spawnSync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8' })
  if (r.error || !r.stdout) return []
  return [...new Set([...r.stdout.matchAll(/:(\d+) \(LISTEN\)/g)].map((m) => Number(m[1])))]
}

/** A process's group id, or null when ps can't say. */
const pgidOf = (pid) => {
  const r = spawnSync('ps', ['-o', 'pgid=', '-p', String(pid)], { encoding: 'utf8' })
  const n = Number(r.stdout?.trim())
  return Number.isInteger(n) && n > 0 ? n : null
}
let protectedGroups = null
/**
 * True when a process group may be signalled: an integer above 1 (kill(-1) signals every process the
 * user owns), and neither this process's own group nor its parent's. When ps can't tell those groups,
 * nothing may be.
 */
export function killableGroup(pgid) {
  if (!Number.isInteger(pgid) || pgid <= 1) return false
  protectedGroups ??= [pgidOf(process.pid), pgidOf(process.ppid)]
  if (protectedGroups.some((g) => g == null)) return false
  return !protectedGroups.includes(pgid)
}
const killGroup = (pgid, sig) => {
  if (!killableGroup(pgid)) return
  try {
    process.kill(-pgid, sig)
  } catch {}
}
/** True while a process group still has a member. */
const groupAlive = (pgid) => {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}
/**
 * True when a recorded group still belongs to this case: a member's command line or cwd is inside the
 * clone or the fleet's worktrees (<clone>.fleet). A group that has died may have had its id reused hours
 * later — by another lane's fleet, by the human's dev server — and must never be signalled on a record alone.
 */
export function groupOwnedBy(pgid, clone) {
  if (!clone) return false
  const roots = [clone, `${clone}.fleet`]
  const inside = (s) => roots.some((r) => s === r || s.includes(`${r}/`) || s.endsWith(r) || s.includes(`${r} `))
  const rows = (spawnSync('ps', ['-A', '-o', 'pid=,pgid=,command='], { encoding: 'utf8' }).stdout ?? '').split('\n')
  for (const row of rows) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(row)
    if (!m || Number(m[2]) !== pgid) continue
    if (inside(m[3])) return true
    const cwd = (spawnSync('lsof', ['-a', '-d', 'cwd', '-p', m[1], '-Fn'], { encoding: 'utf8' }).stdout ?? '').split('\n').find((l) => l.startsWith('n'))?.slice(1)
    if (cwd && roots.some((r) => within(cwd, r))) return true
  }
  return false
}
/** A recorded group signalled only when killableGroup allows it and it still belongs to the clone; otherwise why not is logged. */
function killOwnedGroup(pgid, sig, clone) {
  if (!killableGroup(pgid) || !groupAlive(pgid)) return false
  if (!groupOwnedBy(pgid, clone)) {
    console.error(`not signalling process group ${pgid}: no member runs in the clone ${clone} — its id may have been reused`)
    return false
  }
  killGroup(pgid, sig)
  return true
}
/** A recorded group (never one this case spawned and still holds) stopped: SIGTERM, then SIGKILL once the grace period passes with any member left — each only while it still belongs to the clone. */
async function stopGroup(pgid, clone) {
  if (!killOwnedGroup(pgid, 'SIGTERM', clone)) return
  for (const t0 = Date.now(); groupAlive(pgid) && Date.now() - t0 < KILL_GRACE_MS; ) await new Promise((r) => setTimeout(r, 100))
  killOwnedGroup(pgid, 'SIGKILL', clone)
}

// ---- stopping: SIGTERM (bench-suite.mjs stop) stops every group running now ----
let stopping = false
const running = new Set()
/** True once this process got SIGTERM: nothing new starts but the teardown. */
export const stopRequested = () => stopping
/** SIGTERM / SIGINT / SIGHUP: stop each running group (as a timeout would) — the CLI then tears down and writes `failed: stopped`. */
export function onStopSignal() {
  stopping = true
  for (const stop of [...running]) stop()
}

/**
 * A command in its own process group, awaited, its output in `log`. Past timeoutMs, or on a stop, the
 * group gets SIGTERM, then SIGKILL after the grace period; `onTimeout` runs at the SIGKILL. With `reap`,
 * whatever the group still holds when the command exits is killed too. → { status, timedOut, stopped, error, pgid }
 */
export function runGroup(cmd, args, { cwd, env, log, timeoutMs, reap = false, onTimeout = () => {} }) {
  return new Promise((done) => {
    const fd = openSync(log, 'w')
    let timedOut = false
    let stopped = false
    let settled = false
    let grace = null
    const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', fd, fd], detached: true })
    const hardKill = () => {
      killGroup(child.pid, 'SIGKILL')
      onTimeout()
    }
    const cut = () => {
      if (settled || grace) return
      killGroup(child.pid, 'SIGTERM')
      grace = setTimeout(hardKill, KILL_GRACE_MS)
    }
    const timer = setTimeout(() => {
      timedOut = true
      cut()
    }, timeoutMs)
    const stop = () => {
      stopped = true
      cut()
    }
    running.add(stop)
    const finish = (status, error) => {
      if (settled) return
      settled = true
      running.delete(stop)
      clearTimeout(timer)
      clearTimeout(grace)
      if (timedOut || stopped) hardKill()
      else if (reap) killGroup(child.pid, 'SIGKILL')
      closeSync(fd)
      done({ status, timedOut, stopped, error, pgid: child.pid })
    }
    child.on('error', (e) => finish(null, e))
    child.on('exit', (code) => finish(timedOut || stopped ? null : (code ?? 1)))
  })
}

/** The leading commits of `commits` whose changed files are all under <registry>/<feature>/, stopping at the first that touches anything else. */
export function specCommits(repo, registry, feature, commits) {
  const dir = `${registry.replace(/\/+$/, '')}/${feature}/`
  const out = []
  for (const c of commits) {
    const files = git(repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', '--root', c).split('\n').filter(Boolean)
    if (!files.length || files.some((f) => !f.startsWith(dir))) break
    out.push(c)
  }
  return out
}

const STATE_BEFORE_AUDIT = new Set(['spec', 'aligned'])
/** A manifest state no build has begun from: a base at one of these holds the spec and no code of it. */
const BEFORE_BUILD = new Set(['spec', 'aligned', 'audited', 'planned'])

/**
 * The longest prefix of `specs` that comes before the audit: it stops at the first commit whose
 * <registry>/<feature>/MANIFEST.md `state:` is past aligned (a commit with no MANIFEST continues); [] when the first is.
 */
export function replanCommits(repo, registry, feature, specs) {
  let keep = 0
  for (const c of specs) {
    const md = tryGit(repo, 'show', `${c}:${registry.replace(/\/+$/, '')}/${feature}/MANIFEST.md`)
    const state = /^state:\s*["']?([\w-]+)/m.exec(md ?? '')?.[1]
    if (md !== null && !STATE_BEFORE_AUDIT.has(state)) break
    keep++
  }
  return specs.slice(0, keep)
}

/**
 * The manifest keys the plan and the go-ahead write (REFERENCE §MANIFEST.md, plan §Writing the plan and
 * §The go-ahead) — `head`/`branch` from advance --head, `go-ahead`, `tests`, `target` — and the later
 * steps' (`walk`, `verify`, `ready`, `blocked`, `build`): a re-plan from audited drops them all.
 */
export const REPLAN_UNSETS = ['head', 'branch', 'go-ahead', 'tests', 'target', 'walk', 'verify', 'ready', 'blocked', 'build']

/**
 * How --replan starts a case → { mode, specs } or { failure }. `prefix`: the spec commits before the
 * audit (replanCommits), when any are — or none, when the base already holds the spec before its audit.
 * `from-audited`: the spec was committed audited or further (or "spec and plan" in one commit), so
 * every spec commit applies and resetToAudited takes the plan back out. Neither: no manifest `state:`
 * to start from.
 */
export function replanStart(repo, registry, feature, base, specs) {
  const prefix = replanCommits(repo, registry, feature, specs)
  if (prefix.length) return { mode: 'prefix', specs: prefix }
  const md = tryGit(repo, 'show', `${specs.at(-1) ?? base}:${registry.replace(/\/+$/, '')}/${feature}/MANIFEST.md`)
  const state = /^state:\s*["']?([\w-]+)/m.exec(md ?? '')?.[1]
  if (md === null) return { failure: '--replan: no MANIFEST.md in the spec commits to start from' }
  if (!state) return { failure: '--replan: the spec commits\' MANIFEST.md has no state: to start from' }
  if (!specs.length && STATE_BEFORE_AUDIT.has(state)) return { mode: 'prefix', specs: [] }
  return { mode: 'from-audited', specs }
}

/**
 * The clone taken back to `state: audited`: PLAN.md gone, the SPEC's §Plan index stripped (condense's
 * stripPlan), and the manifest — through setManifestKeys, advance.mjs's writer — at `state: audited`
 * with the audit's `next:` and none of REPLAN_UNSETS. The cherry-picked spec commits and this reset
 * land as ONE commit on `base` ("spec (re-plan from audited)", `reset --soft`): no commit the clone
 * keeps carries the original plan or go-ahead, and the reflog expiry and gc after it drop their objects.
 * Nothing to commit (the base already held it audited) → no commit. The fleet then plans, takes the
 * go-ahead and builds with the builder under test. → null, or the failure.
 */
export function resetToAudited(clone, registry, feature, base) {
  const rel = `${registry.replace(/\/+$/, '')}/${feature}`
  const dir = join(clone, rel)
  try {
    const mf = join(dir, 'MANIFEST.md')
    writeFileSync(mf, setManifestKeys(readFileSync(mf, 'utf8'), [['state', 'audited'], ['next', `/builder:resume --path ${rel}`]], REPLAN_UNSETS))
    rmSync(join(dir, 'PLAN.md'), { force: true })
    const spec = join(dir, 'SPEC.md')
    if (existsSync(spec)) writeFileSync(spec, stripPlan(readFileSync(spec, 'utf8')))
    git(clone, 'add', '-A', '--', rel)
    git(clone, 'reset', '-q', '--soft', base)
    if (spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: clone }).status !== 0) git(clone, 'commit', '-qm', 'spec (re-plan from audited)')
    return null
  } catch (e) {
    return `could not take the spec back to audited: ${why(e)}`
  }
}

/**
 * Where a case starts, from the feature's range (featureRange): the base the clone checks out and the
 * spec commits cherry-picked onto it, together the tree the original build began from.
 *
 * The branch's leading commits are its spec-only commits (specCommits) and any merge that brought the
 * target in (each merged parent an ancestor of range.base, the target as it was at the landing).
 * The base is range.base, with the spec-only commits before the first such merge, whenever the
 * target's copy of the feature's folder there is the one at the fork (where the branch was cut): the
 * spec commits touch nothing else, so they apply exactly — every case that always ran keeps its start.
 * When it is not — the target moved on and committed its own copy (a go-ahead made there) — they would
 * not apply, and the base is the commit they were made on: the last such merge when the target was
 * merged in before the build began (the build began on the target's code it brought in, and the spec
 * commits before it are already in it), else the fork; the spec commits after it are cherry-picked.
 * → { base, specs, spec }: `spec` is false when no spec-only commit leads the branch.
 */
export function caseStart(repo, registry, feature, range) {
  const dir = `${registry.replace(/\/+$/, '')}/${feature}/`
  const lead = []
  for (const c of range.commits) {
    const merged = git(repo, 'rev-list', '--parents', '-n1', c).split(' ').slice(2)
    if (merged.length) {
      if (!merged.every((p) => tryGit(repo, 'merge-base', '--is-ancestor', p, range.base) !== null)) break
      lead.push({ c, merge: true })
      continue
    }
    const files = git(repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', '--root', c).split('\n').filter(Boolean)
    if (!files.length || files.some((f) => !f.startsWith(dir))) break
    lead.push({ c, merge: false })
  }
  const firstMerge = lead.findIndex((x) => x.merge)
  const before = (firstMerge < 0 ? lead : lead.slice(0, firstMerge)).map((x) => x.c)
  const folder = (ref) => tryGit(repo, 'rev-parse', '--verify', '--quiet', `${ref}:${dir.slice(0, -1)}`)
  if (before.length && folder(range.base) === folder(range.fork)) return { base: range.base, specs: before, spec: true }
  const lastMerge = lead.findLastIndex((x) => x.merge)
  return { base: lastMerge < 0 ? range.fork : lead[lastMerge].c, specs: lead.slice(lastMerge + 1).map((x) => x.c), spec: lead.some((x) => !x.merge) }
}

/** A placed file's text, or null for a binary (a NUL in its first 8 KB) or an unreadable one — a binary is not scanned. */
const textOf = (f) => {
  try {
    const b = readFileSync(f)
    return b.subarray(0, 8192).includes(0) ? null : b.toString('utf8')
  } catch {
    return null
  }
}

/** The agent_walk block of a config's front matter, as its lines. */
const agentWalkLines = (md) => {
  const fm = (/^---\n([\s\S]*?)\n---/.exec(md)?.[1] ?? '').split('\n')
  const at = fm.findIndex((l) => /^agent_walk:/.test(l))
  if (at < 0) return []
  const out = []
  for (const l of fm.slice(at + 1)) {
    if (l.trim() && !/^\s/.test(l)) break
    if (l.trim()) out.push(l.trim())
  }
  return out
}

/**
 * Everything a case needs, worked out from the repo without writing anything: refusals (the run must
 * not start), else a prep failure (the merge can't be resolved), else the plan for the clone.
 */
export function planCase({ profile, profileDir = '.', caseDef, builder, dest, out, listening = [], replan = false }) {
  const refusals = []
  const feature = caseDef?.feature
  if (!feature) refusals.push('case has no feature')
  if (caseDef?.kind && caseDef.kind !== 'archived') refusals.push(`case kind ${caseDef.kind} is not archived`)
  if (!profile?.repo) return { refusals: [...refusals, 'profile has no repo'] }
  const repo = resolve(profileDir, profile.repo)
  if (!tryGit(repo, 'rev-parse', '--git-dir')) return { refusals: [...refusals, `profile repo ${repo} is not a git repo`] }
  const root = real(repo)
  const clone = real(dest)
  if (/\s/.test(clone)) refusals.push(`the clone's path must contain no whitespace (the fleet splits claude_args on whitespace): ${clone}`)
  if (/\s/.test(builder)) refusals.push(`the builder's path must contain no whitespace (the fleet splits claude_args on whitespace): ${builder}`)
  if (within(clone, root)) refusals.push(`the clone ${clone} is inside the project repo — pick a --clone-root outside it`)
  else {
    const top = gitTop(clone)
    if (top) refusals.push(`the clone ${clone} would be inside the git repo ${top} — its CLAUDE.md would load into every session; pick a --clone-root outside any repo`)
  }
  if (out && within(real(out), root)) refusals.push(`the --out ${real(out)} is inside the project repo — pick an --out outside it`)
  if (within(root, clone)) refusals.push(`the project repo is inside the clone's path ${clone}`)
  if (existsSync(clone)) refusals.push(`${clone} already exists — pick a fresh --out`)
  const fleet = process.env.BENCH_FLEET || join(builder, 'scripts', 'fleet.mjs')
  if (!existsSync(fleet)) refusals.push(`no fleet at ${fleet}`)
  if (!feature) return { refusals }
  const row = landedRow(repo, feature)
  if (!row) return { refusals: [...refusals, `no archive row for ${feature} in ${repo}`] }
  if (!row.merged) return { refusals: [...refusals, `the archive row for ${feature} has no merged commit`] }

  let range
  try {
    range = featureRange(repo, row.merged)
  } catch (e) {
    return { refusals, row, failure: why(e) }
  }
  // the registry, from the config where the branch was cut (else where it landed): caseStart needs it to pick the base
  const forkMd = tryGit(repo, 'show', `${range.fork}:.claude/builder.md`) ?? tryGit(repo, 'show', `${range.base}:.claude/builder.md`) ?? ''
  const registry = /^registry:\s*(\S+)/m.exec(forkMd)?.[1] ?? 'docs/features'
  const start = caseStart(repo, registry, feature, range)
  const { base, spec } = start
  // A feature built twice in the project's history (built, then re-specced and built again) starts
  // from a base that already holds the first build: its code is in the clone, the implementers find
  // it and commit nothing, and the case measures a re-check, not a build. Seen: 9 minutes for 17 tasks.
  const builtState = /^state:\s*["']?([\w-]+)/m.exec(tryGit(repo, 'show', `${base}:${registry.replace(/\/+$/, '')}/${feature}/MANIFEST.md`) ?? '')?.[1]
  if (builtState && !BEFORE_BUILD.has(builtState)) return { refusals: [...refusals, `the base ${base.slice(0, 12)} already holds a build of ${feature} (its manifest says state: ${builtState}) — its code is in the clone, so the case would measure a re-check, not a build; drop the case or pick another feature`], row }
  const rs = replan && spec ? replanStart(repo, registry, feature, base, start.specs) : null
  const specs = rs?.specs ?? (replan ? [] : start.specs)
  let baseMd
  try {
    baseMd = git(repo, 'show', `${base}:.claude/builder.md`) + '\n'
  } catch {
    return { refusals: [...refusals, `no .claude/builder.md at the base ${base.slice(0, 12)}`], row }
  }
  let verifyBlock
  if (profile.verify) {
    const f = resolve(profileDir, profile.verify)
    if (existsSync(f)) verifyBlock = readFileSync(f, 'utf8')
    else refusals.push(`profile verify file ${f} is missing`)
  }
  // sessions run in fleet worktrees checked out from commits: a tracked path there is the committed file, whatever is placed in the clone
  const head = specs.at(-1) ?? base
  // The branch the case lands on. The manifest's go-ahead at the last spec commit wins: the fleet
  // refuses a run --into any branch but the one it names. Without one, the archive row's target
  // (where the original landed), else main.
  const mfTarget = String(parseManifest(tryGit(repo, 'show', `${head}:${registry}/${feature}/MANIFEST.md`) ?? '').target ?? '').replace(/^"(.*)"$/, '$1')
  const target = isSet(mfTarget) ? mfTarget : row.target || 'main'
  if (spawnSync('git', ['check-ref-format', '--branch', target], { encoding: 'utf8' }).status !== 0 || /\s/.test(target)) refusals.push(`the target branch ${target} is not a valid branch name`)
  const posix = (p) => p.split(sep).join('/')
  const tracked = new Set((tryGit(repo, 'ls-tree', '-r', '--name-only', head) ?? '').split('\n').filter(Boolean))
  const files = []
  for (const [to, from] of Object.entries(profile.files ?? {})) {
    const src = resolve(profileDir, from)
    const target = resolve(clone, to)
    const rel = relative(clone, target)
    if (isAbsolute(to) || rel.startsWith('..') || !rel || rel === '.git' || rel.startsWith(`.git${sep}`) || rel === join('.claude', 'builder.md')) refusals.push(`profile file ${to} must be a path inside the clone, outside .git and builder.md`)
    else if (!existsSync(src)) refusals.push(`profile file source ${src} is missing`)
    else if (tracked.has(posix(rel))) refusals.push(`files: ${posix(rel)} is tracked by the project — worktrees would load the committed one; place it at an untracked path, point agent_walk.claude_args at it, and list it in agent_walk.copy`)
    else files.push({ to: rel, from: src })
  }
  const { env, refusals: envRefusals } = profileEnv(profile.env)
  refusals.push(...envRefusals)
  const settings = join(clone, '.claude', 'bench-settings.json')
  // the runner's flags first; the profile's claude_args, else the project's own (an --mcp-config, a --model), after them
  const claudeArgs = walkClaudeArgs(`--permission-mode bypassPermissions --settings ${settings} --plugin-dir ${builder}`, baseMd, profile.agent_walk?.claude_args)
  // the profile's replacements run over the whole config — front matter and the body's prose — but never rewrite the runner's flags
  const { md: builderMd, refusals: replaceRefusals } = applyReplacements(applyProfile(baseMd, { agentWalk: profile.agent_walk ?? {}, verifyBlock, claudeArgs }), profile.replace)
  refusals.push(...replaceRefusals)
  if (!replaceRefusals.length && ownClaudeArgs(builderMd) !== claudeArgs) refusals.push("replace: changes agent_walk.claude_args, which the runner sets — use the profile's agent_walk.claude_args")
  refusals.push(...safetyRefusals(builderMd, profile, { listening }))
  // the body is prose: what it names is a warning to replace, never a refusal — nor a port the plan counts
  const warnings = bodyWarnings(builderMd, profile, { listening })
  // a placed (untracked) file reaches a worktree only through agent_walk.copy — a path or a folder above it
  const copyEntries = agentWalkValue(builderMd, 'copy').split(',').map((c) => c.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
  // the fleet copies each entry from the clone into every worktree: one outside the clone would carry the human's file in
  for (const c of copyEntries) if (isAbsolute(c) || c.split(/[/\\]/).includes('..')) refusals.push(`agent_walk.copy: ${c} reaches outside the clone`)
  const copy = copyEntries.map((c) => c.replace(/^\.\//, '').replace(/\/+$/, ''))
  const copied = (p) => copy.some((c) => p === c || p.startsWith(`${c}/`))
  // every MCP config a session loads: the committed file when the project tracks the path, else the profile's placed one
  const mcp = []
  const mcpPaths = new Set()
  for (const v of mcpConfigs(ownClaudeArgs(builderMd))) {
    const rel = relative(clone, resolve(clone, v))
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
      refusals.push(`mcp: --mcp-config ${v} is outside the clone`)
      continue
    }
    const p = posix(rel)
    mcpPaths.add(p)
    const placed = files.find((f) => posix(f.to) === p)
    if (tracked.has(p)) mcp.push(['mcp', mcpScanText(tryGit(repo, 'show', `${head}:${p}`) ?? '')])
    else if (!placed) refusals.push(`mcp: --mcp-config ${v} is not in the clone — place it at an untracked path with the profile's files and list it in agent_walk.copy`)
    else {
      if (!copied(p)) refusals.push(`mcp: ${p} is placed but not in agent_walk.copy — worktrees won't have it`)
      const text = textOf(placed.from)
      if (text != null) mcp.push(['mcp', mcpScanText(text)])
    }
  }
  // any other placed file the profile's env or agent_walk names by its path: a worktree without it is a warning, not a refusal
  const named = [...Object.values(env), ...Object.entries(profile.agent_walk ?? {}).filter(([k]) => k !== 'copy').map(([, v]) => String(v))].join('\n')
  for (const f of files) {
    const p = posix(f.to)
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (!mcpPaths.has(p) && !copied(p) && new RegExp(`(?:^|[\\s=:'"])(?:\\./)?${esc}(?=$|[\\s'";,])`, 'm').test(named)) warnings.push(`files: ${p} is placed but not in agent_walk.copy — worktrees won't have it`)
  }
  // the env, the setup, the teardown, every placed text file and MCP config run or are read in the clone too: the same rules, each reason saying where
  const texts = [['env', Object.keys(env).length ? envLines(env) : null], ['setup', profile.setup], ['teardown', profile.teardown], ...files.map((f) => [`files/${f.to.split(sep).join('/')}`, textOf(f.from)]), ...mcp].filter(([, t]) => t != null)
  for (const [where, text] of texts) refusals.push(...textRefusals(where, text, profile, { listening }))
  const ports = [...new Set([frontMatterText(builderMd), ...texts.map(([, t]) => t)].flatMap(portsNamed))].sort((a, b) => a - b)
  const failure = !spec ? `no spec-only commits lead ${feature}'s branch` : rs?.failure ?? null
  const specLines = spec ? lineCount(tryGit(repo, 'show', `${head}:${registry}/${feature}/SPEC.md`) ?? '') || null : null
  return { refusals, row, failure, repo, clone, base, specs, registry, feature, builderMd, warnings, files, env, setup: profile.setup ?? null, teardown: profile.teardown ?? null, ports, fleet, specLines, target, replan: rs?.mode ?? null }
}

/**
 * The scratch clone: base checked out as the target branch, the spec commits cherry-picked, origin removed, the
 * profile applied and committed, its files placed and its setup run. Refuses before it clones.
 * → { clone, base, specs, refusals, failure, plan }; clone is null when nothing was made.
 */
export async function prepareClone({ profile, profileDir, caseDef, builder, dest, out, listening = [], replan = false }) {
  const plan = planCase({ profile, profileDir, caseDef, builder, dest, out, listening, replan })
  const logDir = out ?? dirname(dest)
  const none = { clone: null, base: plan.base ?? null, specs: plan.specs ?? [], refusals: plan.refusals, failure: plan.failure ?? null, plan }
  if (plan.refusals.length || plan.failure) return none
  const { repo, clone, base, specs, target } = plan
  mkdirSync(dirname(clone), { recursive: true })
  try {
    git(dirname(clone), 'clone', '--no-local', '--no-tags', '-q', repo, clone)
    git(clone, 'remote', 'remove', 'origin')
    git(clone, 'checkout', '-q', '-B', target, base)
    // only the target stays: no other branch or tag may carry the original run's history into what is measured
    for (const ref of git(clone, 'for-each-ref', '--format=%(refname)').split('\n').filter(Boolean)) {
      if (ref !== `refs/heads/${target}`) git(clone, 'update-ref', '-d', ref)
    }
  } catch (e) {
    return { ...none, clone: existsSync(clone) ? clone : null, failure: `could not clone the repo: ${why(e)}` }
  }
  const picked = applySpecs(clone, specs)
  if (picked) return { ...none, clone, failure: picked }
  const reset = plan.replan === 'from-audited' ? resetToAudited(clone, plan.registry, plan.feature, base) : null
  if (reset) return { ...none, clone, failure: reset }
  // the reflog still holds the source's tip — the landed feature — and `clone: from <the project's path>`:
  // an agent could check out HEAD@{1}. Once the spec commits are in, the reflog goes and every object
  // no ref reaches is pruned (after the cherry-pick: the spec commits were reachable only through it).
  try {
    for (const f of ['ORIG_HEAD', 'FETCH_HEAD']) rmSync(join(clone, '.git', f), { force: true })
    git(clone, 'reflog', 'expire', '--expire=now', '--expire-unreachable=now', '--all')
    git(clone, 'gc', '--prune=now', '-q')
  } catch (e) {
    return { ...none, clone, failure: `could not clear the clone's history of the source: ${why(e)}` }
  }
  const exclude = join(clone, '.git', 'info', 'exclude')
  mkdirSync(dirname(exclude), { recursive: true })
  mkdirSync(join(clone, '.claude'), { recursive: true })
  writeFileSync(join(clone, '.claude', 'bench-settings.json'), JSON.stringify({ enabledPlugins: disabledPlugins() }, null, 2) + '\n')
  appendFileSync(exclude, '\n.claude/bench-settings.json\n')
  writeFileSync(join(clone, '.claude', 'builder.md'), plan.builderMd)
  for (const f of plan.files) {
    mkdirSync(dirname(join(clone, f.to)), { recursive: true })
    copyFileSync(f.from, join(clone, f.to))
    appendFileSync(exclude, `/${f.to.split(sep).join('/')}\n`)
  }
  try {
    git(clone, 'add', '--', '.claude/builder.md')
    git(clone, 'commit', '-qm', 'bench: profile', '--', '.claude/builder.md')
  } catch (e) {
    return { ...none, clone, failure: `could not commit the profile: ${why(e)}` }
  }
  const prepped = git(clone, 'rev-parse', 'HEAD')
  // main kept beside a working-branch target, at the prepped commit: a config whose base_branch is
  // main (the default) still resolves, and it carries nothing the target doesn't
  if (target !== 'main') git(clone, 'branch', '-f', 'main', prepped)
  if (stopping) return { ...none, clone, failure: 'stopped' }
  let setupPgid = null
  if (plan.setup) {
    // not reaped on exit: a setup may start what the run needs (a bench database, a server); its group is stopped after the fleet
    mkdirSync(logDir, { recursive: true })
    const r = await runGroup('sh', ['-c', plan.setup], { cwd: clone, env: caseEnv(process.env, plan.env, clone), log: join(logDir, 'setup.out'), timeoutMs: SETUP_TIMEOUT_MS })
    // an empty group is no group: its id may be reused by the time the case ends
    setupPgid = r.pgid && groupAlive(r.pgid) ? r.pgid : null
    if (r.stopped) return { ...none, clone, setupPgid, failure: 'stopped' }
    if (r.timedOut) return { ...none, clone, setupPgid, failure: 'setup timed out' }
    if (r.status !== 0) return { ...none, clone, setupPgid, failure: `setup failed (${r.error ? r.error.message : `exit ${r.status}`}) — see setup.out` }
  }
  return { clone, base, specs, refusals: [], failure: null, plan, prepped, setupPgid }
}

/** The spec commits cherry-picked onto the clone's HEAD; → null, or the failure with the files that conflicted (the cherry-pick aborted). */
export function applySpecs(clone, specs) {
  if (!specs.length) return null
  try {
    git(clone, 'cherry-pick', ...specs)
    return null
  } catch (e) {
    const conflicts = (tryGit(clone, 'diff', '--name-only', '--diff-filter=U') ?? '').split('\n').filter(Boolean)
    tryGit(clone, 'cherry-pick', '--abort')
    return `the spec commits do not apply on the base: ${why(e)}${conflicts.length ? ` — conflicts in ${conflicts.join(', ')}` : ''}`
  }
}

/**
 * The most lines any version of <registry>/<feature>/PLAN.md committed in the clone after `since` (the
 * prepped commit) had; with none, the prepped plan's (a case that started planned); else null.
 * --full-history: the landed branch is deleted and the ship condenses PLAN.md away, so the default
 * simplification would follow the merge's first parent, where PLAN.md never changed, and find nothing.
 */
export function maxPlanLines(clone, registry, feature, since) {
  const path = `${registry.replace(/\/+$/, '')}/${feature}/PLAN.md`
  const shas = (tryGit(clone, 'log', '--all', '--full-history', '--format=%H', '--not', since, '--', path) ?? '').split('\n').filter(Boolean)
  let max = null
  for (const c of shas) {
    const text = tryGit(clone, 'show', `${c}:${path}`)
    if (text != null) max = Math.max(max ?? 0, lineCount(text))
  }
  if (max != null) return max
  const prepped = tryGit(clone, 'show', `${since}:${path}`)
  return prepped != null ? lineCount(prepped) : null
}

/**
 * The task count (`### Task N` headings) of the plan the build ran: the newest PLAN.md committed past
 * `since` (found as maxPlanLines finds it, through the merge after the ship condensed it away), else the
 * prepped one; null with neither. The suite report's per-task numbers fall back to it when the row has no size.
 */
export function planTasks(clone, registry, feature, since) {
  const path = `${registry.replace(/\/+$/, '')}/${feature}/PLAN.md`
  const count = (text) => (text.match(/^#{2,4}\s+Task\s+\d+\b/gm) ?? []).length || null
  const shas = (tryGit(clone, 'log', '--all', '--full-history', '--format=%H', '--not', since, '--', path) ?? '').split('\n').filter(Boolean)
  for (const c of shas) {
    const text = tryGit(clone, 'show', `${c}:${path}`)
    if (text != null) return count(text)
  }
  const prepped = tryGit(clone, 'show', `${since}:${path}`)
  return prepped != null ? count(prepped) : null
}

/** The process groups a fleet records for its sessions and dev envs (each runs in its own group). */
const fleetPgids = (clone) => {
  const f = readJson(join(clone, '.builder', 'fleet', 'fleet.json'))
  return [...Object.values(f?.features ?? {}), f?.walkBatch, f?.envCheck].flatMap((x) => [x?.pgid, x?.startPgid]).filter(killableGroup)
}

/**
 * The fleet on the case's feature in the clone, awaited in its own process group, in the case's
 * environment (caseEnv — every session it starts inherits it); → the case's status and the landed row.
 * Past the timeout the fleet gets SIGTERM (it stops its own sessions and dev envs), then SIGKILL for its
 * group and every group its fleet.json still names.
 */
export async function runCaseFleet({ clone, feature, fleet, out, env = {}, target = 'main' }) {
  const before = JSON.stringify(landedRow(clone, feature))
  const r = await runGroup(process.execPath, [fleet, feature, '--into', target, '--parallel', '1'], {
    cwd: clone,
    // the run keeps its evidence: transcripts archived, not dropped; a landed feature's workspace kept
    env: { ...caseEnv(process.env, env, clone), FLEET_KEEP_STREAMS: '1', FLEET_KEEP_WORKSPACES: '1' },
    log: join(out, 'fleet.out'),
    timeoutMs: FLEET_TIMEOUT_MS,
    reap: true,
    onTimeout: () => fleetPgids(clone).forEach((p) => killOwnedGroup(p, 'SIGKILL', clone)),
  })
  const after = landedRow(clone, feature)
  const landed = after && JSON.stringify(after) !== before ? after : null
  const sessions = join(out, 'sessions')
  mkdirSync(sessions, { recursive: true })
  // fleetRecord copies the fleet's session logs beside the result; with no new landing its exit status is not enough
  const rec = fleetRecord({ copy: clone, feature, outDir: sessions, r: { status: r.status, error: r.error } })
  const status = landed ? 'done' : r.stopped ? 'failed: stopped' : r.timedOut ? `failed: the fleet timed out after ${Math.round(FLEET_TIMEOUT_MS / 1000)}s` : rec.status === 'done' ? 'failed: the fleet landed nothing' : rec.status
  return { status, landed }
}

/**
 * After the fleet, on every path: the profile's teardown in the clone (its own group, reaped, with the
 * setup's timeout), then whatever the setup started is stopped. → the teardown's outcome, or null with none.
 */
export async function finishCase({ clone, teardown, setupPgid, out, env = {} }) {
  let outcome = null
  if (teardown && clone && existsSync(clone)) {
    mkdirSync(out, { recursive: true })
    const r = await runGroup('sh', ['-c', teardown], { cwd: clone, env: caseEnv(process.env, env, clone), log: join(out, 'teardown.out'), timeoutMs: SETUP_TIMEOUT_MS, reap: true })
    outcome = r.status === 0 ? 'done' : r.stopped ? 'stopped' : r.timedOut ? 'timed out' : `failed (${r.error ? r.error.message : `exit ${r.status}`}) — see teardown.out`
  }
  if (setupPgid) await stopGroup(setupPgid, clone)
  return outcome
}

/**
 * The run's evidence, saved before the clone goes: the clone's .builder/ (the fleet's logs with
 * _archive/ and the env-check logs, archive.jsonl, fleet.json, kept workspaces, the verifier's files)
 * to <out>/builder/, and the .builder/ of each worktree still standing beside it (a timeout, a stop)
 * to <out>/builder/worktrees/<name>/. Never a node_modules folder or a symlink — a symlinked root
 * either, named in `skipped`; a file over its cap
 * (`cap`, or `jsonlCap` for a .jsonl transcript — the evidence that matters most) or past the run's
 * `totalCap` is skipped and named. Never throws: a file that can't be copied is named in `skipped`,
 * and the first failure is `error`. → { files, bytes, skipped: ['<path> (<why>)'], error? }
 */
export function saveEvidence(clone, out, { cap = envBytes('BENCH_EVIDENCE_CAP_BYTES', 50 * MB), jsonlCap = envBytes('BENCH_EVIDENCE_JSONL_CAP_BYTES', 500 * MB), totalCap = envBytes('BENCH_EVIDENCE_TOTAL_CAP_BYTES', 2048 * MB) } = {}) {
  const dest = join(out, 'builder')
  const res = { files: 0, bytes: 0, skipped: [] }
  const fail = (r, e) => {
    res.skipped.push(`${r} (copy failed: ${e.code ?? e.message})`)
    res.error ??= `${r}: ${e.message}`
  }
  const copy = (from, to, rel) => {
    let entries
    try {
      // in name order: what the total cap leaves out does not depend on the file system's order
      entries = readdirSync(from, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))
    } catch {
      return
    }
    for (const e of entries) {
      if (e.name === 'node_modules' || e.isSymbolicLink()) continue
      const src = join(from, e.name)
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) copy(src, join(to, e.name), r)
      else if (e.isFile()) {
        try {
          const size = statSync(src).size
          if (size > (e.name.endsWith('.jsonl') ? jsonlCap : cap)) res.skipped.push(`${r} (${size} bytes)`)
          else if (res.bytes + size > totalCap) res.skipped.push(`${r} (${size} bytes, past the ${totalCap}-byte total)`)
          else {
            mkdirSync(to, { recursive: true })
            copyFileSync(src, join(to, e.name))
            res.files++
            res.bytes += size
          }
        } catch (err) {
          fail(r, err)
        }
      }
    }
  }
  // a root is copied only when it is a real directory: a symlinked .builder (or worktrees folder) would
  // carry in whatever it points at, outside the run
  const root = (p, r) => {
    let st
    try {
      st = lstatSync(p)
    } catch {
      return false
    }
    if (st.isSymbolicLink()) res.skipped.push(`${r} (a symlink, not followed)`)
    return st.isDirectory()
  }
  try {
    if (root(join(clone, '.builder'), '.builder')) copy(join(clone, '.builder'), dest, '')
    let worktrees = []
    if (root(`${clone}.fleet`, 'worktrees'))
      try {
        worktrees = readdirSync(`${clone}.fleet`, { withFileTypes: true }).filter((e) => e.isDirectory())
      } catch {}
    for (const w of worktrees) {
      const wb = join(`${clone}.fleet`, w.name, '.builder')
      if (root(wb, `worktrees/${w.name}`)) copy(wb, join(dest, 'worktrees', w.name), `worktrees/${w.name}`)
    }
  } catch (err) {
    res.error ??= err.message
  }
  return res
}

/**
 * The clone, the fleet's worktrees beside it (<clone>.fleet) and the verifier's checkouts (<clone>-verify) removed,
 * then the clone root when that leaves it empty — whatever still runs in any of them (a dev server a suite left) reaped first.
 */
export function removeClone(clone) {
  const dirs = [clone, `${clone}.fleet`, `${clone}-verify`]
  for (const p of dirs) reapStrays(p)
  for (const p of dirs) rmSync(p, { recursive: true, force: true })
  try {
    rmdirSync(dirname(clone))
  } catch {}
}

// ---- the CLI --------------------------------------------------------------------------------------

const isMain = (() => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
})()

if (isMain) {
  const USAGE = 'usage: bench-case.mjs <case-id> --builder <checkout> --out <dir> [--clone-root <dir>] [--dry-run] [--replan]'
  const refuse = (reasons) => {
    for (const r of [].concat(reasons)) console.error(`refused: ${r}`)
    process.exit(2)
  }
  const argv = process.argv.slice(2)
  const opt = (f) => {
    const i = argv.indexOf(f)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const id = argv[0]
  const dryRun = argv.includes('--dry-run')
  const known = new Set(['--builder', '--out', '--clone-root', '--dry-run', '--replan'])
  const unknown = argv.filter((a, i) => a.startsWith('--') && !known.has(a) && !['--builder', '--out', '--clone-root'].includes(argv[i - 1]))
  if (!id || id.startsWith('--') || unknown.length || !opt('--out') || ['--builder', '--clone-root'].some((f) => argv.includes(f) && !opt(f))) refuse(USAGE)
  const builder = resolve(opt('--builder') ?? BUILDER)
  const out = resolve(opt('--out'))
  const cloneRoot = resolve(opt('--clone-root') ?? join(benchTmp(), basename(dirname(out)), basename(out)))
  const local = process.env.BENCH_LOCAL || join(BUILDER, 'bench', 'local')
  const caseFile = join(local, 'cases', `${id}.json`)
  const caseDef = readJson(caseFile)
  if (!caseDef) refuse(`no case file ${caseFile} (or it is not JSON)`)
  if (!caseDef.project) refuse(`case ${id} names no project`)
  const profileFile = join(local, 'projects', `${caseDef.project}.json`)
  const profile = readJson(profileFile)
  if (!profile) refuse(`no profile ${profileFile} (or it is not JSON)`)
  const args = { profile, profileDir: dirname(profileFile), caseDef, builder, dest: join(cloneRoot, 'clone'), out, listening: listeningPorts(), replan: argv.includes('--replan') }

  if (dryRun) {
    const p = planCase(args)
    if (p.refusals.length) refuse(p.refusals)
    const unfit = preflight(p.env ?? {}, { cloneRoot })
    if (unfit.length) refuse(unfit.map((r) => `preflight: ${r}`))
    // --replan with no start it can make (neither a pre-audit prefix nor a manifest to take back to audited) refuses: the suite must not plan it as ok
    if (args.replan && !p.replan) refuse(p.failure ?? '--replan: no start to re-plan from')
    if (p.failure) {
      console.log(`${id}: would fail prep — ${p.failure}`)
      process.exit(0)
    }
    const subject = (c) => tryGit(p.repo, 'log', '-1', '--format=%h %s', c) ?? c
    console.log([
      `${id} (${caseDef.size}, ${caseDef.project}) — dry run, nothing is cloned or run`,
      `  clone:  ${p.clone}`,
      `  base:   ${subject(p.base)}`,
      ...(args.replan ? [`  replan: ${p.replan === 'prefix' ? `prefix (${p.specs.length} commit${p.specs.length === 1 ? '' : 's'})` : p.replan}`] : []),
      `  specs:  ${p.specs.length ? p.specs.map(subject).join('\n          ') : '(none after the base — it holds the spec)'}`,
      '  agent_walk:',
      ...agentWalkLines(p.builderMd).map((l) => `    ${l}`),
      `  env:    ${Object.keys(p.env).length ? envLines(p.env).split('\n').join(' ') : '(none)'}`,
      `  files:  ${p.files.length ? p.files.map((f) => `${f.to} ← ${f.from}`).join('\n          ') : '(none)'}`,
      `  setup:  ${p.setup ?? '(none)'}`,
      `  teardown: ${p.teardown ?? '(none)'}`,
      `  ports:  ${p.ports.length ? p.ports.join(' ') : '(none)'}`,
      `  fleet:  node ${p.fleet} ${p.feature} --into ${p.target} --parallel 1`,
      ...p.warnings.map((w) => `  ${w}`),
    ].join('\n'))
    process.exit(0)
  }

  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, onStopSignal)
  // hours may have passed since the suite's dry run: the machine is checked again before anything is cloned
  const planned = planCase(args)
  if (!planned.refusals.length) {
    const unfit = preflight(planned.env ?? {}, { cloneRoot })
    if (unfit.length) refuse(unfit.map((r) => `preflight: ${r}`))
  }
  const prep = await prepareClone(args)
  if (prep.refusals.length) refuse(prep.refusals)
  const { plan } = prep
  const result = { id: caseDef.id ?? id, size: caseDef.size, kind: 'archived', project: caseDef.project, control: false, builder: builderLabel(builder), effort: process.env.BUILDER_EFFORT || null, status: null, measure: null, baseline: plan.row ? measureFromRow(plan.row) : null, specLines: plan.specLines ?? null, planLines: null, estimate: caseDef.estimate ?? (plan.row ? estimateFromRow(plan.row) : null), warnings: plan.warnings ?? [], ...(args.replan ? { replan: plan.replan ?? null } : {}) }
  mkdirSync(out, { recursive: true })
  if (prep.failure) {
    result.status = `failed: ${prep.failure}`
  } else {
    const { status, landed } = await runCaseFleet({ clone: prep.clone, feature: plan.feature, fleet: plan.fleet, out, env: plan.env, target: plan.target })
    result.status = status
    result.measure = landed ? measureFromRow(landed) : null
    result.planLines = maxPlanLines(prep.clone, plan.registry, plan.feature, prep.prepped)
    result.planTasks = planTasks(prep.clone, plan.registry, plan.feature, prep.prepped)
  }
  if (stopRequested() && result.status !== 'done') result.status = 'failed: stopped'
  const teardown = await finishCase({ clone: prep.clone, teardown: plan.teardown, setupPgid: prep.setupPgid, out, env: plan.env })
  if (teardown) result.teardown = teardown
  // result.json first: nothing the evidence copy does can lose it; then the copy, then result.json again
  // with its evidence section — and the clone goes whatever the copy did
  const writeResult = () => writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n')
  writeResult()
  try {
    if (prep.clone && existsSync(prep.clone)) {
      try {
        result.evidence = saveEvidence(prep.clone, out)
      } catch (e) {
        result.evidence = { error: e.message }
      }
      writeResult()
    }
  } finally {
    if (prep.clone && !process.env.BENCH_KEEP_CLONES) removeClone(prep.clone)
  }
  console.log(`${result.id}: ${result.status} — ${join(out, 'result.json')}`)
  process.exit(0)
}
