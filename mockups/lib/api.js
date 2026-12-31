// The monitor's records, for every view on a page — read from the monitor's API (monitor/api.mjs) and kept current
// over its socket (monitor/live.mjs). A view never fetches a file and never polls: it asks here, and is told when
// what it asked for has changed.
//
//   panel.data.work()        all the agent work on this machine, and every fleet run of every project
//   panel.data.fleet()       the fleet sessions → features → runs             ┐ of what the page is looking at: the project this
//   panel.data.activity()    their agents' tool calls, and parks and failures  │ panel is pinned to, else the dashboard's context —
//   panel.data.spend()       what each kind of their agents cost              ┘ one project, or all of them (lib/context.js)
//                      The panel's title bar says whose they are, unless they are besides the point: panel.data.fleet({ besides: true })
//   panel.data.fleet({ one: true })   the same for a view that can only draw one project's: of all of them, the one with a fleet running, or that ran last
//   panel.data.projects()    every project
//   records.json(path) any other record of the API, kept the same way (one run's detail, one session's work)
//   records.watch(topic, path, fn)   a figure or a list the monitor keeps up to date and sends as it changes (monitor/states.mjs):
//                      fn(state) now and each time it moves, until the off() it returns is called · off.first: once there is one
//   panel.data.on('work' | 'project', fn)    fn() when those records have changed (at most every few seconds)
//
// Each caller gets a copy of its own to reshape. A panel asks through its own `data` (dataFor), and what it asked to be
// told of goes with it. On a grid the cells are separate frames; they share the records and the one socket of the page that
// holds them (as they share its clock, lib/store.js). A view that follows the dashboard's context is drawn anew when that
// moves to another project.
import { store } from './store.js'
import { ALL } from './context.js'

/** what the page has of the monitor's: that of the grid this view sits in, if it sits in one, else its own — which only then is loaded */
const around = (() => { try { return (window.parent !== window && window.parent.BUILDER_DOMAIN) || null } catch { return null } })() // a frame from elsewhere: no reaching in
export const domain = around ?? (window.BUILDER_DOMAIN = (await import('../stores/domain/page.js')).domainOf(new URLSearchParams(location.search).has('sample'))) // ?sample: the catalog's made-up records (monitor/sample.mjs)
export const records = domain.feeds

/**
 * The records as one panel sees them: of what the page is looking at, its own copies, and nothing heard once it has gone.
 * panel: { pin, session, loading, bar.scope, restart, cleanup, react, still }
 */
export function dataFor(panel, { of = domain, session = store, pin = null } = {}) {
  const from = of.feeds
  const project = () => pin ?? session.context?.project ?? '', { still } = panel
  let following = false
  /** a view that draws one project is drawn anew when the dashboard's context moves to another */
  const follow = () => {
    if (following || pin || !session.shared) return
    following = true
    panel.react(() => session.context?.project, () => { panel.loading.start(); panel.restart('another project') }) // other data
  }
  const tell = (name) => panel.bar.scope(name) // the panel's title bar says whose records its view shows
  const scoped = (kind) => ({ one = false, besides = false } = {}) => {
    follow()
    const p = project(), d = still(from.json(`/api/view/${kind}?project=${encodeURIComponent(one && p === ALL ? '' : p)}`))
    if (!besides) d.then((x) => tell(x?.project ?? ''))
    return d
  }
  tell('')
  return {
    work: () => still(from.json('/api/view/work')),
    fleet: scoped('fleet'), activity: scoped('activity'), spend: scoped('spend'),
    /** only what is picked (context.runs), in the shapes of fleet() and activity(): { fleet, activity } — null when none of it is on record */
    async selection(runs) {
      const d = await still(from.json(`/api/view/selection?${runs.map((r) => `of=${r.kind === 'fleet' ? `fleet:${encodeURIComponent(r.id)}` : `agents:${r.ids.map(encodeURIComponent).join(',')}`}`).join('&')}`))
      if (d) tell(d.fleet.project)
      return d
    },
    pinned: pin != null, // held to a project: what is picked elsewhere is not for it
    project,
    sample: of.sample, // made-up records
    kpis: of.kpis, waits: of.waits,
    /**
     * one of the monitor's feeds (stores/domain/feeds.js): { value, loading, error, first }, observed, and this panel's own copy.
     * while: is it wanted now? Asked again every second, and it is never followed out of sight
     */
    open(feed, params = {}, { while: wanted = null } = {}) {
      const o = from.open(feed, { project: project(), ...params }, wanted ? { while: () => !document.hidden && wanted() } : {}), look = () => o.look()
      if (wanted) { panel.every(1000, look); panel.on(document, 'visibilitychange', look) }
      panel.cleanup(() => o.dispose())
      return Object.create(o, { first: { value: still(o.first) } })
    },
    projects: () => still(from.json('/api/projects')),
    sessions: () => still(from.fresh('/api/sessions')), // the Claude sessions open now, and which are at work
    json: (path) => still(from.json(path)),
    fresh: (path) => still(from.fresh(path)),
    stale: (path) => from.stale(path),
    /** fn() when the records have changed: 'work' (any project's) or 'project' (the one this view is looking at) */
    on: (what, fn) => panel.cleanup(from.on(what === 'project' && project() && project() !== ALL ? `project:${project()}` : what === 'project' ? 'work' : what, fn)),
    /** a figure or a list the monitor keeps up to date: fn(state) now and each time it moves; .first: once there is one */
    watch(topic, path, fn) { const off = from.watch(topic, path, fn); return Object.assign(panel.cleanup(off), { first: still(off.first) }) },
  }
}
