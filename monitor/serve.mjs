#!/usr/bin/env node
// The Builder monitor: one process that reads every source into the database (monitor.mjs), serves the dashboard and
// the catalog (the pages under app/), the API (web/api.mjs) and the socket that pushes changes (web/live.mjs).
//   /            the dashboard · /d/<id> one of several · /catalog  the workshop the views are made in
//   /api/…       what the pages read · /api/live  the socket
//   npm run dev:all   (or: node monitor/serve.mjs [port])   start it, or say it is already running
//   --dev             for working on it (dev:all passes it): a page takes a change to a file under app/ as it is
//                     saved, with no reload by hand (app/lib/hot.js) — and dev:all runs this under node --watch, so
//                     a change under monitor/ starts it again and the open pages load again
//   npm run dev:stop  (or: node monitor/serve.mjs --stop)   stop the one that is running
// It listens on this machine only, and writes nowhere but its database (monitor/cli.mjs status says where that is). The
// one thing it starts is a terminal window, for a choice pressed on something that is waiting (fleets/waits.mjs).
import { banner } from './banner.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { readFileSync, statSync, readdirSync, watch as watchFiles } from 'node:fs'
import { join, normalize, extname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Store, configDir } from './core/store.mjs'
import { pass, watch, readersOf } from './monitor.mjs'
import { api } from './web/api.mjs'
import { ownersOf } from './web/owners.mjs'
import { feedsOf } from './web/states.mjs'
import { sampleDb } from './sample.mjs'
import { SocketHub } from './web/live.mjs'
import { approve, listed, using } from './dashboards/approval.mjs'
import { misfits } from './dashboards/misfits.mjs'
import { ownPage } from './web/asks.mjs'

const pages = join(import.meta.dirname, '..', 'app'),
  args = process.argv.slice(2),
  port = +args.find((a) => /^\d+$/.test(a)) || 4517,
  url = `http://localhost:${port}/`
const holder = () => {
  try {
    return execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(Number)
  } catch {
    return []
  }
}
if (args.includes('--stop')) {
  const pids = holder()
  // started under node --watch (dev:all), the one listening has a parent that would only start it again: that goes
  // first
  const over = (pid) => {
    try {
      const up = +execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).trim()
      return up > 1 && /--watch/.test(execFileSync('ps', ['-o', 'command=', '-p', String(up)], { encoding: 'utf8' }))
        ? up
        : 0
    } catch {
      return 0
    }
  }
  for (const pid of pids) {
    const up = over(pid)
    if (up)
      try {
        process.kill(up)
      } catch {
        /* already gone */
      }
  }
  for (const pid of pids)
    try {
      process.kill(pid)
    } catch {
      /* it went with its parent */
    }
  console.log(pids.length ? `stopped the builder monitor on port ${port}` : `nothing is running on port ${port}`)
  process.exit(0)
}
if (holder().length) {
  console.log(
    `the builder dashboard is already running → ${url}   (catalog: ${url}catalog · npm run dev:stop stops it)`,
  )
  process.exit(0)
}

let db
try {
  db = new Store()
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
const owners = ownersOf(db)
owners.projects.machine // named before any dashboard is made: ids come in that order
// by its address: named here, the type check would take every view for a part of the monitor (dev/tsconfig.json)
const { GRIDS } = await import(new URL('../app/lib/grids.js', import.meta.url).href)
let kept = null
try {
  kept = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'mockups', 'data', 'dashboard.json'), 'utf8'))
} catch {
  /* this machine kept none */
}
if (owners.dashboards.ensureFirst({ kept, start: GRIDS[0].layout }))
  console.log(
    kept
      ? 'the dashboard this machine had (mockups/data/dashboard.json) is now in the database'
      : 'made the first dashboard',
  )
const vizOf = (all) =>
  all.map(({ id, name, title, scope, question, options, fit, bare, live, approved }) => ({
    id,
    name,
    title,
    scope,
    question,
    options,
    fit,
    bare: !!bare,
    live: !!live,
    approved: !!approved,
  }))
const allowed = (viz) => viz === 'empty' || vizzes.some((v) => v.id === viz && v.approved) // what a panel can be given
let views = await listed()
const misfit = misfits(() => views),
  vizzes = vizOf(views),
  presets = [...GRIDS]
