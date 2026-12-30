// Approving a view from the catalog: the mark is `approved: true` in mockups/lib/scenes.js, which is Builder's own list
// of views — so approving one is a change to that file, to be committed like any other. Only the monitor started for
// development does it (serve.mjs, --dev).
//
//   marked(text, id, on)         the file's text with the view's mark put in or taken out; null: no such view
//   approve(file, id, on)        does it, after making sure nothing else would change → { id, approved } or { error, status }
//   using(db, id)                { panels, dashboards }: where the view is on this machine's dashboards
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const MARK = / approved: true,|, approved: true(?=\s*\})/ // in the middle of an entry, or at its end
export function marked(text, id, on) {
  const at = text.indexOf(`id: '${id}'`)
  if (!/^[\w-]+$/.test(id) || at < 0) return null
  const next = text.indexOf("{ n: '", at), end = next < 0 ? text.length : next // the entry: up to where the next begins
  const entry = text.slice(at, end), had = MARK.test(entry)
  if (had === on) return text
  const scope = /scope: '\w+'(,?)/.exec(entry)
  if (!scope) return null
  const cut = scope.index + scope[0].length, to = on ? entry.slice(0, cut) + (scope[1] ? ' approved: true,' : ', approved: true') + entry.slice(cut) : entry.replace(MARK, '')
  return text.slice(0, at) + to + text.slice(end)
}

const read = async (file, n) => (await import(`${pathToFileURL(file).href}?n=${n}`)).SCENES
let n = Date.now()
export async function approve(file, id, on) {
  const text = readFileSync(file, 'utf8'), next = marked(text, id, on)
  if (next == null) return { status: 404, error: 'no such view' }
  if (next === text) return { id, approved: on }
  const beside = join(dirname(file), `.scenes.${process.pid}.mjs`) // a name the watcher of saved files passes over
  writeFileSync(beside, next)
  try {
    const was = await read(file, ++n), now = await read(beside, ++n), want = was.map((s) => (s.id === id ? { ...s, approved: on } : s))
    const plain = (l) => JSON.stringify(l.map((s) => { const { approved, ...rest } = s; return [!!approved, rest] }))
    if (plain(now) !== plain(want) || readFileSync(file, 'utf8') !== text) return { status: 409, error: 'the list of views could not be changed safely: edit mockups/lib/scenes.js by hand' }
    renameSync(beside, file)
    return { id, approved: on }
  } catch (e) {
    return { status: 409, error: `the list of views could not be read: ${e.message}` }
  } finally { rmSync(beside, { force: true }) }
}
export const using = (db, id) => ({ ...db.get('select count(*) panels, count(distinct dashboard_id) dashboards from panel where viz = ?', id) })
