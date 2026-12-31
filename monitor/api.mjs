// The monitor's API: everything a page reads, under /api, as JSON, on this machine only.
//   /api/projects                                  every project, busiest first
//   /api/view/detail?ids= | ?fleet=               what a session, an agent run or a fleet run did, step by step (detail.mjs)
//   /api/view/selection?of=fleet:<id>&of=agents:<id>,…   some fleet runs, sessions and agent runs, as one (views.mjs)
//   /api/view/session?ids=                      one session or agent run over time: its work, the agents it sent, its spend
//   /api/focus                                     the project a dashboard looks at when none has been picked
//   /api/work?from&to&project&kind                 fleet runs and the agents that worked, in a stretch of time
//   /api/fleet-runs?project · /api/fleet-runs/:id · /api/fleet-runs/:id/agents
//   /api/activity?from&to&bin&project              agents working per bin, by project and kind
//   /api/spend?project · /api/estimates?project&before
//   /api/changes?since=<seq>&topics=a,b            the change log after a number
//   /api/sessions                                  the Claude sessions open now, and which are at work (sessions.mjs)
//   /api/waits                                     what is waiting on a person, and its choices (waits.mjs); POST { do: ignore|count|run, id, choice, message }
//   /api/problems                                  what the monitor could not read, and fleets whose records it cannot find (problems.mjs)
//   /api/kpis                                      the KPIs' figures, for each period (kpis.mjs)
//   /api/kpis/now                                  the real-time ones: the last six minutes, every two seconds (pace.mjs)
//   /api/kpis/focus                                where the time, spend and commits went, for each period (kpis.mjs)
//   /api/view/work · /api/view/fleet|activity|spend?project=   the shapes the views draw from (views.mjs); ?project=*: every project together
//   /api/dashboards (GET, POST) · /api/dashboards/:id (GET, PATCH, DELETE) · /api/panels/:id (PATCH) · /api/vizzes
//   /api/presets?viz= (GET, POST) · /api/presets/:id (PATCH, DELETE)
import * as V from './views.mjs'
import * as D from './dashboards.mjs'
import * as P from './presets.mjs'
import { detailOf } from './collect/transcripts.mjs'
import { detailView, detailIds } from './detail.mjs'
import { statesOf } from './states.mjs'
import { ignore, commandOf, openTerminal, ownPage } from './waits.mjs'

const body = (req, max = 2e6) => new Promise((done, fail) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > max) { fail(new Error('too large')); req.destroy() } }).on('end', () => { try { done(s ? JSON.parse(s) : {}) } catch { fail(new Error('not JSON')) } }).on('error', fail) })
const num = (v) => (v == null || v === '' ? undefined : Number.isFinite(+v) ? +v : NaN)