const listAgain = async () => {
  views = await listed(Date.now())
  vizzes.splice(0, vizzes.length, ...vizOf(views))
}
const readers = readersOf(owners, { configDir: configDir() })
const states = feedsOf(db, { agents: owners.agents, sessions: () => readers.sessions.now() }),
  sockets = new SocketHub(db, states),
  handle = api(owners, {
    misfit,
    vizzes,
    presets,
    allowed,
    states,
    transcripts: readers.transcripts,
    onState: sockets.moved.bind(sockets),
  })
sockets.start()

// --dev: every page is told of each file saved under app/, over one long answer that stays open (/dev/changes)
const DEV = args.includes('--dev'),
  told = new Set()
// A change is a file whose time of writing moved — not an event alone: a busy disk (a fleet starting) sends events for
// files nobody wrote, and a page must not load again for those.
const BOOT = DEV
  ? String(
      Math.max(
        .../** @type {string[]} */ (readdirSync(import.meta.dirname, { recursive: true }))
          .filter((f) => f.endsWith('.mjs'))
          .map((f) => statSync(join(import.meta.dirname, f)).mtimeMs),
      ),
    )
  : '' // this monitor's own code, as it was started: a page loads again only when it meets a newer one
if (DEV) {
  let soon = null,
    saved = new Set()
  const wrote = new Map(),
    moved = (name) => {
      let t = 0
      try {
        t = statSync(join(pages, name)).mtimeMs
      } catch {
        /* gone: that is a change too */
      }
      const was = wrote.get(name)
      wrote.set(name, t)
      return was === undefined ? Date.now() - t < 5000 : was !== t
    }
  // the list of views and the ready-made dashboards are read again here, so the monitor need not start again for them
  const again = async (path) => {
    try {
      if (/^views\/(\w+|.+\/view)\.js$/.test(path)) await listAgain()
      if (path === 'lib/grids.js')
        presets.splice(0, presets.length, ...(await import(`../app/lib/grids.js?at=${Date.now()}`)).GRIDS)
    } catch (e) {
      console.error(`monitor: ${path} could not be read again —`, e.message)
    }
  }
  watchFiles(pages, { recursive: true }, (_, name) => {
    if (!name || /(^|[/\\])(\.|data[/\\])|~$|\.test\.mjs$/.test(name)) return
    name = name.replaceAll('\\', '/')
    if (!moved(name)) return
    saved.add(name)
    clearTimeout(soon)
    soon = setTimeout(async () => {
      const paths = [...saved]
      saved = new Set()
      for (const path of paths) await again(path)
      for (const path of paths) for (const res of told) res.write(`data: ${JSON.stringify({ path })}\n\n`)
    }, 60) // an editor's save is several events: one telling
  })
}
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}
// The sample records are made when first asked for and again every few minutes, so what is "running now" in them stays
// so.
let sample = null
const sampled = () => {
  if (!sample || Date.now() - sample.at > 180000) {
    try {
      sample?.db.close()
    } catch {
      /* already closed */
    }
    const sdb = sampleDb()
    sample = { at: Date.now(), db: sdb, handle: api(ownersOf(sdb), { vizzes, presets, allowed }) }
  }
  return sample.handle
}
// Approving a view from the catalog (dashboards/approval.mjs): asked for, how many panels have the view; sent by a page
// of this monitor, the mark is written in views/approved.js — and the list read again at once, so a panel can be given
// the view.
async function approval(req, res, at) {
  const say = (status, d) =>
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(d))
  if (req.method === 'GET') {
    const id = at.searchParams.get('id') ?? '',
      v = (await listed(Date.now())).find((s) => s.id === id)
    return v ? say(200, { approved: !!v.approved, ...using(db, id) }) : say(404, { error: 'no such view' })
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
    join(pages, 'views', 'approved.js'),
    vizzes.find((v) => v.id === b.id)?.name,
    b.approved,
    vizzes.map((v) => v.name),
  )
  if (status === 200) await listAgain()
  say(status, said)
}

