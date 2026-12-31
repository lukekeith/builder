// A grid of views: a tree of splits drawn as resizable cells, each cell a view in a frame under the shared title bar.
// The catalog's example grids (grid.html) and the dashboard (index.html) are both drawn by it.
//
//   const grid = gridView(root, layout, { changed, settings })
//   grid.refresh(cell)   draw one cell again, after its view or its options were changed
//   grid.box(cell)       how big the cell is drawn: { width, height }
//
// layout is the tree lib/grids.js describes — and it is also where everything the viewer sets is kept, so saving the
// tree saves the grid as it stands:
//   · a split's `sizes`: its parts' shares, written when a line between them is let go
//   · a cell's `picks`: what was chosen in its title bar's dropdowns, by each control's name ({ range: 'last 6 h' })
//   · a cell's `memory`: whatever else the view asked to have kept (the work list's filters)
// changed(what, node) is called after any of these is written: what is 'sizes', 'picks' or 'memory', node the split
// or the cell it was written on. A view finds its memory on its frame: frameElement.memory is { data, save(data) };
// and frameElement.pin is the project the cell is pinned to, if it is (`pin` on the cell: lib/api.js). frameElement.panel is
// the cell's id, by which a timeline finds itself among the page's (session.timelines, told from the layout here).
// settings(cell): what a cell's settings button does; without it the title bars have none.
import { panelframe } from '../ui/layout/panelframe/panelframe.js'
import { split } from '../ui/layout/split/split.js'
import { titlebar } from '../ui/layout/titlebar/titlebar.js'
import { session } from './here.js'
import { SCENES } from './scenes.js'
import { timelinesIn } from './timelines.js'

export function gridView(root, layout, { changed = () => {}, settings = null } = {}) {
  const frames = new Map() // cell → its panel frame
  const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n]), idOf = (c) => c.id ?? `cell-${leaves(layout).indexOf(c)}`
  const timelines = () => session.timelines.set(timelinesIn(leaves(layout).map((c) => ({ ...c, id: idOf(c) }))))
  timelines()

  const choose = (c) => settings && (() => settings(c))
  function cell(c) {
    const s = SCENES.find((x) => x.id === c.m)
    if (c.m === 'empty') return panelframe(null, { empty: true, onChoose: choose(c) })
    if (!s) return panelframe(null, { unknown: c.m })
    // The view is its chart alone; the title bar, above it or below it (c.bar), is the cell's, the same one on every cell.
    // The frame is given its bar before the view loads, and the view hands the bar its controls and figures.
    const set = Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== '' && v != null)), frame = document.createElement('iframe')
    frame.title = s.title; frame.src = `view.html?${new URLSearchParams({ m: c.m, ...set })}&embed&widget`
    frame.memory = { data: c.memory ?? null, save(data) { c.memory = data; this.data = data; changed('memory', c) } }
    frame.panel = idOf(c); frame.pin = c.pin ?? null; frame.noLive = c.live === false // noLive: the Live button is hidden in this panel's settings
    const bar = c.bar === 'none' ? null : titlebar(null, { // none: a strip too thin to carry a bar
      title: c.title || s.title, tags: c.tags, picks: c.picks, picked: (picks) => { c.picks = picks; changed('picks', c) }, gear: choose(c),
      clock: c.live === false ? null : s.latest ? 'now' : session.shared ? session.clock : null, goLive: () => session.timelines.goLive(),
    })
    const made = panelframe(null, { view: frame, bar, at: c.bar })
    frame.waiting = made.cover
    if (bar) {
      frame.titlebar = bar
      frame.addEventListener('load', () => bar.fresh()) // a view that loads again starts from its own defaults: what was chosen is put back
    } else if (settings) {
      frame.settings = choose(c) // a view that has a row of controls of its own puts the settings button there (scenes/18-timeline.js)
      // no title bar: no settings button either. So that a bar-less panel can still be changed (its bar brought back,
      // for one), a double-click on it opens its settings — nothing is drawn for it. The view is a frame of its own,
      // so the double-click is listened for in there.
      frame.addEventListener('load', () => { try { frame.contentWindow.addEventListener('dblclick', (e) => { e.preventDefault(); settings(c) }) } catch { /* a frame from elsewhere */ } })
    }
    return made
  }
  root.replaceChildren()
  split(root, { layout, part(c) { const made = cell(c); frames.set(c, made.el); return made.el }, changed })
  /** a cell drawn again in place, the size it was */
  const refresh = (c) => { const old = frames.get(c); if (!old) return; timelines(); const { el } = cell(c); old.className = el.className; old.replaceChildren(...el.childNodes) } // the cell itself stays: the lines either side hold on to it
  /** how big a cell is drawn, in px: { width, height } — null for one that is not on the page */
  const box = (c) => { const r = frames.get(c)?.getBoundingClientRect(); return r ? { width: r.width, height: r.height } : null }
  return { refresh, box, el: (c) => frames.get(c) ?? null } // el: the cell's own element, for something laid over it (a dashboard's configure mode)
}