export function api(db, { vizzes = [], presets = [], allowed = () => true, sessions = () => null, states = statesOf(db), launch = openTerminal, onState = () => {}, misfit = null } = {}) {
  const UNAPPROVED = 'that view is not approved for dashboards yet', fits = (n) => (n?.split ? (n.parts ?? []).every(fits) : allowed(n?.m ?? n?.viz ?? 'empty')) // every view of a layout sent whole
  const cache = new Map(), detailed = new Set(), stepped = new Set()
  /** a view's JSON, built once for as long as nothing has changed (and never older than five seconds: a run going now has no end written) */
  const view = (key, make) => {
    const seq = db.lastSeq(), hit = cache.get(key)
    if (hit && hit.seq === seq && Date.now() - hit.at < 5000) return hit.text
    const text = JSON.stringify(make())
    cache.set(key, { seq, at: Date.now(), text })
    if (cache.size > 60) cache.delete(cache.keys().next().value)
    return text
  }
  const send = (res, code, data) => { const text = typeof data === 'string' ? data : JSON.stringify(data ?? null); res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(text) }
  const no = (res, code, why) => send(res, code, { error: why })

  /** answer a request under /api; false if the path is not one of ours */
  return async function handle(req, res, url) {
    const path = url.pathname.replace(/\/+$/, ''), q = url.searchParams, m = req.method, read = m === 'GET' || m === 'HEAD'
    const project = () => V.projectOf(db, q.get('project'))
    const range = () => { const from = num(q.get('from')), to = num(q.get('to')); return Number.isNaN(from) || Number.isNaN(to) || (from != null && to != null && from > to) ? null : { from: from ?? 0, to: to ?? Date.now() } }
    try {
      let x
      if (path === '/api/dashboards') {
        if (read) return send(res, 200, D.list(db))
        if (m === 'POST') { const b = await body(req); if (b.layout && !fits(b.layout)) return no(res, 400, UNAPPROVED); misfit?.tree(b.layout, 'a new dashboard'); const made = D.create(db, { title: b.title, from: b.from, tree: b.layout, blank: b.blank === true, by: b.by }); return made ? send(res, 201, made) : no(res, 404, 'no dashboard to copy') }
        if (m === 'PATCH') { const r = D.order(db, (await body(req)).order); return r ? send(res, 200, r) : no(res, 400, 'order: the ids of the dashboards, first to last') } // the order of the tabs
        return no(res, 405, 'GET, POST or PATCH')
      }
      if ((x = /^\/api\/dashboards\/([\w-]+)$/.exec(path))) {
        if (read) { const d = D.get(db, x[1]); return d ? send(res, 200, d) : no(res, 404, 'no such dashboard') }
        if (m === 'PATCH' || m === 'POST') { // POST: a page on its way out can only send that
          const b = await body(req), { tree, preset, ...rest } = b // preset: a ready-made dashboard, by its id — its tree is ours, never the caller's
          const ready = preset == null ? null : presets.find((g) => g.id === preset)
          if (preset != null && !ready) return no(res, 404, 'no such ready-made dashboard')
          const r = D.patch(db, x[1], ready ? { ...rest, tree: ready.layout, title: rest.title ?? ready.title } : rest); return r === 'stale' ? no(res, 409, 'the dashboard was changed elsewhere') : r ? send(res, 200, r) : no(res, 404, 'no such dashboard') }
        if (m === 'DELETE') { const r = D.remove(db, x[1]); return r === 'last' ? no(res, 409, 'the last dashboard is kept') : r ? send(res, 200, { ok: true }) : no(res, 404, 'no such dashboard') }
        return no(res, 405, 'GET, PATCH or DELETE')
      }
      if ((x = /^\/api\/panels\/([\w-]+)$/.exec(path))) {
        if (m !== 'PATCH' && m !== 'POST') return no(res, 405, 'PATCH') // POST: a page on its way out can only send that
        const b = await body(req)
        if (typeof b.viz === 'string' && /^[\w-]+$/.test(b.viz) && !allowed(b.viz)) { const had = db.get('select viz from panel where id = ?', x[1]); if (had && had.viz !== b.viz) return no(res, 400, UNAPPROVED) } // the view a panel already has stays, approved or not
        const r = D.patchPanel(db, x[1], b)
        if (r?.viz && ('config' in b || 'viz' in b)) misfit?.panel(r.viz, r.config, `panel ${x[1]}`)
        return r === 'bad' ? no(res, 400, 'no such kind of view') : r ? send(res, 200, r) : no(res, 404, 'no such panel')
      }
      if ((x = /^\/api\/presets(?:\/([\w-]+))?$/.exec(path))) { // a view's own presets, made on this machine
        if (read && !x[1]) return send(res, 200, P.list(db, q.get('viz')))
        if (m !== (x[1] ? 'PATCH' : 'POST') && !(x[1] && m === 'DELETE')) return no(res, 405, x[1] ? 'PATCH or DELETE' : 'GET or POST')
        if (!ownPage(req)) return no(res, 403, 'only from the dashboard or the catalog')
        if (m === 'DELETE') return P.remove(db, x[1]) ? send(res, 200, { ok: true }) : no(res, 404, 'no such preset')
        const b = await body(req)
        if (!b || typeof b !== 'object') return no(res, 400, 'a preset')
        if (!x[1] && !vizzes.some((v) => v.id === b.viz)) return no(res, 400, 'no such view')
        const r = x[1] ? P.patch(db, x[1], b) : P.create(db, b)
        if (r?.config) misfit?.panel(r.viz, r.config, `preset ${r.id}`)
        return !r ? no(res, 404, 'no such preset') : r.why ? no(res, 400, r.why) : send(res, x[1] ? 200 : 201, r)
      }
      if (path === '/api/waits' && m === 'POST') { // the one thing here that starts something: only for a page of this monitor
        if (!ownPage(req)) return no(res, 403, 'only from the dashboard')
        const b = await body(req), id = String(b.id ?? '')
        if (b.do === 'ignore' || b.do === 'count') { const done = ignore(db, id, b.do === 'ignore'); states.waits.stale(); states.kpis.stale(); if (done) onState('waits'); return done ? send(res, 200, { ok: true }) : no(res, 404, 'no such feature') }
        if (b.do !== 'run') return no(res, 400, 'do: ignore, count or run')
        const c = commandOf(db, id, Number(b.choice), b.message)
        if (c.why) return no(res, 409, c.why)
        try { await launch(c) } catch (e) { return no(res, 500, e.message) }
        return send(res, 200, { ok: true })
      }
      if (!path.startsWith('/api/')) return false
      if (!read) return no(res, 405, 'read only')
      if (path === '/api/vizzes') return send(res, 200, vizzes)
      if (path === '/api/sessions') return send(res, 200, sessions())
      const state = Object.values(states).find((x) => x.path === path)
      if (state) return send(res, 200, await state.make())
      if (path === '/api/projects') return send(res, 200, V.projects(db))
      if (path === '/api/focus') { const p = V.projectOf(db, null), run = db.get('select id, project_id, a from fleet_run where open = 1 order by a desc limit 1') ?? null; return send(res, 200, { project: p?.id ?? null, name: p?.name ?? null, running: run && { id: run.id, project: run.project_id, a: run.a } }) } // running: the fleet run going now (the newest, if several) — a dashboard moves to one it has not shown yet // where a dashboard looks when nothing has been picked: the fleet running now, else the last
      if (path === '/api/changes') { const since = num(q.get('since')); if (since == null || Number.isNaN(since)) return no(res, 400, 'since=<seq>'); if (db.cutOff(since)) return send(res, 200, { seq: db.lastSeq(), reset: true, changes: [] }); return send(res, 200, { seq: db.lastSeq(), changes: db.changesSince(since, q.get('topics')?.split(',') ?? null) }) }
      if (path === '/api/view/work') { const days = num(q.get('days')); if (Number.isNaN(days)) return no(res, 400, 'days'); return send(res, 200, view(`work:${days ?? 35}`, () => V.workView(db, { days: days ?? 35 }))) }
      if (path === '/api/view/detail') { // what a run did, step by step: ?ids=<agent id>[,…] (a session, an agent run) or ?fleet=<fleet run id>
        const ids = (q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 200), fleet = q.get('fleet')
        // steps are read into the database by the collector; one it has not read for its steps is read now, once
        for (const id of detailIds(db, fleet ? { fleetRun: fleet } : { ids })) if (!stepped.has(id) && stepped.add(id)) { try { detailOf(db, id) } catch { /* its transcript is gone: it stays as it is */ } }
        const r = fleet || ids.length ? detailView(db, fleet ? { fleetRun: fleet } : { ids }) : null
        return r ? send(res, 200, r) : no(res, 404, 'no such run')
      }
      if (path === '/api/view/session') { // one session or agent run: ?ids=<agent id>[,<agent id>…]
        const ids = (q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 200)
        // one never read for its steps is read now for what it did (once: a transcript that is gone stays as it is)
        for (const id of ids) if (!detailed.has(id) && detailed.add(id) && db.get('select 1 x from agent where id = ? and steps is null', id)) { try { detailOf(db, id) } catch { /* unreadable: its stretches are still shown */ } }
        const text = ids.length ? view(`session:${ids.join()}`, () => V.sessionView(db, ids)) : 'null'
        return text === 'null' ? no(res, 404, 'no such session') : send(res, 200, text)
      }
      if (path === '/api/view/selection') { // what is picked: ?of=fleet:<fleet run id>&of=agents:<agent id>[,<agent id>…]
        const of = q.getAll('of').slice(0, 20), picks = of.map((o) => { const i = o.indexOf(':'), kind = o.slice(0, i), id = o.slice(i + 1); return kind === 'fleet' && id ? { kind, id } : kind === 'agents' && id ? { kind, ids: id.split(',').filter(Boolean).slice(0, 200) } : null })
        if (!picks.length || picks.includes(null)) return no(res, 400, 'of is fleet:<id> or agents:<id>[,<id>…]')
        const text = view(`selection:${of.join('|')}`, () => V.selectionView(db, picks))
        return text === 'null' ? no(res, 404, 'nothing of it is on record') : send(res, 200, text)
      }
      if ((x = /^\/api\/view\/(fleet|activity|spend)$/.exec(path))) {
        const p = q.get('project') === V.ALL.id ? V.ALL : project()
        if (!p) return no(res, 404, q.get('project') ? 'no such project' : 'no fleet on record yet')
        return send(res, 200, view(`${x[1]}:${p.id}`, () => V[`${x[1]}View`](db, p)))
      }
      if (path === '/api/work') {
        const r = range(); if (!r) return no(res, 400, 'from and to are times in ms, from before to')
        const p = q.get('project') ? project() : null, kind = q.get('kind')
        if (q.get('project') && !p) return no(res, 404, 'no such project')
        if (kind && !['session', 'run', 'agent'].includes(kind)) return no(res, 400, 'kind is session, run or agent')
        const where = (t) => `${t}.a <= ? and coalesce(${t}.b, ?) >= ?` + (p ? ` and ${t}.project_id = ?` : ''), args = [r.to, Date.now(), r.from, ...(p ? [p.id] : [])]
        return send(res, 200, { ...r, fleet_runs: db.all(`select * from fleet_run r where ${where('r')} order by a`, ...args).map((f) => ({ ...f, feats: JSON.parse(f.feats ?? '[]'), open: !!f.open })), agents: db.all(`select * from agent a where ${where('a')}` + (kind ? ' and a.kind = ?' : '') + ' order by a limit 5000', ...args, ...(kind ? [kind] : [])) })
      }
      if (path === '/api/fleet-runs') { const p = q.get('project') ? project() : null; if (q.get('project') && !p) return no(res, 404, 'no such project'); return send(res, 200, db.all('select * from fleet_run' + (p ? ' where project_id = ?' : '') + ' order by a', ...(p ? [p.id] : [])).map((f) => ({ ...f, feats: JSON.parse(f.feats ?? '[]'), open: !!f.open }))) }
      if ((x = /^\/api\/fleet-runs\/([^/]+)(\/agents)?$/.exec(path))) { const r = x[2] ? V.fleetRunAgents(db, decodeURIComponent(x[1])) : V.fleetRun(db, decodeURIComponent(x[1])); return r ? send(res, 200, r) : no(res, 404, 'no such fleet run') }
      if (path === '/api/activity') { const r = range(), bin = num(q.get('bin')) ?? 3600000; if (!r || Number.isNaN(bin) || bin < 60000) return no(res, 400, 'from, to and bin (at least a minute) in ms'); if ((r.to - r.from) / bin > 20000) return no(res, 400, 'too many bins'); const p = q.get('project') ? project() : null; if (q.get('project') && !p) return no(res, 404, 'no such project'); return send(res, 200, V.activity(db, { ...r, bin, project: p?.id })) }
      if (path === '/api/spend') { const p = project(); return p ? send(res, 200, V.spendView(db, p)) : no(res, 404, 'no such project') }
      if (path === '/api/estimates') { const p = project(), before = num(q.get('before')); if (Number.isNaN(before)) return no(res, 400, 'before'); return p ? send(res, 200, V.estimates(db, p, before)) : no(res, 404, 'no such project') }
      return no(res, 404, 'no such route')
    } catch (e) { return no(res, /JSON|large/.test(e.message) ? 400 : 500, e.message) }
  }
}
