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
import { SCENES } from './scenes.js'
import { titlebar, seat } from './titlebar.js'
import { session } from './here.js'
import { tieSizes, tiedPart } from './ties.js'
import { timelinesIn } from './timelines.js'

const CSS = `
  .gv { position: absolute; inset: 0; display: flex; }
  .cell.empty { display: grid; place-content: center; } /* nothing of its own behind it: on a dashboard the page's matrix shows through (lib/designer.js, matrix) */
  .cell.empty > div { display: grid; justify-items: center; gap: 10px; color: var(--dim); }
  .cell.empty b { font-weight: 600; }
  .cell.empty button { all: unset; cursor: pointer; height: 28px; padding: 0 12px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 7px; color: var(--text); font-weight: 600; }
  .cell.empty button:hover { border-color: #fff; background: rgba(255, 255, 255, .06); }
  .split { flex: 1 1 0; min-width: 0; min-height: 0; display: flex; }
  .split.col { flex-direction: column; }
  .split > .split, .split > .cell { flex-basis: 0; min-width: 12px; min-height: 12px; }
  /* the line between two cells: 1px to look at, wider to take hold of */
  .line { flex: none; position: relative; background: #454d5c; z-index: 3; } /* a pane's edge: a step brighter than the lines between a title bar's cells (#333945, lib/titlebar.js) */
  .row > .line { width: 1px; cursor: col-resize; }
  .col > .line { height: 1px; cursor: row-resize; }
  .line::after { content: ''; position: absolute; }
  .row > .line::after { inset: 0 -4px; }
  .col > .line::after { inset: -4px 0; }
  .line:not(.still):hover, .line.drag { background: rgba(92, 200, 255, .6); }
  .line.still { cursor: default; }
  .line.snap { background: rgba(92, 200, 255, .6); } /* the edge a dragged line has come to rest on */
  .cell { position: relative; overflow: hidden; }
  .cell iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: var(--bg); }
  .dragging iframe { pointer-events: none; }
  /* a panel whose view is being loaded with other data (panel.loading, lib/panel.js): a dark overlay over it at once, and a white ring in its middle when it takes a moment */
  .cell > .wait { position: absolute; inset: 0; z-index: 1; display: grid; place-content: center; background: rgba(4, 6, 10, .82); opacity: 0; visibility: hidden; transition: opacity .16s, visibility 0s .16s; }
  .cell > .wait.on { opacity: 1; visibility: visible; transition: opacity .06s; }
  .cell > .wait i { width: 22px; height: 22px; box-sizing: border-box; border: 2px solid rgba(255, 255, 255, .22); border-top-color: #fff; border-radius: 50%; opacity: 0; }
  .cell > .wait.on i { animation: gv-turn .8s linear infinite, gv-show .15s .15s forwards; }
  @keyframes gv-turn { to { transform: rotate(1turn); } }
  @keyframes gv-show { to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .cell > .wait.on i { animation: gv-show .15s .15s forwards; } }
  /* a cell with no title bar still has its settings: a button in its corner, there while the pointer is over the cell */
`

const GIVE_UP = 20000 // ms: a view that never says it is done is not covered for longer
/** what covers a panel while its view loads: { el, start, done } */
function waiting() {
  const el = document.createElement('div')
  let timer = 0
  el.className = 'wait'; el.innerHTML = '<i role=status aria-label="loading"></i>'
  const done = () => { clearTimeout(timer); el.classList.remove('on'); el.parentElement?.removeAttribute('aria-busy') }
  const start = () => { clearTimeout(timer); timer = setTimeout(done, GIVE_UP); el.classList.add('on'); el.parentElement?.setAttribute('aria-busy', 'true') }
  return { el, start, done }
}

