// Dashboards, kept in the database. A dashboard is a layout — a tree of splits, as lib/gridview.js draws it — whose
// leaves name panels; a panel is a viz with its configuration: its options, what was chosen in its title bar, what
// the view asked to have kept, and whether it follows the dashboard's focus or is pinned to one project.
import { randomUUID } from 'node:crypto'

const id = () => randomUUID().slice(0, 8)
const WORK = '3033e6a6-26b8-407d-8609-afa073e08d72' // the work list (app/views/worklist/view.js): what a dashboard starts with
const BARS = ['top', 'bottom', 'none'] // where a panel's title bar is
const parse = (t, d = null) => {
  if (t == null) return d
  try {
    return JSON.parse(t)
  } catch {
    return d
  }
}
const PANEL = (p) => ({
  id: p.id,
  viz: p.viz,
  title: p.title,
  config: parse(p.config, {}),
  picks: parse(p.picks),
  memory: parse(p.memory),
  tags: parse(p.tags),
  pin: p.pin_project_id,
  fixed: p.fixed,
  bar: p.bar,
  live: !!p.live,
})

export const list = (db) => db.all('select id, title, position, rev, updated from dashboard order by position, created')
export function get(db, did) {
  const d = db.get('select * from dashboard where id = ?', did)
  if (!d) return null
  return {
    id: d.id,
    title: d.title,
    position: d.position,
    rev: d.rev,
    focus: parse(d.focus),
    layout: parse(d.layout),
    panels: Object.fromEntries(db.all('select * from panel where dashboard_id = ?', did).map((p) => [p.id, PANEL(p)])),
  }
}
/**
 * a tree as lib/grids.js writes one (leaves are { m, params, title, … }) → the dashboard's own, its leaves made panels
 */
