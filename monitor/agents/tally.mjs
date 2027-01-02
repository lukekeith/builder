// What the steps of a transcript come to, for the KPIs that count them: how many steps, how many failed, the test runs,
// the lines written and the files changed, by ten minutes; and when the person asked for something. A step is a step of
// the detail view (detail.mjs readDetail), so a figure and the list it can be checked against agree.
//
//   tallyOf(did) what readDetail gave → { cells: [[step, steps, failed, tests, added]], touched: [[step, file]], asked:
//   [at] }
//   writeTally(db, id, did, from) keep it, in place of what was kept for that transcript; from: the first item that
//   changed. The owner's alone to call (index.mjs)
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
  db.run('delete from tally where agent_id = ? and step >= ?', id, step)
  db.run('delete from touched where agent_id = ? and step >= ?', id, step)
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
