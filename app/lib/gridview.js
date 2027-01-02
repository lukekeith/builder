// A grid of views: a tree of splits drawn as resizable cells, each cell a view under the shared title bar.
// The catalog's example grids (grid.html) and the dashboard (index.html) are both drawn by it.
//
//   const grid = gridView(root, layout, { session, domain, linked, changed, settings })
//   grid.pause(on) every view's frames stop, and go on where they were · grid.dispose() it goes, and all its views with
//   it
//   grid.refresh(cell)   draw one cell again, after its view or its options were changed
//   grid.change(cell)    it has other settings and nothing else: the view takes them as it is, or is drawn again
//   grid.set()           the sizes in the layout were put back: every cell takes its own
//   grid.box(cell)       how big the cell is drawn: { width, height }
//
// layout is the tree lib/grids.js describes — and it is also where everything the viewer sets is kept, so saving the
// tree saves the grid as it stands:
//   · a split's `sizes`: its parts' shares, written when a line between them is let go
//   · a cell's `picks`: what was chosen in its title bar's dropdowns, by each control's name ({ range: 'last 6 h' })
//   · a cell's `memory`: whatever else the view asked to have kept (the work list's filters)
// changed(what, node) is called after any of these is written: what is 'sizes', 'picks' or 'memory', node the split
// or the cell it was written on. What else a cell gives its view: the project it is pinned to, if it is (`pin`:
// lib/api.js), and its id, by which a timeline finds itself among the page's (session.timelines, told from the layout
// here).
// moving(): a line was let go somewhere else, and the layout is about to say so.
// session · domain: the clock, timelines and what is picked that its views share, and whose records they draw (stores/)
// linked: the runs the page was opened on.
// settings(cell): what a cell's settings button does; without it the title bars have none.
import { panelframe } from '../ui/layout/panelframe/panelframe.js'
import { split } from '../ui/layout/split/split.js'
import { BAR, titlebar } from '../ui/layout/titlebar/titlebar.js'
import { seatView } from './seat.js'
import { LISTED } from './views.js'
import { timelinesIn } from './timelines.js'

