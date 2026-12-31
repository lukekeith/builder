// The test runs of every project: what is waiting, what is being tested and at which step, and how the last ones ended.
// They are the test service's own files (scripts/verify/ledger.mjs), under <main checkout>/.builder/verify/, and are
// only ever read here:
//   requests/<id>.json   one run: queued, running, folded into another, done or cancelled
//   running/<id>.json    the steps of one going now, the last of them the present one. A service from before it was
//                        written has none, and then the step is not known, and is not guessed
//   serve.pid            touched every few seconds by a service that is up
//
//   testsView(db, now)   { now, runs: [run], today: { green, red, other }, last }   every project's, oldest asked first
//   viewOf(projects, now)  the same of what was read: [{ id, name, up, requests, running: Map(id → its file) }]
//
// There can be thousands of requests, and the service's results file is hundreds of megabytes, so: that one is never
// opened, a request is found by its name (which begins with when it was made), one that is over is read once, and
// nothing is listed again until the folder has moved.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DAY, HOUR } from '../../app/schema/units.js'

export const KEEP = 2 * HOUR // how long one that is over is still sent
const BACK = 3 * DAY, // no further back than this is a request looked for
  STALE = 60000, // serve.pid is touched every five seconds (scripts/verify/serve.mjs STALE_MS)
  STEPS = new Set(['preparing', 'checks', 'suites', 'judging', 'tracing'])

const time = (t) => (typeof t === 'number' ? t : Date.parse(t ?? '') || null)
const json = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'))
  } catch {
    return null // being written, or gone
  }
}
const mtime = (f) => {
  try {
    return statSync(f).mtimeMs
  } catch {
    return 0
  }
}
const madeAt = (file) => parseInt(file.split('-')[0], 36) || 0
const over = (r) => r.state === 'done' || (r.state === 'cancelled' && !!r.verdict)

/** one project's folder, with what was already read of it (kept from one reading to the next) */
function look(dir, kept, now) {
  const at = join(dir, 'requests'),
    moved = mtime(at)
  if (moved && moved !== kept.moved) {
    const names = readdirSync(at).filter((f) => f.endsWith('.json')),
      lately = names.filter((f) => now - madeAt(f) < BACK)
    // quiet for days: the last one there is still says how it ended
    if (!lately.length && names.length) lately.push(names.reduce((a, b) => (madeAt(b) > madeAt(a) ? b : a)))
    const here = new Set(lately)
    for (const f of kept.requests.keys()) if (!here.has(f)) kept.requests.delete(f)
    for (const f of lately) {
      const had = kept.requests.get(f)
      if (had && over(had)) continue
      const r = json(join(at, f))
      if (r?.id) kept.requests.set(f, slim(r))
    }
    kept.moved = moved
  }
  const running = new Map()
  for (const r of kept.requests.values())
    if (r.state === 'running') running.set(r.id, json(join(dir, 'running', `${r.id}.json`)))
  return { requests: [...kept.requests.values()], running, up: now - mtime(join(dir, 'serve.pid')) < STALE }
}
/** what is wanted of a request: a verdict can hold thousands of names */
const slim = (r) => ({
  ...Object.fromEntries(
    'id state tier branch sha target createdAt startedAt doneAt foldedInto steps'.split(' ').map((k) => [k, r[k]]),
  ),
  folds: r.foldedFrom?.length ?? 0,
  verdict: r.verdict && {
    status: r.verdict.status,
    landed: !!r.verdict.landed,
    broke: (r.verdict.regressions ?? []).slice(0, 5).map((g) => ({ name: g.name ?? g.id, by: g.introducedBy })),
    failed: r.verdict.regressions?.length ?? 0,
    why:
      r.verdict.broken?.[0]?.reason?.slice(0, 200) ??
      (r.verdict.files?.length ? `conflict in ${r.verdict.files.slice(0, 3).join(', ')}` : (r.verdict.why ?? null)),
  },
})

