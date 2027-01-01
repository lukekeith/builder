// What the steps of a transcript come to, for the KPIs that count them: how many steps, how many failed, the test runs,
// the lines written and the files changed, by ten minutes; and when the person asked for something. A step is a step of
// the detail view (detail.mjs readDetail), so a figure and the list it can be checked against agree.
//
//   tallyOf(did) what readDetail gave → { cells: [[step, steps, failed, tests, added]], touched: [[step, file]], asked:
//   [at] }
//   writeTally(db, id, did, from) keep it, in place of what was kept for that transcript; from: the first item that
//   changed
//   keep(db, projects, { ms })  read in full what was not, a little at a time, while its transcript is still there
import { detailOf } from './transcripts.mjs'

const STEP = 600000,
  SAID = new Set(['ask', 'say'])
export function tallyOf(did) {
  const cells = new Map(),
    touched = new Set(),
    asked = new Set()
  for (const it of did.items) {
    if (it.kind === 'ask') asked.add(it.at)
    if (SAID.has(it.kind)) continue
    const step = Math.floor(it.at / STEP),
      c = cells.get(step) ?? cells.set(step, [step, 0, 0, 0, 0]).get(step)
    c[1]++
    if (it.failed) c[2]++
    if (it.kind === 'tests') c[3]++
    for (const f of it.kind === 'edit'
      ? it.failed || it.running
        ? []
        : [it]
      : it.kind === 'read'
        ? []
        : (it.files ?? [])) {
      c[4] += f.added ?? 0
      if (f.file) touched.add(`${step}|${f.file}`)
    }
  }
  return {
    cells: [...cells.values()],
    touched: [...touched].map((t) => {
      const i = t.indexOf('|')
      return [+t.slice(0, i), t.slice(i + 1)]
    }),
    asked: [...asked],
  }
}
export function writeTally(db, id, did, from = 0) {
  // an item that changed changes its own ten minutes, and nothing before the earliest of them
  const step =
    from && did ? did.items.slice(from).reduce((n, it) => Math.min(n, Math.floor(it.at / STEP)), Infinity) : -1
  if (step === Infinity) return
  for (const t of ['tally', 'touched']) db.run(`delete from ${t} where agent_id = ? and step >= ?`, id, step)
  db.run('delete from asked where agent_id = ? and at >= ?', id, step * STEP)
  const t = did
    ? tallyOf({ items: step < 0 ? did.items : did.items.filter((it) => it.at >= step * STEP) })
    : { cells: [], touched: [], asked: [] }
  for (const c of t.cells)
    db.run('insert into tally (agent_id, step, steps, failed, tests, added) values (?, ?, ?, ?, ?, ?)', id, ...c)
  for (const [step, file] of t.touched)
    db.run('insert into touched (agent_id, step, file) values (?, ?, ?)', id, step, file)
  for (const at of t.asked) db.run('insert into asked (agent_id, at) values (?, ?)', id, at)
  db.run('update agent set tallied = 1 where id = ?', id)
}
/**
 * Sessions known only by when they were at work (a first reading takes no more than that, to be quick) are read in
 * full:
 * their steps, their cost and these tallies, so that nothing is lost when Claude Code deletes the transcript. The
 * oldest first, for they go first. As many as fit in ms; returns how many agents have not been counted yet.
 */
export function keep(db, projects, { ms = 250 } = {}) {
  const todo = db.all(
      "select case when instr(id, '/') then substr(id, 1, instr(id, '/') - 1) else id end sid, max(b) t from agent where steps is null and lost is null and b is not null group by 1 order by t",
    ),
    began = Date.now()
  for (const { sid } of todo) {
    try {
      detailOf(db, projects, sid)
    } catch {
      /* too big to hold, or not to be read: as if it were gone */
    }
    db.run(
      'update agent set lost = 1, tallied = coalesce(tallied, 0) where steps is null and (id = ? or substr(id, 1, ?) = ?)',
      sid,
      sid.length + 1,
      `${sid}/`,
    )
    if (Date.now() - began > ms) break
  }
  return db.get('select count(*) n from agent where tallied is null and b is not null').n
}
