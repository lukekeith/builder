// What the steps of a transcript come to, for the KPIs that count them: how many steps, how many failed, the test runs,
// the lines written and the files changed, by ten minutes; and when the person asked for something. A step is a step of
// the detail view (detail.mjs readDetail), so a figure and the list it can be checked against agree.
//
//   tallyOf(did)                 what readDetail gave → { cells: [[step, steps, failed, tests, added]], touched: [[step, file]], asked: [at] }
//   writeTally(db, id, did, from)   keep it, in place of what was kept for that transcript; from: the first item that changed
//   backfill(db, { ms })         transcripts read before there were tallies: as many as fit in ms, and those that have grown. Returns how many never were
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readDetail } from '../detail.mjs'

const STEP = 600000, SAID = new Set(['ask', 'say'])
export function tallyOf(did) {
  const cells = new Map(), touched = new Set(), asked = new Set()
  for (const it of did.items) {
    if (it.kind === 'ask') asked.add(it.at)
    if (SAID.has(it.kind)) continue
    const step = Math.floor(it.at / STEP), c = cells.get(step) ?? cells.set(step, [step, 0, 0, 0, 0]).get(step)
    c[1]++
    if (it.failed) c[2]++
    if (it.kind === 'tests') c[3]++
    for (const f of it.kind === 'edit' ? (it.failed || it.running ? [] : [it]) : it.kind === 'read' ? [] : it.files ?? []) { c[4] += f.added ?? 0; if (f.file) touched.add(`${step}|${f.file}`) }
  }
  return { cells: [...cells.values()], touched: [...touched].map((t) => { const i = t.indexOf('|'); return [+t.slice(0, i), t.slice(i + 1)] }), asked: [...asked] }
}
export function writeTally(db, id, did, from = 0) {
  // an item that changed changes its own ten minutes, and nothing before the earliest of them
  const step = from && did ? did.items.slice(from).reduce((n, it) => Math.min(n, Math.floor(it.at / STEP)), Infinity) : -1
  if (step === Infinity) return
  for (const t of ['tally', 'touched']) db.run(`delete from ${t} where agent_id = ? and step >= ?`, id, step)
  db.run('delete from asked where agent_id = ? and at >= ?', id, step * STEP)
  const t = did ? tallyOf({ items: step < 0 ? did.items : did.items.filter((it) => it.at >= step * STEP) }) : { cells: [], touched: [], asked: [] }
  for (const c of t.cells) db.run('insert into tally (agent_id, step, steps, failed, tests, added) values (?, ?, ?, ?, ?, ?)', id, ...c)
  for (const [step, file] of t.touched) db.run('insert into touched (agent_id, step, file) values (?, ?, ?)', id, step, file)
  for (const at of t.asked) db.run('insert into asked (agent_id, at) values (?, ?)', id, at)
  db.run('update agent set tallied = 1 where id = ?', id)
}
export function backfill(db, { ms = 250 } = {}) {
  const todo = db.all('select id, tallied from agent where (tallied is null or tallied = 2) and b is not null order by b desc')
  const began = Date.now(), tops = new Map(db.all("select path from source_pos where path like '%.jsonl'").map((r) => [r.path.slice(r.path.lastIndexOf('/') + 1, -6), r.path]))
  let done = 0, left = todo.filter((r) => r.tallied == null).length
  for (const { id, tallied } of todo) {
    if (done && Date.now() - began > ms) break
    const cut = id.indexOf('/'), top = tops.get(cut < 0 ? id : id.slice(0, cut)), file = !top || cut < 0 ? top : join(top.slice(0, -6), 'subagents', `${id.slice(cut + 1)}.jsonl`)
    let did
    try { did = file ? readDetail(readFileSync(file, 'utf8')) : undefined } catch { /* gone, or too big to hold */ }
    if (did === undefined) db.run('update agent set tallied = 0 where id = ?', id); else db.tx(() => writeTally(db, id, did))
    done++; if (tallied == null) left--
  }
  return left
}
