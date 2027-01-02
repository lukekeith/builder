// Builder's own list of views, as the monitor reads it, and approving one from the catalog: its name is put in
// app/views/approved.js or taken out — a change to that file, to be committed like any other. Only the monitor
// started for development does it (serve.mjs, --dev).
//
//   listed(at)                   the views, each with `approved`. at: something new each time, to read the files again
//   marked(text, name, on)       the file's text with the view put in or taken out; null: it is not written as expected
//   approve(file, name, on, names)   does it, for one of the views there are (names), after making sure nothing else
//                                would change → { approved } or { error, status }
//   using(db, id)                { panels, dashboards }: where the view is on this machine's dashboards
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function listed(at = null) {
  const from = async (path) => import(`../../app/views/${path}${at == null ? '' : `?at=${at}`}`)
  const { VIEWS } = await from('index.js'),
    { approved } = await from('approved.js')
  return Promise.all(
    Object.keys(VIEWS).map(async (name) => ({
      ...(at == null ? VIEWS[name] : (await from(`${name}/view.js`)).default),
      approved: approved.includes(name),
    })),
  )
}

export function marked(text, name, on) {
  const [, before, lines, after] =
    /^([\s\S]*export const approved = \[\n)((?: {2}'[\w-]+',\n)*)(\]\n)$/.exec(text) ?? []
  if (before == null || !/^[\w-]+$/.test(name)) return null
  const names = [...lines.matchAll(/'([\w-]+)'/g)].map((m) => m[1]),
    next = on ? [...new Set([...names, name])].sort() : names.filter((x) => x !== name)
  return names.includes(name) === on ? text : before + next.map((x) => `  '${x}',\n`).join('') + after
}

let n = Date.now()
const read = async (file) => (await import(`${pathToFileURL(file).href}?n=${++n}`)).approved
export async function approve(file, name, on, names) {
  if (!names.includes(name)) return { status: 404, error: 'no such view' }
  const text = readFileSync(file, 'utf8'),
    next = marked(text, name, on),
    no = {
      status: 409,
      error: 'the list of approved views could not be changed safely: edit app/views/approved.js by hand',
    }
  if (next == null) return no
  if (next === text) return { approved: on }
  const beside = join(dirname(file), `.approved.${process.pid}.mjs`) // a name the watcher of saved files passes over
  writeFileSync(beside, next)
  try {
    const was = await read(file),
      now = await read(beside),
      want = on ? [...was, name] : was.filter((x) => x !== name)
    if ([...now].sort().join() !== want.sort().join() || readFileSync(file, 'utf8') !== text) return no
    renameSync(beside, file)
    return { approved: on }
  } catch (e) {
    return { status: 409, error: `the list of approved views could not be read: ${e.message}` }
  } finally {
    rmSync(beside, { force: true })
  }
}
export const using = (db, id) => ({
  ...db.get('select count(*) panels, count(distinct dashboard_id) dashboards from panel where viz = ?', id),
})
