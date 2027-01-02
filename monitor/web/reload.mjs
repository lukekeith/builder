// For working on the monitor's pages (--dev): every page is told of each file saved under app/, over one long answer
// that stays open (/dev/changes), and a view is approved from the catalog (/dev/approval).
//
//   new Reload(onSaved)   onSaved(path): what is read again before the pages are told of it
//     start() watches app/ · changes(req, res) one page listening · stop() ends the watching, its wait and the pages
//   approval(req, res, at, { store, vizzes, listAgain })
import { statSync, readdirSync, watch as watchFiles } from 'node:fs'
import { join } from 'node:path'
import { approve, listed, using } from '../dashboards/approval.mjs'
import { ownPage } from './asks.mjs'
import { PAGES } from './files.mjs'

const MONITOR = join(import.meta.dirname, '..')

// this monitor's own code, as it was started: a page loads again only when it meets a newer one
const newest = () =>
  String(
    Math.max(
      .../** @type {string[]} */ (readdirSync(MONITOR, { recursive: true }))
        .filter((f) => f.endsWith('.mjs'))
        .map((f) => statSync(join(MONITOR, f)).mtimeMs),
    ),
  )

export class Reload {
  #onSaved
  #boot = ''
  #told = new Set()
  #watcher = null
  #due = null
  #saved = new Set()
  /** path → when it was last written */
  #wrote = new Map()

  constructor(onSaved) {
    this.#onSaved = onSaved
  }

  start() {
    if (this.#watcher) return
    this.#boot = newest()
    this.#watcher = watchFiles(PAGES, { recursive: true }, (_, name) => {
      if (!name || /(^|[/\\])(\.|data[/\\])|~$|\.test\.mjs$/.test(name)) return
      name = name.replaceAll('\\', '/')
      if (!this.#moved(name)) return
      this.#saved.add(name)
      clearTimeout(this.#due)
      this.#due = setTimeout(() => this.#tell(), 60) // an editor's save is several events: one telling
    })
  }

  // A change is a file whose time of writing moved — not an event alone: a busy disk (a fleet starting) sends events
  // for files nobody wrote, and a page must not load again for those.
  #moved(name) {
    let t = 0
    try {
      t = statSync(join(PAGES, name)).mtimeMs
    } catch {
      /* gone: that is a change too */
    }
    const was = this.#wrote.get(name)
    this.#wrote.set(name, t)
    return was === undefined ? Date.now() - t < 5000 : was !== t
  }

  async #tell() {
    const paths = [...this.#saved]
    this.#saved.clear()
    for (const path of paths) await this.#onSaved(path)
    for (const path of paths) for (const res of this.#told) res.write(`data: ${JSON.stringify({ path })}\n\n`)
  }

  changes(req, res) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' })
    res.write(`retry: 400\nevent: boot\ndata: ${this.#boot}\n\n`)
    this.#told.add(res)
    req.on('close', () => this.#told.delete(res))
  }

  stop() {
    this.#watcher?.close()
    this.#watcher = null
    clearTimeout(this.#due)
    this.#saved.clear()
    for (const res of this.#told) res.end()
    this.#told.clear()
  }
}

// Approving a view from the catalog (dashboards/approval.mjs): asked for, how many panels have the view; sent by a page
// of this monitor, the mark is written in views/approved.js — and the list read again at once, so a panel can be given
// the view.
export async function approval(req, res, at, { store, vizzes, listAgain }) {
  const say = (status, d) =>
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(d))
  if (req.method === 'GET') {
    const id = at.searchParams.get('id') ?? '',
      v = (await listed(Date.now())).find((s) => s.id === id)
    return v ? say(200, { approved: !!v.approved, ...using(store, id) }) : say(404, { error: 'no such view' })
  }
  if (req.method !== 'POST') return say(405, { error: 'GET or POST' })
  if (!ownPage(req)) return say(403, { error: 'only from the catalog' })
  let text = ''
  for await (const part of req) {
    text += part
    if (text.length > 1000) return say(413, { error: 'too much' })
  }
  let b
  try {
    b = JSON.parse(text)
  } catch {
    return say(400, { error: 'JSON' })
  }
  if (typeof b?.id !== 'string' || typeof b.approved !== 'boolean') return say(400, { error: 'id and approved' })
  const { status = 200, ...said } = await approve(
    join(PAGES, 'views', 'approved.js'),
    vizzes.find((v) => v.id === b.id)?.name,
    b.approved,
    vizzes.map((v) => v.name),
  )
  if (status === 200) await listAgain()
  say(status, said)
}
