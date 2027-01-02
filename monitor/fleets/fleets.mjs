// Read-only: every fleet run on this machine, from the fleet records of every project that has them —
// <project>/.builder/fleet/archive.jsonl (one row per landed feature) and fleet.json (the features still in flight).
// Only times and feature names are kept.
//
// A fleet run is not written down anywhere as such. What is written down is each headless run of each feature, with
// when it started and ended; a fleet run here is a stretch of those with no gap over twenty minutes. Nothing is
// stretched to when a feature landed: time a feature spent parked, waiting for a person, is not the fleet running.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'

const GAP = 20 * 60000
const dir = (root) => join(root, '.builder', 'fleet')

/**
 * the project folders with fleet records: the ones given, and any folder beside one of them. Either file will do: a
 * project's first fleet has landed nothing yet, and keeps only fleet.json
 */
export function fleetRoots(known) {
  const out = new Set()
  for (const parent of new Set([...known].map((r) => dirname(r)))) {
    let names
    try {
      names = readdirSync(parent)
    } catch {
      continue
    }
    for (const n of names)
      if (['fleet.json', 'archive.jsonl'].some((f) => existsSync(join(dir(join(parent, n)), f))))
        out.add(join(parent, n))
  }
  return [...out].sort()
}

/**
 * a project's features, landed and in flight: [{ feature, timing }] — a run going now is in the timing, open, ending at
 * `now`
 */
export function readFeatures(root, now = Date.now()) {
  let rows = []
  try {
    rows = readFileSync(join(dir(root), 'archive.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l)
        } catch {
          return null
        }
      })
      .filter(Boolean)
  } catch {
    /* no archive */
  }
  try {
    for (const [feature, f] of Object.entries(
      JSON.parse(readFileSync(join(dir(root), 'fleet.json'), 'utf8')).features ?? {},
    )) {
      const going = openRun(f, now)
      rows.push({ feature, timing: going ? [...(f?.timing ?? []), going] : f?.timing })
    }
  } catch {
    /* nothing in flight */
  }
  return rows
}

const GOING = new Set(['building', 'walking', 'running'])
/**
 * The run of an in-flight feature that is going now, as a timing row that ends at `now` and is marked open — or null.
 * A run's start and end are only written down together, when it ends; until then there is the feature's status, when
 * its run started, and the process group it runs in.
 */
export function openRun(f, now = Date.now(), alive = groupAlive) {
  const start = Date.parse(f?.runStartedAt)
  if (!GOING.has(f?.status) || !(start <= now)) return null
  if ((f.timing ?? []).some((t) => Date.parse(t.end) >= start)) return null // that run has ended and is on record
  if (f.pgid && !alive(f.pgid)) return null
  return {
    n: (f.timing?.length ?? 0) + 1,
    lane: f.status === 'walking' ? 'walk' : 'build',
    start: f.runStartedAt,
    end: new Date(now).toISOString(),
    open: true,
  }
}
function groupAlive(pgid) {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

/**
 * Features → { runs, untimed }. runs: [{ a, b (ms), feats: [names, in the order they first ran], open?: true }], oldest
 * first.
 * untimed: how many features have no run with a start and an end (older records kept none), and so are in no run.
 */
export function fleetRuns(rows) {
  const spans = []
  let untimed = 0
  for (const r of rows) {
    const mine = (r.timing ?? [])
      .map((t) => ({ a: Date.parse(t.start), b: Date.parse(t.end), f: r.feature, open: !!t.open }))
      .filter((s) => s.a <= s.b)
    if (mine.length) spans.push(...mine)
    else untimed++
  }
  spans.sort((p, q) => p.a - q.a)
  const runs = []
  for (const s of spans) {
    const cur = runs.at(-1)
    if (cur && s.a <= cur.b + GAP) {
      cur.b = Math.max(cur.b, s.b)
      if (!cur.feats.includes(s.f)) cur.feats.push(s.f)
    } else runs.push({ a: s.a, b: s.b, feats: [s.f] })
    if (s.open) runs.at(-1).open = true // still going: its end is only when this was read
  }
  return { runs, untimed }
}