const serve = async (req, res) => {
  const at = new URL(req.url, 'http://x'),
    path = normalize(decodeURIComponent(at.pathname)).replace(/^(\.\.[/\\])+/, '')
  if (path.startsWith('/sample/api')) {
    // the catalog's sample records: the same API over a made-up machine (sample.mjs), read only
    if (req.method !== 'GET') return res.writeHead(405).end()
    const u = new URL(at)
    u.pathname = at.pathname.slice(7)
    if ((await sampled()(req, res, u)) !== false) return
    return res.writeHead(404).end('not found')
  }
  if (path.startsWith('/api')) {
    if ((await handle(req, res, at)) !== false) return
    return res.writeHead(404).end('not found')
  }
  if (DEV && path === '/dev/approval') return approval(req, res, at)
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (DEV && path === '/dev/changes') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' })
    res.write(`retry: 400\nevent: boot\ndata: ${BOOT}\n\n`)
    told.add(res)
    req.on('close', () => told.delete(res))
    return
  }
  const file = join(
    pages,
    path === '/' || /^\/d\/[\w-]+\/?$/.test(path) ? 'index.html' : /^\/catalog\/?$/.test(path) ? 'catalog.html' : path,
  )
  if (!file.startsWith(pages) || /[/\\]data[/\\]/.test(file.slice(pages.length))) return res.writeHead(403).end()
  let body
  try {
    body = await readFile(file)
  } catch {
    return res.writeHead(404).end('not found')
  } // read first: a missing file must not answer twice
  // a view that was saved is asked for again by another name (?at=, lib/hot.js), and so must be the files it is made
  // of, or the page would keep the ones it has
  const again = DEV && /^\d+$/.test(at.searchParams.get('at') ?? '') && /^\/views\/.+\.js$/.test(path)
  if (again)
    body = String(body).replace(/((?:from |import\()')(\.\/[^'?]+\.js)'/g, `$1$2?at=${at.searchParams.get('at')}'`)
  if (DEV && extname(file) === '.html')
    // the page listens for changes
    body = Buffer.concat([body, Buffer.from('\n<script type="module" src="/lib/hot.js"></script>\n')])
  res
    .writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    .end(body)
}
// One request going wrong is that request's problem: it is answered 500 and written down, and the monitor keeps
// serving.
const safely = (req, res) =>
  serve(req, res).catch((e) => {
    console.error(`${req.method} ${req.url}: ${e.stack ?? e}`)
    try {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    } catch {
      /* the connection is gone */
    }
  })

// Both loopback addresses, so localhost works whichever one the browser tries first — and nothing off this machine.
let up = 0
for (const host of ['127.0.0.1', '::1']) {
  const server = createServer(safely)
  server.on('upgrade', (req, socket) => {
    if (new URL(req.url, 'http://x').pathname === '/api/live') sockets.upgrade(req, socket)
    else socket.end('HTTP/1.1 404 Not Found\r\n\r\n')
  })
  server.on('error', (/** @type {NodeJS.ErrnoException} */ e) => {
    if (e.code !== 'EADDRNOTAVAIL' && e.code !== 'EADDRINUSE') throw e
  }) // a machine without IPv6 still serves on the other
  server.listen(port, host, () => {
    if (!up++) start()
  })
}
async function start() {
  await banner({ url, db: db.path }) // the mark and where to open it (monitor/banner.mjs)
  const first = !db.meta('last_pass'),
    last = +db.meta('last_pass')
  // a stretch it was not running for is written down, so a view can show what it does not know (a reading it never
  // took)
  if (last && Date.now() - last > 90000) {
    let off = []
    try {
      off = JSON.parse(db.meta('off') ?? '[]')
    } catch {}
    off.push([last, Date.now()])
    db.meta('off', JSON.stringify(off.slice(-200)))
  }
  if (first) console.log('reading every transcript and fleet record for the first time: about a minute…')
  setTimeout(() => {
    const r = pass(owners, readers)
    if (first || r.changes)
      console.log(
        `read ${r.read} sessions and ${r.fleets} projects' fleet records: ${r.changes} changes in ${(r.ms / 1000).toFixed(1)} s`,
      )
    watch(owners, readers)
  }, 50)
}
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    try {
      for (const res of told) res.end()
      sockets.stop()
      db.close()
    } catch {}
    process.exit(0)
  })