export function gridView(
  root,
  layout,
  {
    session,
    domain,
    linked = [],
    changed = /** @type {(what: string, node: any) => void} */ (() => {}),
    settings = null,
    moving = () => {},
  },
) {
  const frames = new Map(),
    views = new Map() // cell → its panel frame · → the view in it: { place(), pause(on), drop() }
  const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n]),
    idOf = (c) => c.id ?? `cell-${leaves(layout).indexOf(c)}`
  const timelines = () => session.timelines.set(timelinesIn(leaves(layout).map((c) => ({ ...c, id: idOf(c) }))))
  timelines()

  const setOf = (c) => Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== '' && v != null))
  const choose = (c) => settings && (() => settings(c))
  function cell(c) {
    const s = LISTED.find((x) => x.id === c.m)
    if (c.m === 'empty') return panelframe(null, { empty: true, onChoose: choose(c) })
    if (!s) return panelframe(null, { unknown: c.m })
    // The view is its chart alone; the title bar, above it or below it (c.bar), is the cell's, the same one on every
    // cell.
    // The view is given its bar before it is drawn, and hands the bar its controls and figures.
    const set = setOf(c)
    const bar =
      c.bar === 'none'
        ? null
        : titlebar(null, {
            // none: a strip too thin to carry a bar
            title: c.title || s.title,
            tags: c.tags,
            picks: c.picks,
            picked: (picks) => {
              c.picks = picks
              changed('picks', c)
            },
            gear: choose(c),
            clock: c.live === false ? null : s.latest ? 'now' : session.shared ? session.clock : null,
            goLive: () => session.timelines.goLive(),
          })
    const given = {
      id: idOf(c),
      pin: c.pin ?? null,
      live: c.live !== false,
      bar, // live: false where the Live button is hidden in this panel's settings
      // a view that has a row of controls of its own puts the settings button there (views/timeline/draw.js)
      settings: bar ? null : choose(c) || null,
      memory: {
        data: c.memory ?? null,
        save(data) {
          c.memory = data
          this.data = data
          changed('memory', c)
        },
      },
    }
    const made = seated(s, set, given, c)
    views.set(c, made)
    return made
  }
  // No title bar: no settings button either. So that a bar-less panel can still be changed (its bar brought back, for
  // one), a double-click on it opens its settings — nothing is drawn for it.
  const byDoubleClick = (on, c) =>
    on.addEventListener('dblclick', (e) => {
      e.preventDefault()
      settings(c)
    })
  function seated(s, set, given, c) {
    const box = document.createElement('div'),
      made = panelframe(null, { view: box, bar: given.bar, at: c.bar })
    box.className = 'panelframe-view'
    if (given.settings) byDoubleClick(box, c)
    let snap = { left: 0, top: 0 }
    const place = () => {
      // in the grid's own pixels, from its corner: it may be drawn scaled
      const all = root.getBoundingClientRect(),
        k = all.width / (root.offsetWidth || all.width) || 1,
        r = (frames.get(c) ?? made.el).getBoundingClientRect(),
        own = (v) => Math.round((v / k) * 64) / 64
      const left = own(r.left - all.left),
        top = own(r.top - all.top),
        from = top + (given.bar && c.bar !== 'bottom' ? BAR : 0),
        to = own(r.bottom - all.top) - (given.bar && c.bar === 'bottom' ? BAR : 0),
        [x, y] = [left, from].map(Math.round)
      snap = { left: left - x, top: from - y }
      Object.assign(box.style, {
        left: `${x - left}px`,
        top: `${y - top}px`,
        width: `${Math.round(own(r.width))}px`,
        height: `${Math.round(to - from)}px`,
      })
    }
    const view = seatView(box, {
      ...given,
      view: s.name,
      set,
      domain,
      session,
      linked,
      cell: made.el,
      snapped: () => snap,
      waiting: made.cover,
    })
    return {
      ...made,
      place,
      pause: view.pause,
      change: view.change,
      drop() {
        view.dispose()
        made.cover.done()
        given.bar?.dispose()
      },
    }
  }
  // A view sits on whole pixels: a cell may begin and end at a part of one, and what is
  // drawn in it would be smeared over two. All of them are placed when any is another size: the one beside it moved
  // too.
  const sizes = new ResizeObserver(() => {
    for (const v of views.values()) v.place?.()
  })
  root.replaceChildren()
  const cells = split(root, {
    layout,
    moving,
    part(c) {
      const made = cell(c)
      frames.set(c, made.el)
      if (made.place) sizes.observe(made.el)
      return made.el
    },
    changed,
  })
  /** a cell drawn again in place, the size it was */
  const refresh = (c) => {
    // the cell itself stays: the lines either side hold on to it
    const old = frames.get(c)
    if (!old) return
    timelines()
    views.get(c)?.drop()
    views.delete(c)
    const { el } = cell(c)
    old.className = el.className
    old.replaceChildren(...el.childNodes)
    views.get(c)?.place?.()
  }
  const change = (c) => {
    if (views.get(c)?.change?.(setOf(c))) timelines()
    else refresh(c)
  }
  /** how big a cell is drawn, in px: { width, height } — null for one that is not on the page */
  const box = (c) => {
    const r = frames.get(c)?.getBoundingClientRect()
    return r ? { width: r.width, height: r.height } : null
  }
  return {
    refresh,
    change,
    box,
    set: cells.set,
    pause(on) {
      for (const v of views.values()) v.pause?.(on)
    },
    dispose() {
      sizes.disconnect()
      for (const v of views.values()) v.drop?.()
    },
    el: (c) => frames.get(c) ?? null,
  } // el: the cell's own element, for something laid over it (a dashboard's configure mode)
}
