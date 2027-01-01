// Presets: a view set up a way worth keeping, under a name. They are this machine's own, kept in the database — the
// ones that come with a view are its docs' examples (app/views/<view>/docs.js). A panel given one takes a copy:
// changing or deleting a preset later changes no panel.
//   new Presets(store): list(viz) · get(id) · create({ viz, name, config, look, memory }) · patch(id, { name, config,
//   look, memory }) · remove(id)
//     → the preset; or { why } where it cannot be, or null where there is no such one
import { randomUUID } from 'node:crypto'

const parse = (t, d) => {
  try {
    return t == null ? d : JSON.parse(t)
  } catch {
    return d
  }
}
const PRESET = (p) =>
  p && {
    id: p.id,
    viz: p.viz,
    name: p.name,
    config: parse(p.config, {}),
    look: parse(p.look, {}),
    memory: parse(p.memory, null),
  }
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
/** the fields of one, held to what they can be: { row } or { why } */
function fields(db, viz, b, id = null) {
  const row = {}
  if ('name' in b) {
    const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : ''
    if (!name || name.length > 60) return { why: 'a name of 1 to 60 characters' }
    if (db.get('select 1 x from preset where viz = ? and name = ? collate nocase and id is not ?', viz, name, id))
      return { why: `there is already a preset called “${name}”` }
    row.name = name
  }
  if ('config' in b) {
    if (!plain(b.config)) return { why: 'config: the options, by their keys' }
    row.config = Object.fromEntries(Object.entries(b.config).map(([k, v]) => [k, String(v)]))
  }
  if ('look' in b) {
    if (!plain(b.look)) return { why: 'look: { bar, live }' }
    row.look = {
      ...(['top', 'bottom', 'none'].includes(b.look.bar) ? { bar: b.look.bar } : null),
      live: b.look.live !== false,
    }
  }
  if ('memory' in b) row.memory = b.memory ?? null
  return { row }
}
/** the presets: the only writes to their table */
export class Presets {
  /** @param {import('../core/store.mjs').Store} store */
  constructor(store) {
    this.store = store
  }
  list(viz = null) {
    return this.store
      .all('select * from preset where ? is null or viz = ? order by created, name', viz, viz)
      .map(PRESET)
  }
  get(id) {
    return PRESET(this.store.get('select * from preset where id = ?', id))
  }
  create(b, now = Date.now()) {
    return this.store.tx(() => {
      const { row, why } = fields(this.store, b.viz, { config: {}, look: {}, ...b, name: b.name })
      if (why) return { why }
      const id = randomUUID().slice(0, 8)
      this.store.put('preset', { id, viz: b.viz, ...row, created: now, updated: now }, { log: false })
      return this.get(id)
    })
  }
  patch(id, b, now = Date.now()) {
    return this.store.tx(() => {
      const had = this.get(id)
      if (!had) return null
      const { row, why } = fields(this.store, had.viz, b, id)
      if (why) return { why }
      this.store.put('preset', { id, ...row, updated: now }, { log: false })
      return this.get(id)
    })
  }
  remove(id) {
    return this.store.del('preset', { id }, { log: false })
  }
}
