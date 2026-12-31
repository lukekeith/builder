// A grid of views: a tree of splits drawn as resizable cells, each cell a view under the shared title bar.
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
// or the cell it was written on. What else a cell gives its view: the project it is pinned to, if it is (`pin`: lib/api.js), and
// its id, by which a timeline finds itself among the page's (session.timelines, told from the layout here).
// settings(cell): what a cell's settings button does; without it the title bars have none.
import { panelframe } from '../ui/layout/panelframe/panelframe.js'
import { split } from '../ui/layout/split/split.js'
import { BAR, titlebar } from '../ui/layout/titlebar/titlebar.js'
import { cellHost, inTurn } from './cell.js'
import { address, domain, session } from './here.js'
import { makePanel } from './panel.js'
import { SCENES } from './scenes.js'
import { timelinesIn } from './timelines.js'

/** the views drawn in the page itself; every other has a frame of its own */
export const IN_PAGE = ['29-token-heatmap', '26-focus', '27-chart', '28-tokens', '24-detail', '21-worklist', '02-river', '10-radar', '19-agent-timeline', '06-ridges', '20-trends', '18-timeline', '22-session', '16-run', '23-run', '11-equalizer', '25-kpis', '17-tunnel']

export function gridView(root, layout, { changed = () => {}, settings = null } = {}) {
  const frames = new Map(), views = new Map() // cell → its panel frame · → the view in it: { id, again?(at), drop() }
  const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n]), idOf = (c) => c.id ?? `cell-${leaves(layout).indexOf(c)}`
  const timelines = () => session.timelines.set(timelinesIn(leaves(layout).map((c) => ({ ...c, id: idOf(c) }))))
  timelines()

  const choose = (c) => settings && (() => settings(c))
  function cell(c) {
    const s = SCENES.find((x) => x.id === c.m)
    if (c.m === 'empty') return panelframe(null, { empty: true, onChoose: choose(c) })
    if (!s) return panelframe(null, { unknown: c.m })
    // The view is its chart alone; the title bar, above it or below it (c.bar), is the cell's, the same one on every cell.
    // The view is given its bar before it is drawn, and hands the bar its controls and figures.
    const set = Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== '' && v != null))
    const bar = c.bar === 'none' ? null : titlebar(null, { // none: a strip too thin to carry a bar
      title: c.title || s.title, tags: c.tags, picks: c.picks, picked: (picks) => { c.picks = picks; changed('picks', c) }, gear: choose(c),
      clock: c.live === false ? null : s.latest ? 'now' : session.shared ? session.clock : null, goLive: () => session.timelines.goLive(),
    })
    const given = {
      id: idOf(c), pin: c.pin ?? null, live: c.live !== false, bar, // live: false where the Live button is hidden in this panel's settings
      settings: bar ? null : choose(c) || null, // a view that has a row of controls of its own puts the settings button there (scenes/18-timeline.js)
      memory: { data: c.memory ?? null, save(data) { c.memory = data; this.data = data; changed('memory', c) } },
    }
    const made = (IN_PAGE.includes(c.m) ? inPage : inFrame)(s, set, given, c)
    views.set(c, made)
    return made
  }
  // No title bar: no settings button either. So that a bar-less panel can still be changed (its bar brought back, for one),
  // a double-click on it opens its settings — nothing is drawn for it.
  const byDoubleClick = (on, c) => on.addEventListener('dblclick', (e) => { e.preventDefault(); settings(c) })
  /** a view drawn in the page */
  function inPage(s, set, given, c) {
    const view = document.createElement('div'), made = panelframe(null, { view, bar: given.bar, at: c.bar })
    view.className = 'panelframe-view'
    if (given.settings) byDoubleClick(view, c)
    let panel = null, gone = false, snap = { left: 0, top: 0 }
    const place = () => {
      const r = (frames.get(c) ?? made.el).getBoundingClientRect(), top = r.top + (given.bar && c.bar !== 'bottom' ? BAR : 0), bottom = r.bottom - (given.bar && c.bar === 'bottom' ? BAR : 0), [x, y] = [r.left, top].map(Math.round)
      snap = { left: r.left - x, top: top - y }
      Object.assign(view.style, { left: `${x - r.left}px`, top: `${y - r.top}px`, width: `${Math.round(r.width)}px`, height: `${Math.round(bottom - top)}px` })
    }
    const draw = (again = '') => inTurn(async () => {
      if (gone) return
      try {
        const [{ mount }, { default: def }] = await Promise.all([import(`../scenes/${s.id}.js${again}`), import(`../scenes/${s.id}/view.js`)])
        if (gone) return
        panel?.dispose()
        panel = makePanel({ ...def, mount }, cellHost(view, { ...given, domain, session, linked: session.shared ? address.all('run') : [], cell: made.el, snapped: () => snap, waiting: made.cover }), set)
        panel.mount() // the next one's turn comes while this one waits for its records
      } catch (e) { console.error(e); made.cover.done() }
    })
    draw()
    return { ...made, id: s.id, place, again: (at) => { given.bar?.fresh(); draw(`?at=${at}`) }, drop() { gone = true; panel?.dispose(); given.bar?.dispose() } }
  }
  /** a view drawn in a frame of its own (lib/frame.js reads what the frame is given) */
  function inFrame(s, set, { bar, live, id, ...given }, c) {
    const frame = document.createElement('iframe')
    frame.title = s.title; frame.src = `view.html?${new URLSearchParams({ m: s.id, ...set })}&embed&widget`
    Object.assign(frame, given, { panel: id, noLive: !live })
    const made = panelframe(null, { view: frame, bar, at: c.bar })
    frame.waiting = made.cover
    if (bar) {
      frame.titlebar = bar
      frame.addEventListener('load', () => bar.fresh()) // a view that loads again starts from its own defaults: what was chosen is put back
    } else if (given.settings) frame.addEventListener('load', () => { try { byDoubleClick(frame.contentWindow, c) } catch { /* a frame from elsewhere */ } })
    return { ...made, id: s.id, drop: () => bar?.dispose() }
  }
  // A view drawn in the page sits on whole pixels, as a frame does: a cell may begin and end at a part of one, and what is
  // drawn in it would be smeared over two. All of them are placed when any is another size: the one beside it moved too.
  const sizes = new ResizeObserver(() => { for (const v of views.values()) v.place?.() })
  root.replaceChildren()
  split(root, { layout, part(c) { const made = cell(c); frames.set(c, made.el); if (made.place) sizes.observe(made.el); return made.el }, changed })
  /** a cell drawn again in place, the size it was */
  const refresh = (c) => { // the cell itself stays: the lines either side hold on to it
    const old = frames.get(c); if (!old) return
    timelines(); views.get(c)?.drop(); views.delete(c)
    const { el } = cell(c); old.className = el.className; old.replaceChildren(...el.childNodes); views.get(c)?.place?.()
  }
  // for development: a view was saved, and is drawn again where it is (lib/hot.js)
  addEventListener('builder:saved', ({ detail: { ids, at } }) => { for (const v of views.values()) if (ids.includes(v.id)) v.again?.(at) })
  /** how big a cell is drawn, in px: { width, height } — null for one that is not on the page */
  const box = (c) => { const r = frames.get(c)?.getBoundingClientRect(); return r ? { width: r.width, height: r.height } : null }
  return { refresh, box, el: (c) => frames.get(c) ?? null } // el: the cell's own element, for something laid over it (a dashboard's configure mode)
}
