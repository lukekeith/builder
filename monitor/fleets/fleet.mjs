// What reads a project's fleet records, for their owner (index.mjs) to keep: each feature's plan and its size, how far
// along the fleet says it is, what each run was for, and whether a fleet is at work.
//   <project>/.builder/fleet/archive.jsonl   one row per landed feature
//   <project>/.builder/fleet/fleet.json      the features in flight, and the run going now
//   <project>/.builder/fleet/fleet.out       when and why a feature parked or failed
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { rowProgress, fleetAlive } from '../../scripts/fleet-core.mjs'
import { planSize } from '../../scripts/profile.mjs'

export const dir = (root) => join(root, '.builder', 'fleet')

// The folder the project keeps its specs in is found by looking: <base>/…/<feature>/MANIFEST.md, a few folders deep.
export function registryOf(base, feature, depth = 3, rel = '') {
  if (existsSync(join(base, rel, feature, 'MANIFEST.md'))) return rel
  if (!depth) return null
  let names = []
  try {
    names = readdirSync(join(base, rel), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^(node_modules|\.git|dist|build|\.builder)$/.test(d.name))
      .map((d) => d.name)
  } catch {}
  for (const n of names) {
    const got = registryOf(base, feature, depth - 1, join(rel, n))
    if (got != null) return got
  }
  return null
}
/**
 * How big an in-flight feature's plan is. The fleet writes it down only as it starts a run, so a feature that is
 * planned and waiting its turn to build has none on record yet: its plan is read where it lies, in its worktree.
 */
export function sizeOf(project, feature, f) {
  const said = f.facts?.size ?? null
  try {
    const base = f.worktree && existsSync(f.worktree) ? f.worktree : project,
      registry = registryOf(base, feature)
    if (registry == null) return said
    const plan = readFileSync(join(base, registry, feature, 'PLAN.md'), 'utf8'),
      size = said ?? planSize(plan),
      groups = phasesOf(plan)
    return size.tasks > 0 ? (groups.length ? { ...size, groups } : size) : null
  } catch {
    return said
  } // no plan to read
}
/**
 * a plan's phases, from its Phases table: [{ n, app, from, to, goal }] — which tasks each takes in, and what it is for
 */
export function phasesOf(plan) {
  const at = String(plan ?? '').search(/^## Phases\s*$/m)
  if (at < 0) return []
  const out = []
  for (const line of String(plan).slice(at).split('\n').slice(1)) {
    if (/^## /.test(line)) break
    const c = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((x) => x.trim()),
      m = /^(\d+)\s*(?:[–—-]\s*(\d+))?$/.exec(c[2] ?? '')
    if (!/^\d+$/.test(c[0] ?? '') || !m) continue
    out.push({
      n: +c[0],
      app: c[1] || null,
      from: +m[1],
      to: +(m[2] ?? m[1]),
      goal: (c[3] ?? '').replace(/`/g, '') || null,
    })
  }
  return out
}
/**
 * how far along the fleet itself says an in-flight feature is, read as the fleet reads it; what it last wrote down if
 * that cannot be read
 */
export function progressOf(project, feature, f) {
  const last =
    typeof f.lastProgress?.pct === 'number' ? { pct: f.lastProgress.pct, label: f.lastProgress.label ?? null } : null
  try {
    const base = f.worktree && existsSync(f.worktree) ? f.worktree : project,
      registry = registryOf(base, feature)
    if (registry == null) return last
    const p = rowProgress(project, registry, feature, { ...f })
    return typeof p?.pct === 'number' ? { pct: p.pct, label: p.label ?? null } : last
  } catch {
    return last
  }
}

/**
 * what each run was for is not recorded: it follows from what the run sent out and where it sits (as lib/forecast.js
 * draws it)
 */
export function stages(runs, said = null) {
  const impl = (r) => r.disp.some((d) => d.kind === 'implement'),
    first = runs.findIndex(impl),
    lastWalk = runs.findLastIndex((r) => r.lane === 'walk')
  return runs.map((r, i) =>
    r.open && said
      ? said
      : r.lane === 'walk'
        ? 'walk'
        : impl(r)
          ? 'build'
          : r.disp.some((d) => d.kind === 'audit')
            ? 'audit'
            : first < 0 || i < first
              ? 'plan'
              : i === runs.length - 1 && lastWalk >= 0
                ? 'ship'
                : 'fixes',
  )
}

// nothing more happens to it until somebody, or another feature, moves it
const RESTING = new Set(['done', 'parked', 'failed', 'held', 'unrequested'])
/**
 * When the fleet that is at work now was launched (ms), or null when none is. Between two runs — a queue, a merge, an
 * environment being brought up — no run is going and yet the fleet is: it holds a lock from its launch to its end.
 */
export function atWorkSince(root, inflight) {
  if (!Object.values(inflight).some((f) => f?.status && !RESTING.has(f.status)) || !fleetAlive(root)) return null
  try {
    return statSync(join(dir(root), 'lock')).mtimeMs
  } catch {
    return null /* it ended just now */
  }
}
