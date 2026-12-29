// Dashboards, kept in the database. A dashboard is a layout — a tree of splits, as lib/gridview.js draws it — whose
// leaves name panels; a panel is a viz with its configuration: its options, what was chosen in its title bar, what
// the view asked to have kept, and whether it follows the dashboard's focus or is pinned to one project.
import { randomUUID } from 'node:crypto'

const id = () => randomUUID().slice(0, 8)
const parse = (t, d = null) => { if (t == null) return d; try { return JSON.parse(t) } catch { return d } }
const PANEL = (p) => ({ id: p.id, viz: p.viz, title: p.title, config: parse(p.config, {}), picks: parse(p.picks), memory: parse(p.memory), tags: parse(p.tags), pin: p.pin_project_id, fixed: p.fixed, clear: !!p.clear, bare: !!p.bare })

export const list = (db) => db.all('select id, title, position, rev, updated from dashboard order by position, created')
export function get(db, did) {
  const d = db.get('select * from dashboard where id = ?', did)
  if (!d) return null
  return { id: d.id, title: d.title, position: d.position, rev: d.rev, focus: parse(d.focus), layout: parse(d.layout), panels: Object.fromEntries(db.all('select * from panel where dashboard_id = ?', did).map((p) => [p.id, PANEL(p)])) }
}
/** a tree as lib/grids.js writes one (leaves are { m, params, title, … }) → the dashboard's own, its leaves made panels */
function plant(db, did, node, by) {
  if (node.split) return { split: node.split, sizes: node.sizes ?? node.parts.map(() => 1), parts: node.parts.map((p) => plant(db, did, p, by)) }
  const pid = id()
  db.put('panel', { id: pid, dashboard_id: did, viz: node.m ?? node.viz, title: node.title ?? null, config: node.params ?? node.config ?? {}, picks: node.picks ?? null, memory: node.memory ?? null, tags: node.tags ?? null, pin_project_id: node.pin ?? null, fixed: node.fixed ?? null, clear: !!node.clear, bare: !!node.bare, by })
  return { panel: pid }
}
/** a new dashboard: from a tree, as a copy of another (from), or with one empty-handed panel to start on */
export function create(db, { title, tree = null, from = null, by = null } = {}, now = Date.now()) {
  return db.tx(() => {
    const did = id(), src = from ? get(db, from) : null
    if (from && !src) return null
    const grow = (n) => (n.split ? { ...n, parts: n.parts.map(grow) } : { ...src.panels[n.panel], m: src.panels[n.panel].viz, params: src.panels[n.panel].config })
    const start = src ? grow(src.layout) : tree ?? { m: '21-worklist', params: {}, clear: true }
    db.put('dashboard', { id: did, title: title || (src ? `${src.title} copy` : 'New dashboard'), position: (db.get('select coalesce(max(position), -1) n from dashboard').n ?? -1) + 1, layout: '{}', focus: src?.focus ?? null, created: now, updated: now, rev: 1, by }, { log: false })
    db.put('dashboard', { id: did, layout: plant(db, did, start, by) })
    return get(db, did)
  })
}
/** change a dashboard. rev: the revision the page last saw — a write made from an older one is turned away ('stale') */
export function patch(db, did, { title, layout, focus, rev, by = null }, now = Date.now()) {
  return db.tx(() => {
    const d = db.get('select rev from dashboard where id = ?', did)
    if (!d) return null
    if (rev != null && rev !== d.rev) return 'stale'
    const row = { id: did, rev: d.rev + 1, updated: now, by }
    if (typeof title === 'string' && title.trim()) row.title = title.trim().slice(0, 80)
    if (layout) row.layout = layout
    if (focus !== undefined) row.focus = focus
    db.put('dashboard', row)
    return { id: did, rev: row.rev }
  })
}
export function remove(db, did) {
  return db.tx(() => {
    if (!db.get('select 1 x from dashboard where id = ?', did)) return null
    if (db.get('select count(*) n from dashboard').n < 2) return 'last'
    db.run('delete from panel where dashboard_id = ?', did)
    db.del('dashboard', { id: did })
    return true
  })
}
const FIELDS = { viz: 'viz', title: 'title', config: 'config', picks: 'picks', memory: 'memory', tags: 'tags', pin: 'pin_project_id', fixed: 'fixed', clear: 'clear', bare: 'bare' }
export function patchPanel(db, pid, body) {
  const p = db.get('select id, dashboard_id from panel where id = ?', pid)
  if (!p) return null
  const row = { id: pid, dashboard_id: p.dashboard_id, by: body.by ?? null }
  for (const [k, col] of Object.entries(FIELDS)) if (k in body) row[col] = body[k]
  if ('viz' in body && (typeof body.viz !== 'string' || !/^[\w-]+$/.test(body.viz))) return 'bad'
  db.put('panel', row)
  return PANEL(db.get('select * from panel where id = ?', pid))
}
/** the first time: the dashboard this machine already had (a file), or the one the monitor starts with */
export function ensureFirst(db, { kept = null, start = null } = {}) {
  if (db.get('select count(*) n from dashboard').n) return null
  const tree = kept?.layout ?? start
  return tree ? create(db, { title: 'Fleet watch', tree }) : null
}
