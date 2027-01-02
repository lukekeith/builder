// The dashboard that is open: its name, the others beside it, its panels as they are laid out, and what is done to it.
//
//   const board = new Dashboard(dashboards, { by, id, saved, list, again, held })
//     by this page, so it can tell its own changes from another's · saved: the dashboard as the monitor has it, or null
//     for a draft
//     list    the dashboards there are · again()   the page is to be loaded again: it was changed elsewhere
//     held    changes not saved yet, from before the page was loaded again (held.js)
//   board.title · board.all (observable) its name · every dashboard, { id, title }: a draft is the last of them while
//   it is open
//   board.focus                  what it looks at, as it is kept with it
//   board.tree its layout as the grid draws it, each leaf a panel (lib/layout.js) · blank: it has none yet
//   board.changed(what, node) 'sizes' of the layout, or 'picks', 'memory' or 'fixed' of a panel: written a moment
//   later, so a drag or a run
//                                of choices is one write
//   board.keepFocus(selection) · board.rename(title) · board.relayout(layout) written · board.kept(layout) it is what
//   is saved now
//   board.hold(told)             from now on what is changed is held, not written: told(held) of each change
//   board.unsaved is any held · board.save() it is written, and no more is held: { ok, status } · board.drop() let go
//   board.moving() a line is about to have moved · board.undo()   the last move is taken back, and that written: true,
//   or false where there is none
//   board.take(message)          another page changed it: what can be taken as it stands is; otherwise again()
//   board.refresh() · board.order(ids)   the others · board.leave()   the page is going
//   board.written()   what is not yet written is, now · board.like(saved)   is that what it shows?
import * as mobx from '../../vendor/mobx.esm.js'
import { drawnOf, leaves, putSizes, savedOf, heldSizes } from '../../lib/layout.js'
import { Held } from './held.js'

export const DRAFT = 'new' // the address of a dashboard not made yet

