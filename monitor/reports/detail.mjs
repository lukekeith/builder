// What a session, an agent run or a fleet run did, step by step, as the database has it — for the detail view
// (app/views/detail/draw.js). The view is drawn from the database alone; agents/detail.mjs reads the steps into it.
//
//   detailView(db, { ids }), ({ fleetRun }) or ({ feature })  →  { kind, title, project, a, b, totals, parts: [Part] }
//   Part   { id, title, sub, a, b, totals, items: [Item] }      a session, one headless run, one run of a fleet
//   Item   { at, ms, kind, text, … }   kind: ask · say · edit · read · search · shell · tests · commit · agent · plan ·
//          skill · web · tool · question
//     edit    file, added, removed, created      (a shell step that changed files carries them as files: [edit…])
//     read    files: [path…]                     (reads in a row are one item)
//     agent   sub (its type), items, totals      (what the agent it sent out did, the same way)
//     failed: true when the step came back as an error · running: true while it waits on its result in a run still
//     going
//   brief: of each part only the latest steps, and of an agent sent out what it came to, not its steps. The totals are
//   still of all of it, and cut says how many are left out.
const MOST = 60000 // steps kept per part (the latest)
const BRIEF = 300 // steps of each part, in brief
const QUIET = 300000 // ms without a line written: the run is no longer going

/** an agent's steps out of the database, the latest MOST of them; running only while the agent is still going */
function steps(db, id, going) {
  return db
    .all(
      'select * from (select idx, at, ms, kind, text, data from step where agent_id = ? order by idx desc limit ?) order by idx',
      id,
      MOST,
    )
    .map((r) => {
      const { running, ...rest } = r.data ? JSON.parse(r.data) : {}
      return {
        at: r.at,
        ms: r.ms,
        kind: r.kind,
        ...(r.text == null ? null : { text: r.text }),
        ...rest,
        ...(running && going ? { running: true } : null),
      }
    })
}
/**
 * what a list of steps comes to: the files changed and the lines in and out of them, and how much of each kind was done
 */
function total(items) {
  const files = new Set(),
    t = { files: 0, added: 0, removed: 0, steps: 0, tests: 0, commits: 0, agents: 0, failed: 0 }
  const walk = (list) => {
    for (const it of list) {
      if (it.kind !== 'ask' && it.kind !== 'say') t.steps++
      if (it.failed) t.failed++
      if (it.kind === 'tests') t.tests++
      else if (it.kind === 'commit') t.commits++
      else if (it.kind === 'agent') t.agents++
      for (const e of it.kind === 'edit' ? [it] : it.files && it.kind !== 'read' ? it.files : []) {
        files.add(e.file)
        t.added += e.added ?? 0
        t.removed += e.removed ?? 0
      }
      if (it.items) walk(it.items)
    }
  }
  walk(items)
  t.files = files.size
  return t
}
/** one agent and the agents it sent out, as a part — or null when its steps were never read */
function part(db, agent, extra, now) {
  if (agent.steps == null) return null
  const going = now - (agent.b ?? 0) < QUIET
  const items = steps(db, agent.id, going).map((it) => {
    if (it.kind !== 'agent' || !it.agent) return it
    const { agent: sent, ...out } = it,
      sub = db.get('select b, steps from agent where id = ?', sent)
    if (sub?.steps != null) {
      out.items = steps(db, sent, out.running && now - (sub.b ?? 0) < QUIET).filter((x) => x.kind !== 'ask')
      out.totals = total(out.items)
    }
    return out
  })
  if (going && items.length && !items.some((it) => it.running))
    // between steps (thinking, writing): the latest one is where it is
    items[items.length - 1] = { ...items.at(-1), running: true }
  return {
    id: agent.id,
    title: agent.title ?? null,
    a: items[0]?.at ?? agent.a,
    b: Math.max(items.at(-1)?.at ?? 0, agent.b ?? 0),
    going,
    cut: Math.max(0, agent.steps - items.length),
    totals: total(items),
    items,
    ...extra,
  }
}
const sum = (parts) =>
  parts.reduce((t, p) => {
    for (const k in p.totals) t[k] = (t[k] ?? 0) + p.totals[k]
    return t
  }, {})

/** a part in brief: its latest steps, none of them opened out */
const inBrief = (p) => ({
  ...p,
  cut: p.cut + Math.max(0, p.items.length - BRIEF),
  items: p.items.slice(-BRIEF).map(({ items, ...it }) => it),
})

/** the agents a run is made of: a fleet run's runs, those that built a feature, or the ones asked for by id */
function agentsOf(db, { ids = null, fleetRun = null, feature = null } = {}, now) {
  if (feature) {
    const f = db.get('select project_id from feature where id = ?', feature)
    if (!f) return null
    return {
      kind: 'feature',
      project: f.project_id,
      agents: db.all(
        "select a.*, r.lane, r.n from agent a join run r on r.id = a.run_id where r.feature_id = ? and a.kind = 'run' and a.a is not null order by a.a",
        feature,
      ),
    }
  }
  if (fleetRun) {
    const run = db.get('select * from fleet_run where id = ?', fleetRun)
    if (!run) return null
    return {
      kind: 'fleet',
      project: run.project_id,
      agents: db.all(
        "select a.*, r.lane, r.n from agent a left join run r on r.id = a.run_id where a.project_id = ? and a.fleet = 1 and a.kind = 'run' and a.a <= ? and coalesce(a.b, a.a) >= ? order by a.a",
        run.project_id,
        run.b ?? now,
        run.a,
      ),
    }
  }
  const agents = (ids ?? [])
    .map((id) => db.get('select * from agent where id = ?', id))
    .filter((a) => a?.a != null)
    .sort((x, y) => x.a - y.a)
  return agents.length ? { kind: agents[0].kind, project: agents[0].project_id, agents } : null
}
/** those of a run's agents whose steps have never been read into the database */
export const detailIds = (db, which, now = Date.now()) =>
  (agentsOf(db, which, now)?.agents ?? []).filter((a) => a.steps == null).map((a) => a.id)

export function detailView(db, which = {}, now = Date.now()) {
  const of = agentsOf(db, which, now)
  if (!of) return null
  const { kind, project, agents } = of
  const parts = agents
    .map((a) =>
      part(
        db,
        a,
        {
          sub: [a.feature ?? a.named, a.lane ? `${a.lane} run${a.n ? ` #${a.n}` : ''}` : null, a.model]
            .filter(Boolean)
            .join(' · '),
        },
        now,
      ),
    )
    .filter(Boolean)
    .map((p) => (which.brief ? inBrief(p) : p))
  const title = kind === 'fleet' || kind === 'feature' ? null : (parts.find((p) => p.title)?.title ?? null)
  return {
    exported: new Date(now).toISOString(),
    kind,
    title,
    project: db.get('select name from project where id = ?', project)?.name ?? '',
    projectId: project,
    a: Math.min(...parts.map((p) => p.a), now),
    b: Math.max(...parts.map((p) => p.b), 0),
    totals: sum(parts),
    parts,
  }
}
