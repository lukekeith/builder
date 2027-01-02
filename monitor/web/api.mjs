// The monitor's API: everything a page reads and saves, under /api, as JSON, on this machine only. What there is to ask
// is in routes.mjs; this finds the route, reads what was sent and writes the answer.
import { feedsOf } from './states.mjs'
import { ownPage } from './asks.mjs'
import { openTerminal } from './terminal.mjs'
import { Answer, ROUTES } from './routes.mjs'

const read = (req, max = 2e6) =>
  new Promise((done, fail) => {
    let s = ''
    req
      .on('data', (c) => {
        s += c
        if (s.length > max) {
          fail(new Error('too large'))
          req.destroy()
        }
      })
      .on('end', () => {
        try {
          done(s ? JSON.parse(s) : {})
        } catch {
          fail(new Error('not JSON'))
        }
      })
      .on('error', fail)
  })

// the routes by path: an id is letters, numbers, - and _; any other name may hold more, written as an address writes it
const PATHS = [...Map.groupBy(ROUTES, (r) => r.path)].map(([path, routes]) => ({
  routes,
  test: new RegExp(`^${path.replace(/:(\w+)/g, (_, name) => `(?<${name}>${name === 'id' ? '[\\w-]+' : '[^/]+'})`)}$`),
}))
/** the routes at a path, and the names in it: { routes, at }, or null */
function find(path) {
  for (const { routes, test } of PATHS) {
    const m = test.exec(path)
    if (m)
      return {
        routes,
        at: Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)])),
      }
  }
  return null
}
/** what a path takes, in words, for a method it does not */
const takes = (routes) => {
  const m = routes.filter((r) => !r.aside).map((r) => r.method)
  return m.join() === 'GET' ? 'read only' : [m.slice(0, -1).join(', '), m.at(-1)].filter(Boolean).join(' or ')
}

/**
 * owners: those of one store (owners.mjs) · vizzes, presets: the views and the ready-made dashboards there are ·
 * allowed(viz): can a panel be given it? · states, onState(topic): what is sent as it changes, and that one has ·
 * launch(command) · misfit: settings that do not fit (dashboards/misfits.mjs) ·
 * transcripts: reads a session in detail
 */
export function api(
  owners,
  {
    vizzes = [],
    presets: ready = [],
    allowed = () => true,
    states = feedsOf(owners.store, { agents: owners.agents }),
    launch = openTerminal,
    onState = () => {},
    misfit = null,
    transcripts = null,
  } = {},
) {
  const { store: db, ...each } = owners,
    cache = new Map(),
    given = {
      ...each,
      db,
      vizzes,
      ready,
      allowed,
      states,
      launch,
      onState,
      misfit,
      transcripts,
      cached,
      detailed: new Set(),
      stepped: new Set(),
    }
  /**
   * a view's JSON, built once for as long as nothing has changed (and never older than five seconds: a run going now
   * has no end written)
   */
  function cached(key, make) {
    const seq = db.lastSeq(),
      hit = cache.get(key)
    if (hit && hit.seq === seq && Date.now() - hit.at < 5000) return hit.text
    const text = JSON.stringify(make())
    cache.set(key, { seq, at: Date.now(), text })
    if (cache.size > 60) cache.delete(cache.keys().next().value)
    return text
  }
  const send = (res, status, data) =>
    res
      .writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      .end(typeof data === 'string' ? data : JSON.stringify(data ?? null))
  const no = (res, status, why) => send(res, status, { error: why })

  /** answer a request under /api; false if the path is not one of ours */
  return async function handle(req, res, url) {
    const path = url.pathname.replace(/\/+$/, ''),
      q = url.searchParams,
      method = req.method === 'HEAD' ? 'GET' : req.method
    try {
      if (!path.startsWith('/api/')) return false
      const found = find(path)
      if (!found) return method === 'GET' ? no(res, 404, 'no such route') : no(res, 405, 'read only')
      const route = found.routes.find((r) => r.method === method)
      if (!route) return no(res, 405, takes(found.routes))
      if (route.own && !ownPage(req)) return no(res, 403, route.own)
      const num = (key) => {
        const v = q.get(key)
        return v == null || v === '' ? undefined : Number.isFinite(+v) ? +v : NaN
      }
      const said = await route.run({
        ...given,
        at: found.at,
        q,
        num,
        body: method === 'POST' || method === 'PATCH' ? await read(req) : null,
      })
      return said instanceof Answer ? send(res, said.status, said.data) : send(res, 200, said)
    } catch (e) {
      return no(res, /JSON|large/.test(e.message) ? 400 : 500, e.message)
    }
  }
}