const parse = (t) => {
  try {
    return typeof t === 'string' ? JSON.parse(t) : t
  } catch {
    return null
  }
}
/** what there is to see of a layout: where its panels are, and what each is */
const shown = (tree) => [
  savedOf(tree),
  leaves(tree).map((c) => [c.id, c.m, c.params, c.title, c.pin, c.fixed, c.bar ?? 'top', c.live !== false]),
]
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export class Dashboard {
  #store
  #edited
  #known
  #again
  #by
  #held = null
  #told = null
  #past = [] // the sizes there were before each line moved
  constructor(dashboards, { by, id, saved = null, list, again, held = null }) {
    this.#store = dashboards
    this.#again = again
    this.#by = by
    this.id = id
    this.draft = !saved
    const layout = saved?.layout ?? {}
    this.panels = saved?.panels ?? {}
    this.layout = layout
    this.focus = saved?.focus ?? null
    this.blank = !layout.split && !layout.panel
    if (held && !this.blank) this.#held = new Held({ layout, panels: this.panels }, held)
    const shown = this.#held?.over ?? { layout, panels: this.panels }
    this.tree = this.blank ? { split: 'row', sizes: [], parts: [] } : drawnOf(shown.layout, shown.panels)
    this.#known = JSON.stringify(layout)
    this.#edited = dashboards.edit(id, { by, rev: saved?.rev ?? null, moved: again })
    this.title = saved?.title ?? 'New dashboard'
    this.others = list
    mobx.makeObservable(this, {
      title: mobx.observable,
      others: mobx.observable.ref,
      all: mobx.computed,
      rename: mobx.action,
      take: mobx.action,
      put: mobx.action,
    })
  }
  get all() {
    return this.draft
      ? [...this.others, { id: this.id, title: this.title }]
      : this.others.map((x) => (x.id === this.id ? { ...x, title: this.title } : x))
  }
  get cells() {
    return this.blank ? [] : leaves(this.tree)
  }
  get rev() {
    return this.#edited.rev
  }
  #later(key, make) {
    if (!this.draft) this.#edited.later(key, make)
  } // a draft has nothing to be kept with
  /** changes are held from now on, on top of what is held already */
  hold(told = null) {
    this.#told = told
    const panels = Object.fromEntries(
      this.cells.map((c) => [c.id, { ...c, viz: c.m, config: c.params, live: c.live !== false }]),
    )
    this.#held ??= new Held({ layout: savedOf(this.tree), panels })
  }
  get unsaved() {
    return !!this.#held?.changed
  }
  drop() {
    this.#held = this.#told = null
  }
  async save() {
    const { panels, layout } = this.#held.writes
    for (const [id, body] of panels) {
      const r = await this.#edited.write(this.#edited.panel(id, body))
      if (!r.ok) return r
    }
    if (layout) {
      const r = await this.#edited.write(this.#edited.whole({ layout }))
      if (!r.ok) return r
      this.kept(layout)
    }
    this.drop()
    return { ok: true, status: 200 }
  }
  #hold(change) {
    change(this.#held)
    this.#told?.(this.#held)
    return { ok: true, status: 200 }
  }
  moving() {
    this.#past.push(heldSizes(this.tree))
  }
  undo() {
    const was = this.#past.pop()
    if (!was) return false
    for (const c of putSizes(this.tree, was)) this.changed('fixed', c)
    this.changed('sizes', this.tree)
    return true
  }
  changed(what, node) {
    // what a view keeps for itself is not a change made here, unless it goes with one that is
    if (this.#held && what === 'sizes') this.#hold((h) => h.layout(savedOf(this.tree)))
    else if (this.#held && node.id && (what === 'fixed' || this.#held.holds(node.id)))
      this.#hold((h) => h.panel(node.id, { [what]: node[what] ?? null }))
    else if (what === 'sizes')
      this.#later('layout', () => {
        const layout = savedOf(this.tree)
        this.kept(layout)
        return this.#edited.whole({ layout })
      })
    else if (node.id)
      this.#later(`${what}:${node.id}`, () => this.#edited.panel(node.id, { [what]: node[what] ?? null }))
  }
  keepFocus(f) {
    const focus = {
      project: f.project,
      fleetRun: f.fleetRun ?? null,
      run: f.run ?? null,
      more: f.more ?? [],
      seen: f.seen ?? null,
      picked: f.picked ?? false,
      ...(f.among ? { among: f.among } : null),
    }
    this.focus = focus
    this.#later('focus', () => this.#edited.whole({ focus }))
  }
  rename(title) {
    this.title = title
    if (!this.draft) this.#edited.write(this.#edited.whole({ title }))
  }
  kept(layout) {
    this.#known = JSON.stringify(layout)
  }
  relayout(layout) {
    if (this.#held) return this.#hold((h) => h.layout(layout))
    this.kept(layout)
    return this.#edited.write(this.#edited.whole({ layout }))
  }
  /** the whole of it changed at once, by the layout editor: its answer, { ok, status } */
  change(body) {
    return this.#store.change(this.id, { ...body, rev: this.rev, by: this.#by })
  }
  async panel(id, body) {
    if (this.#held) return this.#hold((h) => h.panel(id, body))
    return this.#store.panel(id, { ...body, by: this.#by })
  }
  leave() {
    this.#edited.leave()
  }
  written() {
    return this.#edited.written()
  }
  like({ title, layout, panels }) {
    const blank = !layout.split && !layout.panel
    return (
      title === this.title && blank === this.blank && (blank || same(shown(drawnOf(layout, panels)), shown(this.tree)))
    )
  }
  /**
   * a draft becomes a dashboard: with a layout, a ready-made one ({ preset }), or a name. Its id, or null if it could
   * not be made
   */
  #making = null
  make(body) {
    return (this.#making ??= (async () => {
      const made = (await this.#store.make({ title: body.title ?? this.title, blank: true, by: this.#by })).body
      if (!made?.id) return null
      if (!body.layout && !body.preset) return made.id
      const r = await this.#store.change(made.id, { ...body, rev: made.rev, by: this.#by })
      if (!r.ok) await this.#store.remove(made.id)
      return r.ok ? made.id : null
    })().finally(() => {
      this.#making = null
    }))
  }
  /** what has been drawn on a draft is kept, as a dashboard; with nothing drawn there is nothing to keep */
  async settle(layout) {
    if (this.#making) await this.#making
    else if (layout) await this.make({ layout })
  }
  copy() {
    return this.#store.make({ from: this.id, by: this.#by })
  }
  remove() {
    return this.#store.remove(this.id)
  }
  put(list) {
    this.others = list
  }
  async refresh(when = () => true) {
    const r = await this.#store.list()
    if (r.ok && r.body?.length && when()) this.put(r.body)
  }
  async order(ids) {
    this.put(ids.map((id) => this.others.find((x) => x.id === id)).filter(Boolean))
    const r = await this.#store.order(ids)
    if (r.ok && r.body?.length) this.put(r.body)
  }
  take(/** @type {any} */ { entity, op, id, data } = {}) {
    if (data?.by === this.#by) return null
    if (entity === 'dashboard') {
      if (op === 'del') return 'gone'
      this.#edited.rev = data.rev
      if (data.title !== this.title || JSON.stringify(parse(data.layout)) !== this.#known) this.#again()
    } else if (entity === 'panel' && op === 'put') {
      const c = leaves(this.tree).find((x) => x.id === id)
      if (!c) return null
      if (
        data.viz !== c.m ||
        !same(parse(data.config), c.params) ||
        (data.title ?? null) !== (c.title ?? null) ||
        (data.pin_project_id ?? null) !== (c.pin ?? null)
      )
        this.#again()
      else {
        c.picks = parse(data.picks)
        c.memory = parse(data.memory)
      } // what was chosen there is what is kept: a later write from here does not undo it
    }
    return null
  }
}
