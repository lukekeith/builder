// The monitor on the web: the pages under app/, the API (api.mjs) over the monitor's records and over the catalog's
// sample records, the socket that pushes changes (live.mjs) and, for development, the reload (reload.mjs). It listens
// on this machine only.
//
//   new Server({ port, dev, owners, feeds, hub, transcripts })   port: 0 for one nobody has
//     start() → listens; false where neither address could be   stop() → ends both, their connections and what it made
//     url     where it is
import { createServer } from 'node:http'
import { normalize } from 'node:path'
import { api } from './api.mjs'
import { ownersOf } from './owners.mjs'
import { sendFile } from './files.mjs'
import { Reload, approval } from './reload.mjs'
import { listed } from '../dashboards/approval.mjs'
import { misfits } from '../dashboards/misfits.mjs'
import { sampleDb } from '../sample.mjs'

// by its address: named here, the type check would take every view for a part of the monitor (dev/tsconfig.json)
export const { GRIDS } = await import(new URL('../../app/lib/grids.js', import.meta.url).href)

const SAMPLE_FOR = 180000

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

export class Server {
  #port
  #dev
  #owners
  #feeds
  #hub
  #transcripts
  #servers = []
  #starting = null
  #stopped = false
  #handle
  #sample = null
  #reload
  // what there is to give a panel, and the ready-made dashboards: filled in place, for the API holds on to them
  #views = []
  /** @type {any} */
  #vizzes = []
  #presets = [...GRIDS]

  constructor({ port, dev = false, owners, feeds, hub, transcripts }) {
    this.#port = port
    this.#dev = dev
    this.#owners = owners
    this.#feeds = feeds
    this.#hub = hub
    this.#transcripts = transcripts
    if (dev) this.#reload = new Reload((path) => this.#again(path))
  }

  get url() {
    return `http://localhost:${this.#port}/`
  }

  start() {
    return (this.#starting ??= this.#begin())
  }

  async #begin() {
    await this.#listAgain(null)
    if (this.#stopped) return false
    this.#handle = api(this.#owners, {
      misfit: misfits(() => this.#views),
      vizzes: this.#vizzes,
      presets: this.#presets,
      allowed: this.#allowed,
      states: this.#feeds,
      transcripts: this.#transcripts,
      onState: this.#hub.moved.bind(this.#hub),
    })
    this.#reload?.start()
    // Both loopback addresses, so localhost works whichever one the browser tries first — and nothing off this machine.
    for (const host of ['127.0.0.1', '::1']) {
      const server = await this.#listen(host)
      if (!server) continue
      this.#servers.push(server)
      this.#port = /** @type {import('node:net').AddressInfo} */ (server.address()).port
    }
    if (!this.#servers.length) this.#reload?.stop()
    return this.#servers.length > 0
  }

  #listen(host) {
    const server = createServer(this.#safely)
    server.on('upgrade', (req, socket) => {
      if (new URL(req.url, 'http://x').pathname === '/api/live') this.#hub.upgrade(req, socket)
      else socket.end('HTTP/1.1 404 Not Found\r\n\r\n')
    })
    return new Promise((done) => {
      server.on('error', (/** @type {NodeJS.ErrnoException} */ e) => {
        if (e.code !== 'EADDRNOTAVAIL' && e.code !== 'EADDRINUSE') throw e
        done(null) // a machine without IPv6 still serves on the other
      })
      server.listen(this.#port, host, () => done(server))
    })
  }

  // a socket that was upgraded is the hub's to close: it is not waited for here
  async stop() {
    this.#stopped = true
    await this.#starting?.catch(() => {})
    this.#reload?.stop()
    for (const server of this.#servers.splice(0)) {
      server.close()
      server.closeAllConnections()
    }
    this.#sample?.store.close()
    this.#sample = null
  }

  #allowed = (viz) => viz === 'empty' || this.#vizzes.some((v) => v.id === viz && v.approved) // what a panel can be given

  async #listAgain(at = Date.now()) {
    this.#views = await listed(at)
    this.#vizzes.splice(0, this.#vizzes.length, ...vizOf(this.#views))
  }

  // the list of views and the ready-made dashboards are read again here, so the monitor need not start again for them
  async #again(path) {
    try {
      if (/^views\/(\w+|.+\/view)\.js$/.test(path)) await this.#listAgain()
      if (path === 'lib/grids.js')
        this.#presets.splice(
          0,
          this.#presets.length,
          ...(await import(`../../app/lib/grids.js?at=${Date.now()}`)).GRIDS,
        )
    } catch (e) {
      console.error(`monitor: ${path} could not be read again —`, e.message)
    }
  }

  // The sample records are made when first asked for and again every few minutes, so what is "running now" in them
  // stays so.
  #sampled() {
    if (!this.#sample || Date.now() - this.#sample.at > SAMPLE_FOR) {
      this.#sample?.store.close()
      const store = sampleDb()
      const handle = api(ownersOf(store), { vizzes: this.#vizzes, presets: this.#presets, allowed: this.#allowed })
      this.#sample = { at: Date.now(), store, handle }
    }
    return this.#sample.handle
  }

  async #serve(req, res) {
    const at = new URL(req.url, 'http://x'),
      path = normalize(decodeURIComponent(at.pathname)).replace(/^(\.\.[/\\])+/, '')
    if (path.startsWith('/sample/api')) {
      // the catalog's sample records: the same API over a made-up machine (sample.mjs), read only
      if (req.method !== 'GET') return res.writeHead(405).end()
      const u = new URL(at)
      u.pathname = at.pathname.slice(7)
      if ((await this.#sampled()(req, res, u)) !== false) return
      return res.writeHead(404).end('not found')
    }
    if (path.startsWith('/api')) {
      if ((await this.#handle(req, res, at)) !== false) return
      return res.writeHead(404).end('not found')
    }
    if (this.#dev && path === '/dev/approval')
      return approval(req, res, at, {
        store: this.#owners.store,
        vizzes: this.#vizzes,
        listAgain: () => this.#listAgain(),
      })
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
    if (this.#dev && path === '/dev/changes') return this.#reload.changes(req, res)
    await sendFile(req, res, at, path, this.#dev)
  }

  // One request going wrong is that request's problem: it is answered 500 and written down, and the monitor keeps
  // serving. One cut short by stopping is not written down.
  #safely = (req, res) =>
    this.#serve(req, res).catch((e) => {
      if (!this.#stopped) console.error(`${req.method} ${req.url}: ${e.stack ?? e}`)
      try {
        if (!res.headersSent) res.writeHead(500)
        res.end()
      } catch {
        /* the connection is gone */
      }
    })
}
