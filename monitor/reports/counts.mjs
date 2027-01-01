// What can be counted and is not time, money or tokens, for the treemap (kpis.mjs focusOf): what each thing was,
// when, and whose. Over a period it comes to what its KPI says (kpis.mjs), but for the failed steps, whose KPI is a
// share.
//
//   countsOf(db, { who, names, cuts, now, from, fine, only })  → { events, whole, since, reading }
//       who, names  the agents and the projects (tokens.mjs about, projectNames) · cuts: the stretches of time [a, b]
//       events      [[key, t, whose, how many]] · whole: [[key, i, whose, how many]], for the i-th of cuts as a whole
//       fine        each at its own moment, and nothing worked out for a stretch as a whole (hours.mjs)
//       only        the one figure that is wanted, or all of them
//       since       { key: from when it is on record } · from(t): what is known of before the first reading
//       reading     those still being counted for the first time: none is said of them till then
//
//   files-changed   different files. One that several changed is shared out evenly among them, so that any grouping
//                   adds up to how many there were
//   tasks-done      a plan task once, for the agent that was last at it
//   features-landed · fleet-runs   known by their project (and feature) alone
const TEN = 600000,
  TALLIED = { 'lines-added': 'added', 'test-runs': 'tests', 'failed-steps': 'failed' }
const earliest = (list) => list.reduce((m, [, t]) => Math.min(m, t), Infinity)

export function countsOf(db, { who, names, cuts, now, from, fine = false, only = null }) {
  const events = [],
    whole = [],
    since = {},
    reading = [],
    wanted = (key) => !only || only === key
  const oldest = Math.min(...cuts.map((c) => c[0])),
    edges = cuts.flat()
  /** list: [[id, t, n]], of agents */
  const add = (key, make, start = null) => {
    if (!wanted(key)) return
    const list = make(),
      first = start ?? from(earliest(list))
    since[key] = first
    for (const [id, t, n] of list) if (t > oldest && who.has(id)) events.push([key, t, who.get(id), n])
  }
  const started = db.all('select id, kind, a from agent where a is not null')
  const began = started.reduce((m, r) => Math.min(m, r.a), Infinity)
  add('sessions', () => started.filter((r) => r.kind === 'session').map((r) => [r.id, r.a, 1]), from(began))
  add('agent-runs', () => started.filter((r) => r.kind !== 'session').map((r) => [r.id, r.a, 1]), from(began))
  add(
    'tool-calls',
    () =>
      db.all('select agent_id id, a, bins from stretch where bins is not null').flatMap((s) => {
        const b = JSON.parse(s.bins),
          last = s.a + b[b.length - 2] * 30000
        if (last <= oldest) return []
        // all of it on one side of where every stretch of time begins and ends: it is one
        if (!fine && !edges.some((e) => e >= s.a && e < last))
          return [[s.id, last, b.reduce((n, v, i) => n + (i % 2 ? v : 0), 0)]]
        return Array.from({ length: b.length / 2 }, (_, i) => [s.id, s.a + b[i * 2] * 30000, b[i * 2 + 1]])
      }),
    from(began),
  )
  // the same task given to a second agent is still one; one just heard from may still be at it
  const tasks = new Map()
  if (wanted('tasks-done'))
    for (const r of db.all(
      "select id, project_id p, feature f, parent_id parent, task, b from agent where role = 'implement' and task is not null and b is not null order by b",
    ))
      if (now - r.b > 120000) tasks.set(`${r.p}|${r.f ?? r.parent}|${r.task}`, [r.id, r.b, 1])
  add('tasks-done', () => [...tasks.values()])

  const known = (key, sql) => {
    if (!wanted(key)) return
    const rows = db.all(sql)
    since[key] = earliest(rows.map((r) => [0, r.t]))
    for (const r of rows)
      if (names.has(r.p)) events.push([key, r.t, { project: names.get(r.p), feature: r.f ?? null }, 1])
  }
  known('features-landed', 'select project_id p, name f, landed_at t from feature where landed_at is not null')
  known('fleet-runs', 'select project_id p, a t from fleet_run')

  if (+(db.meta('untallied') ?? 0) > 0)
    return { events, whole, since, reading: [...Object.keys(TALLIED), 'files-changed'] }
  for (const [key, col] of Object.entries(TALLIED))
    add(key, () =>
      db.all(`select agent_id id, step, ${col} n from tally where ${col} > 0`).map((r) => [r.id, r.step * TEN, r.n]),
    )
  if (fine || !wanted('files-changed')) return { events, whole, since, reading }
  const files = db
    .all('select t.agent_id id, t.step, t.file, a.project_id p from touched t join agent a on a.id = t.agent_id')
    .map((r) => ({ id: r.id, t: r.step * TEN, k: `${r.p}|${r.file}` }))
  since['files-changed'] = from(earliest(files.map((f) => [0, f.t])))
  cuts.forEach(([a, b], i) => {
    const by = new Map(),
      each = new Map()
    for (const f of files)
      if (f.t > a && f.t <= b && who.has(f.id)) (by.get(f.k) ?? by.set(f.k, new Set()).get(f.k)).add(f.id)
    for (const ids of by.values()) for (const id of ids) each.set(id, (each.get(id) ?? 0) + 1 / ids.size)
    for (const [id, n] of each) whole.push(['files-changed', i, who.get(id), n])
  })
  return { events, whole, since, reading }
}