function plant(db, did, node, by) {
  if (node.split)
    return {
      split: node.split,
      sizes: node.sizes ?? node.parts.map(() => 1),
      parts: node.parts.map((p) => plant(db, did, p, by)),
      ...(node.fixed > 0 ? { fixed: Math.round(node.fixed) } : null),
    }
  const pid = id()
  db.put('panel', {
    id: pid,
    dashboard_id: did,
    viz: node.m ?? node.viz,
    title: node.title ?? null,
    config: node.params ?? node.config ?? {},
    picks: node.picks ?? null,
    memory: node.memory ?? null,
    tags: node.tags ?? null,
    pin_project_id: node.pin ?? null,
    fixed: node.fixed ?? null,
    bar: BARS.includes(node.bar) ? node.bar : node.bare ? 'none' : 'top',
    live: node.live !== false,
    by,
  })
  return { panel: pid }
}
/** a new dashboard: from a tree, as a copy of another (from), or with one empty-handed panel to start on */
export function create(
  db,
  /** @type {any} */ { title, tree = null, from = null, blank = false, by = null } = {},
  now = Date.now(),
) {
  return db.tx(() => {
    const did = id(),
      src = from ? get(db, from) : null
    if (from && !src) return null
    const grow = (n) =>
      n.split
        ? { ...n, parts: n.parts.map(grow) }
        : { ...src.panels[n.panel], m: src.panels[n.panel].viz, params: src.panels[n.panel].config }
    const start = src ? grow(src.layout) : (tree ?? { m: WORK, params: {} })
    db.put(
      'dashboard',
      {
        id: did,
        title: title || (src ? `${src.title} copy` : 'New dashboard'),
        position: (db.get('select coalesce(max(position), -1) n from dashboard').n ?? -1) + 1,
        layout: '{}',
        focus: src?.focus ?? null,
        created: now,
        updated: now,
        rev: 1,
        by,
      },
      { log: false },
    )
    // blank: no layout yet — the page opens the designer on it
    if (!blank || src) db.put('dashboard', { id: did, layout: plant(db, did, start, by) })
    return get(db, did)
  })
}
/** change a dashboard. rev: the revision the page last saw — a write made from an older one is turned away ('stale') */
export function patch(db, did, { title, layout, tree = null, focus, rev, by = null }, now = Date.now()) {
  return db.tx(() => {
    const d = db.get('select rev from dashboard where id = ?', did)
    if (!d) return null
    if (rev != null && rev !== d.rev) return 'stale'
    const row = { id: did, rev: d.rev + 1, updated: now, by }
    if (typeof title === 'string' && title.trim()) row.title = title.trim().slice(0, 80)
    // a leaf with no panel yet — a layout just chosen or drawn in the designer — is given an empty one
    // a part held to a number of pixels along its split
    const px = (n) => (Number.isFinite(n?.fixed) && n.fixed > 0 ? { fixed: Math.round(n.fixed) } : null)
    // a panel already there keeps its place; a size it is now held to (or freed from) is written when the layout says
    // so
    const keepPanel = (n) => {
      if ('fixed' in n && db.get('select 1 x from panel where id = ? and dashboard_id = ?', n.panel, did))
        db.put('panel', { id: n.panel, dashboard_id: did, fixed: px(n)?.fixed ?? null })
      return { panel: n.panel }
    }
    // lines of a split held to other lines of the layout, each named '<path of its split>:<part>' (app/lib/gridview.js)
    const ties = (n) => {
      const t =
        Array.isArray(n?.ties) && n.ties.length === (n.parts ?? []).length - 1
          ? n.ties.map((x) => (typeof x === 'string' && /^[\d.]{0,40}:\d{1,3}$/.test(x) ? x : null))
          : null
      return t?.some(Boolean) ? { ties: t } : null
    }
    const settle = (n) =>
      n?.split
        ? { split: n.split, sizes: n.sizes, parts: (n.parts ?? []).map(settle), ...px(n), ...ties(n) }
        : n?.panel
          ? keepPanel(n)
          : plant(db, did, { m: 'empty', ...px(n) }, by)
    if (layout) {
      row.layout = settle(layout)
      // a panel the layout no longer holds — joined away in the designer — goes, with its settings
      const held = new Set()
      ;(function walk(n) {
        if (n.split) n.parts.forEach(walk)
        else held.add(n.panel)
      })(row.layout)
      for (const p of db.all('select id from panel where dashboard_id = ?', did))
        if (!held.has(p.id)) db.del('panel', { id: p.id, dashboard_id: did })
    }
    // tree: a ready-made dashboard taken whole (lib/grids.js) — its panels, views and settings replace what was there
    if (tree && !layout) {
      for (const p of db.all('select id from panel where dashboard_id = ?', did))
        db.del('panel', { id: p.id, dashboard_id: did })
      row.layout = plant(db, did, tree, by)
    }
    if (focus !== undefined) row.focus = focus
    db.put('dashboard', row)
    return { id: did, rev: row.rev }
  })
}
/** the order the dashboards' tabs are in: ids, first to last. One not named keeps its place after those that are. */
export function order(db, ids) {
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string')) return null
  return db.tx(() => {
    const have = db.all('select id from dashboard order by position, created').map((d) => d.id)
    const want = [...new Set(ids)].filter((x) => have.includes(x))
    ;[...want, ...have.filter((x) => !want.includes(x))].forEach((id, position) =>
      db.put('dashboard', { id, position }),
    )
    return list(db)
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
/** a panel, by its id */
export const panel = (db, pid) => {
  const p = db.get('select * from panel where id = ?', pid)
  return p ? PANEL(p) : null
}
const FIELDS = {
  viz: 'viz',
  title: 'title',
  config: 'config',
  picks: 'picks',
  memory: 'memory',
  tags: 'tags',
  pin: 'pin_project_id',
  fixed: 'fixed',
  bar: 'bar',
  live: 'live',
}
export function patchPanel(db, pid, body) {
  const p = db.get('select id, dashboard_id from panel where id = ?', pid)
  if (!p) return null
  const row = { id: pid, dashboard_id: p.dashboard_id, by: body.by ?? null }
  for (const [k, col] of Object.entries(FIELDS)) if (k in body) row[col] = body[k]
  if ('bar' in body && !BARS.includes(body.bar)) return 'bad'
  if ('viz' in body && (typeof body.viz !== 'string' || !/^[\w-]+$/.test(body.viz))) return 'bad'
  db.put('panel', row)
  return panel(db, pid)
}
/** the first time: the dashboard this machine already had (a file), or the one the monitor starts with */
export function ensureFirst(db, { kept = null, start = null } = {}) {
  if (db.get('select count(*) n from dashboard').n) return null
  const tree = kept?.layout ?? start
  return tree ? create(db, { title: 'Fleet watch', tree }) : null
}