export function gridView(root, layout, { changed = () => {}, settings = null } = {}) {
  if (!document.getElementById('gv-css')) document.head.insertAdjacentHTML('beforeend', `<style id="gv-css">${CSS}</style>`)
  const holder = document.createElement('div'), els = new Map()
  holder.className = 'gv'
  const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n]), idOf = (c) => c.id ?? `cell-${leaves(layout).indexOf(c)}`
  const timelines = () => session.timelines.set(timelinesIn(leaves(layout).map((c) => ({ ...c, id: idOf(c) }))))
  timelines()

  function cell(c) {
    const s = SCENES.find((x) => x.id === c.m), el = document.createElement('div'), set = Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== '' && v != null))
    const q = new URLSearchParams({ m: c.m, ...set })
    els.set(c, el)
    el.className = 'cell'
    if (c.m === 'empty') { // a panel with nothing in it yet: it says so, and offers the choice
      el.classList.add('empty')
      el.innerHTML = `<div><b>Empty panel</b>${settings ? '<button>Choose a view</button>' : ''}</div>`
      el.querySelector('button')?.addEventListener('click', () => settings(c))
      return el
    }
    if (!s) { el.textContent = `no view called ${c.m}`; return el }
    // The view is its chart alone; the title bar, above it or below it (c.bar), is the cell's, the same one on every cell (lib/titlebar.js).
    // The frame is given its bar before the view loads, and the view hands the bar its controls and figures.
    const frame = document.createElement('iframe')
    frame.title = s.title; frame.src = `view.html?${q}&embed&widget`
    frame.memory = { data: c.memory ?? null, save(data) { c.memory = data; this.data = data; changed('memory', c) } }
    frame.panel = idOf(c); frame.pin = c.pin ?? null; frame.noLive = c.live === false // noLive: the Live button is hidden in this panel's settings
    const wait = waiting()
    frame.waiting = { start: wait.start, done: wait.done }
    el.append(frame, wait.el); wait.start()
    if (c.bar !== 'none') { // none: a strip too thin to carry a bar
      const bar = titlebar({ title: c.title || s.title, tags: c.tags, picks: c.picks, picked: (picks) => { c.picks = picks; changed('picks', c) }, gear: settings && (() => settings(c)), clock: c.live === false ? null : s.latest ? 'now' : session.shared ? session.clock : null, goLive: () => session.timelines.goLive() })
      frame.titlebar = bar; seat(frame, bar, c.bar); el.append(bar.el)
      frame.addEventListener('load', () => bar.fresh()) // a view that loads again starts from its own defaults: what was chosen is put back
    } else if (settings) {
      frame.settings = () => settings(c) // a view that has a row of controls of its own puts the settings button there (scenes/18-timeline.js)
      // no title bar: no settings button either. So that a bar-less panel can still be changed (its bar brought back,
      // for one), a double-click on it opens its settings — nothing is drawn for it. The view is a frame of its own,
      // so the double-click is listened for in there.
      frame.addEventListener('load', () => { try { frame.contentWindow.addEventListener('dblclick', (e) => { e.preventDefault(); settings(c) }) } catch { /* a frame from elsewhere */ } })
    }
    return el
  }
  // Every line, by where it is in the layout: '<the path of its split>:<the part it is before>' — '1.0:2'. A line that
  // was brought to rest on another keeps that line's name (its split's ties) and is held to it: the part before it is
  // given a size worked out from the layout's own numbers (lib/ties.js) — a CSS length, kept true by the browser at
  // any size of the page, with no script following anything.
  const LINES = new Map(), SPLITS = new Map()
  const TREE = layout.split ? layout : { split: 'row', sizes: [1], parts: [layout] } // a dashboard of one panel: that panel fills it
  /** every part given its size as the layout says: so many pixels, the size a tie works out to, or its share of the rest */
  function style() {
    const held = tieSizes(TREE)
    for (const [node, kids] of SPLITS) {
      const sizes = node.sizes?.length === node.parts.length ? node.sizes : node.parts.map(() => 1), css = held.get(node) ?? []
      kids.forEach((k, i) => {
        const basis = css[i] ?? (node.parts[i].fixed ? `${node.parts[i].fixed}px` : null)
        if (basis) k.style.flex = `0 0 ${basis}`; else { k.style.flex = ''; k.style.flexGrow = sizes[i] }
        k.classList.toggle('tied', !!css[i])
      })
    }
  }
  function build(node, path = '') {
    if (!node.split) return cell(node)
    const el = document.createElement('div')
    el.className = `split ${node.split}`
    const kids = node.parts.map((p, i) => build(p, path ? `${path}.${i}` : `${i}`))
    SPLITS.set(node, kids)
    kids.forEach((k, i) => {
      if (i) {
        const line = document.createElement('div')
        line.className = 'line'
        const rec = { key: `${path}:${i}`, i, line, node, kids, across: node.split === 'row' }
        LINES.set(rec.key, rec)
        if (!sides(rec)) line.classList.add('still')
        line.addEventListener('pointerdown', (e) => { if (sides(rec)) drag(e, rec) })
        el.append(line)
      }
      el.append(k)
    })
    return el
  }
  /**
   * The two cells a line moves: the nearest either side that can change size. A cell of a fixed size right beside the
   * line is moved by it too — it is given a new size, in pixels — as long as something on the other side can give or
   * take the room; two fixed cells with nothing free beyond them leave the line still (null). The part a tie sizes is
   * moved only by its own line.
   */
  function sides({ node, kids, i }) {
    const free = (k) => !node.parts[k].fixed && !tiedPart(node, k), fa = [...Array(i).keys()].reverse().find(free), fb = [...Array(kids.length).keys()].slice(i).find(free)
    const ia = !free(i - 1) && fb != null ? i - 1 : fa, ib = node.parts[i].fixed && !tiedPart(node, i) && fa != null && free(i - 1) ? i : fb
    return ia == null || ib == null ? null : [ia, ib]
  }
  const where = (l, across) => { const r = l.getBoundingClientRect(); return across ? r.left : r.top }
  /** the line follows the pointer; the cells a and b either side of it share what they had between them */
  function drag(e, rec) {
    const { line, node, kids, across } = rec, [ia, ib] = sides(rec)
    e.preventDefault()
    const a = kids[ia], b = kids[ib], held = [ia, ib].filter((k) => node.parts[k].fixed || tiedPart(node, k)) // sized in pixels while they are dragged
    const box = (k) => (across ? k.getBoundingClientRect().width : k.getBoundingClientRect().height)
    const start = across ? e.clientX : e.clientY, pa = box(a), pb = box(b), ga = +a.style.flexGrow, gb = +b.style.flexGrow, MIN = 60
    line.setPointerCapture(e.pointerId); line.classList.add('drag'); holder.classList.add('dragging')
    // The line comes to rest on the edge of any other pane it passes within SNAP of: every other line that runs the same
    // way, wherever in the layout it is. The one it rests on lights up; Alt held moves it freely. Left resting on one,
    // it is tied to it — it stays on that edge at any size of the page — until it is dragged off again.
    const SNAP = 8, at = (l) => where(l, across), from = at(line)
    const follows = new Set([...LINES.values()].filter((r) => r.node.ties?.[r.i - 1] === rec.key).map((r) => r.line)) // lines tied to this one: not edges to rest on
    const edges = [...holder.querySelectorAll(across ? '.row > .line' : '.col > .line')].filter((l) => l !== line && !follows.has(l)).map((l) => [at(l), l])
    let lit = []
    const light = (ls) => { for (const l of lit) if (!ls.includes(l)) l.classList.remove('snap'); for (const l of ls) l.classList.add('snap'); lit = ls }
    const move = (ev) => {
      const lo = MIN - pa, hi = pb - MIN
      let d = Math.max(lo, Math.min(hi, (across ? ev.clientX : ev.clientY) - start)), on = []
      if (!ev.altKey) {
        const near = edges.map(([v, l]) => [v - from, l]).filter(([t]) => t >= lo && t <= hi && Math.abs(t - d) <= SNAP).sort((x, y) => Math.abs(x[0] - d) - Math.abs(y[0] - d))[0]
        if (near) { d = near[0]; on = edges.filter(([v]) => Math.abs(v - from - d) < 0.5).map(([, l]) => l) }
      }
      light(on)
      if (held.length) for (const k of held) kids[k].style.flex = `0 0 ${Math.round(k === ia ? pa + d : pb - d)}px` // it takes its new size; the free one beside it takes what is left
      else { a.style.flexGrow = ((ga + gb) * (pa + d)) / (pa + pb); b.style.flexGrow = ((ga + gb) * (pb - d)) / (pa + pb) }
    }
    const up = () => {
      line.removeEventListener('pointermove', move); line.classList.remove('drag'); holder.classList.remove('dragging')
      // what it was left resting on is what it is tied to now — never a line that is itself tied back to this one — or
      // nothing, if it was left in the open
      const on = [...LINES.values()].filter((r) => lit.includes(r.line) && r.node.ties?.[r.i - 1] !== rec.key)[0]?.key ?? null, was = node.ties?.[rec.i - 1] ?? null
      light([])
      const px = kids.map(box), grows = (k) => !node.parts[k].fixed && !tiedPart(node, k)
      for (const k of held) { const part = node.parts[k]; if (part.fixed) { part.fixed = Math.round(px[k]); if (part.id) changed('fixed', part) } } // a panel's own size is the panel's; a group's is the layout's
      node.sizes = kids.map((k, i) => (node.parts[i].fixed ? 0 : grows(i) ? +(+k.style.flexGrow).toFixed(3) : +(node.sizes?.[i] ?? 1)))
      if (on !== was) {
        // let go of its edge, the part before it shares the room again: as much of it as it was left with
        if (!on && !node.parts[rec.i - 1].fixed) { const ref = [...px.keys()].find((k) => k !== rec.i - 1 && grows(k) && px[k] > 0 && node.sizes[k] > 0); node.sizes[rec.i - 1] = ref == null ? 1 : +((px[rec.i - 1] / px[ref]) * node.sizes[ref]).toFixed(3) }
        node.ties = node.parts.slice(1).map((_, k) => (k === rec.i - 1 ? on : node.ties?.[k] ?? null))
        if (!node.ties.some(Boolean)) delete node.ties
      }
      style() // every size from the layout again: the lines tied to this one are worked out afresh
      for (const r of LINES.values()) r.line.classList.toggle('still', !sides(r))
      if (!held.length || held.some((k) => !node.parts[k].id) || on !== was) changed('sizes', node)
    }
    line.addEventListener('pointermove', move)
    line.addEventListener('pointerup', up, { once: true }); line.addEventListener('pointercancel', up, { once: true })
  }
  holder.append(build(TREE))
  style()
  root.replaceChildren(holder)
  /** a cell drawn again in place, the size it was */
  const refresh = (c) => { const old = els.get(c); if (!old) return; timelines(); const fresh = cell(c); els.set(c, old); old.className = fresh.className; old.replaceChildren(...fresh.childNodes) } // the cell itself stays: the lines either side hold on to it
  /** how big a cell is drawn, in px: { width, height } — null for one that is not on the page */
  const box = (c) => { const r = els.get(c)?.getBoundingClientRect(); return r ? { width: r.width, height: r.height } : null }
  return { refresh, box, el: (c) => els.get(c) ?? null } // el: the cell's own element, for something laid over it (a dashboard's configure mode)
}
