// What was changed on a dashboard and is not saved yet: its layout, and what is different about its panels. The
// monitor hears nothing of it until it is saved, so letting it go is all it takes to have the dashboard as it was.
//
//   const held = new Held({ layout, panels }, kept)     the dashboard as it is saved · kept: what toJSON() gave before
//   held.panel(id, body) · held.layout(tree)   a change; one that puts back what is saved is no change
//   held.changed · held.holds(id)              is there any · of this panel
//   held.over                                  { layout, panels }: the dashboard with the changes on it
//   held.writes                                { panels: [[id, body], …], layout }: what there is to save
import { leaves } from '../../lib/layout.js'

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const plain = (k, v) => (k === 'live' ? v !== false && v !== 0 : k === 'bar' ? (v ?? 'top') : v)

export class Held {
  #saved
  #layout = null
  #panels = {}
  constructor(saved, kept = null) {
    this.#saved = structuredClone(saved) // what is on show is changed where it is: none of that may reach this
    for (const [id, body] of Object.entries(kept?.panels ?? {})) if (saved.panels[id]) this.panel(id, body)
    // drawn on a layout that has been changed elsewhere since, it would undo that
    if (kept?.layout && same(kept.from, saved.layout)) this.layout(kept.layout)
  }
  panel(id, body) {
    const was = this.#saved.panels[id] ?? {},
      now = { ...this.#panels[id], ...body }
    for (const k of Object.keys(now)) if (same(plain(k, now[k]), plain(k, was[k]))) delete now[k]
    if (Object.keys(now).length) this.#panels[id] = now
    else delete this.#panels[id]
  }
  layout(tree) {
    // the size a panel is held to is the panel's own, not its place's
    const own = (n) => {
      if (n.split) return { ...n, parts: n.parts.map(own) }
      if ('fixed' in n) this.panel(n.panel, { fixed: n.fixed })
      return { panel: n.panel }
    }
    const to = own(structuredClone(tree))
    this.#layout = same(to, this.#saved.layout) ? null : to
  }
  get changed() {
    return !!this.#layout || Object.keys(this.#panels).length > 0
  }
  holds(id) {
    return id in this.#panels
  }
  get over() {
    const panels = Object.fromEntries(
      Object.entries(this.#saved.panels).map(([id, p]) => {
        const over = { ...p, ...this.#panels[id] }
        return [id, { ...over, live: plain('live', over.live) }]
      }),
    )
    return structuredClone({ layout: this.#layout ?? this.#saved.layout, panels })
  }
  get writes() {
    const there = this.#layout && new Set(cells(this.#layout))
    return { panels: Object.entries(this.#panels).filter(([id]) => !there || there.has(id)), layout: this.#layout }
  }
  toJSON() {
    return { from: this.#saved.layout, layout: this.#layout, panels: this.#panels }
  }
}
const cells = (layout) => leaves(layout).map((n) => n.panel)