const nameOf = (branch) => String(branch ?? '').replace(/^builder\//, '') || '?'
const short = (sha) => (sha ? String(sha).slice(0, 7) : null)
/** the steps it has been through, one after another: [{ step, at }], those of one step together as one */
function path(r, steps, end) {
  const out = [{ step: 'queued', at: time(r.createdAt) ?? 0 }]
  for (const s of steps ?? [])
    if (STEPS.has(s.step) && out.at(-1).step !== s.step) out.push({ step: s.step, at: time(s.at) ?? 0 })
  if (end) out.push({ step: 'result', at: end })
  return out
}
function runOf(p, r, going) {
  const doing = r.state === 'running' ? p.running.get(r.id) : null,
    done = over(r),
    end = done ? (time(r.doneAt) ?? time(r.createdAt)) : null,
    been = path(r, done ? r.steps : doing?.steps, end),
    now = doing?.steps?.at(-1),
    known = !!now && STEPS.has(now.step)
  // the merge it waits for: one at a time goes into a branch
  const ahead =
    r.state === 'queued' && r.tier === 'merge' && going.find((x) => x.tier === 'merge' && x.target === r.target)
  return {
    id: `${p.id}:${r.id}`,
    projectId: p.id,
    project: p.name,
    feature: nameOf(r.branch),
    kind: r.tier,
    sha: short(r.sha),
    target: r.target ?? null,
    step: done ? 'result' : r.state === 'running' ? (known ? now.step : null) : 'queued',
    since: done ? end : r.state === 'running' && !known ? (time(r.startedAt) ?? been[0].at) : been.at(-1).at,
    asked: been[0].at,
    path: been,
    command: known
      ? {
          name: now.name ?? null,
          app: now.app ?? null,
          n: now.n ?? null,
          of: now.of ?? null,
          at: time(now.at),
          limit: now.step === 'preparing' ? null : (doing.limitMs ?? null),
        }
      : null,
    wait: r.state !== 'queued' ? null : !p.up ? 'service' : ahead ? 'merge' : 'slot',
    after: ahead ? nameOf(ahead.branch) : null,
    folds: r.folds,
    stopped: r.state === 'running' && !p.up,
    result: done ? (r.verdict?.status ?? 'cancelled') : null,
    landed: !!r.verdict?.landed,
    failed: r.verdict?.failed ?? 0,
    broke: (r.verdict?.broke ?? []).map((b) => ({ name: String(b.name), by: short(b.by) })),
    why: r.verdict?.why ?? null,
  }
}

export function viewOf(projects, now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0),
    today = { green: 0, red: 0, other: 0 },
    runs = []
  let last = null
  for (const p of projects) {
    const going = p.requests.filter((r) => r.state === 'running')
    for (const r of p.requests) {
      // One folded into another is that other from then on. It ends with the same verdict, which would count twice.
      if (r.state === 'folded' || r.foldedInto || (r.state === 'cancelled' && !r.verdict)) continue
      const run = runOf(p, r, going)
      if (run.result) {
        if (run.since >= midnight) today[run.result in today ? run.result : 'other']++
        if (!last || run.since > last.at)
          last = { feature: run.feature, project: run.project, result: run.result, at: run.since }
        if (now - run.since > KEEP) continue
      }
      runs.push(run)
    }
  }
  runs.sort((a, b) => a.asked - b.asked || a.id.localeCompare(b.id))
  return { now, runs, today, last }
}

const LOOKED = new WeakMap() // database → folder → what was read of it
export function testsView(db, now = Date.now()) {
  if (db.tests) return viewOf(db.tests(now), now) // the sample records'
  const kept = LOOKED.get(db) ?? LOOKED.set(db, new Map()).get(db),
    projects = []
  for (const p of db.all('select p.id, p.name, x.root from project_path x join project p on p.id = x.project_id')) {
    const dir = join(p.root, '.builder', 'verify')
    if (!kept.has(dir)) kept.set(dir, { moved: 0, requests: new Map() })
    const had = look(dir, kept.get(dir), now)
    if (had.requests.length) projects.push({ id: p.id, name: p.name, ...had })
  }
  return viewOf(projects, now)
}
