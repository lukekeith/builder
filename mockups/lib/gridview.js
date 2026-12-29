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
// and frameElement.pin is the project the cell is pinned to, if it is (`pin` on the cell: lib/api.js).
// settings(cell): what a cell's settings button does; without it the title bars have none.
import { SCENES } from './scenes.js'
import { titlebar, BAR } from './titlebar.js'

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
  .line { flex: none; position: relative; background: var(--rule); z-index: 3; }
  .row > .line { width: 1px; cursor: col-resize; }
  .col > .line { height: 1px; cursor: row-resize; }
  .line::after { content: ''; position: absolute; }
  .row > .line::after { inset: 0 -4px; }
  .col > .line::after { inset: -4px 0; }
  .line:not(.still):hover, .line.drag { background: rgba(92, 200, 255, .6); }
  .line.still { cursor: default; }
  .cell { position: relative; overflow: hidden; }
  .cell iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: var(--bg); }
  .dragging iframe { pointer-events: none; }
  /* a panel whose view is being loaded with other data (lib/loading.js): covered at once, and the ring only when it takes a moment */
  .cell > .wait { position: absolute; inset: 0; z-index: 1; display: grid; place-content: center; background: var(--bg); opacity: 0; visibility: hidden; transition: opacity .16s, visibility 0s .16s; }
  .cell > .wait.on { opacity: 1; visibility: visible; transition: opacity .06s; }
  .cell > .wait i { width: 22px; height: 22px; box-sizing: border-box; border: 2px solid rgba(255, 255, 255, .14); border-top-color: #aebcd6; border-radius: 50%; opacity: 0; }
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

  function cell(c) {
    const s = SCENES.find((x) => x.id === c.m), el = document.createElement('div'), set = Object.fromEntries(Object.entries(c.params ?? {}).filter(([, v]) => v !== '' && v != null))
    const q = new URLSearchParams({ m: c.m, ...set, ...(c.clear ? { top: BAR } : {}) })
    els.set(c, el)
    if (c.bare) q.set('bare', '')
    el.className = 'cell'
    if (c.m === 'empty') { // a panel with nothing in it yet: it says so, and offers the choice
      el.classList.add('empty')
      el.innerHTML = `<div><b>Empty panel</b>${settings ? '<button>Choose a view</button>' : ''}</div>`
      el.querySelector('button')?.addEventListener('click', () => settings(c))
      return el
    }
    if (!s) { el.textContent = `no view called ${c.m}`; return el }
    // The view is its chart alone; the title bar over it is the cell's, the same one on every cell (lib/titlebar.js).
    // The frame is given its bar before the view loads, and the view hands the bar its controls and figures.
    const frame = document.createElement('iframe')
    frame.title = s.title; frame.src = `view.html?${q}&embed&widget`
    frame.memory = { data: c.memory ?? null, save(data) { c.memory = data; this.data = data; changed('memory', c) } }
    frame.pin = c.pin ?? null
    const wait = waiting()
    frame.waiting = { start: wait.start, done: wait.done }
    el.append(frame, wait.el); wait.start()
    if (!c.bare) { // bare: a strip too thin to carry a bar
      const bar = titlebar({ title: c.title || s.title, tags: c.tags, picks: c.picks, picked: (picks) => { c.picks = picks; changed('picks', c) }, gear: settings && (() => settings(c)) })
      frame.titlebar = bar; el.append(bar.el)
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
  function build(node) {
    if (!node.split) return cell(node)
    const el = document.createElement('div'), sizes = node.sizes?.length === node.parts.length ? node.sizes : node.parts.map(() => 1)
    el.className = `split ${node.split}`
    const kids = node.parts.map((p, i) => { const k = build(p); if (p.fixed) k.style.flex = `0 0 ${p.fixed}px`; else k.style.flexGrow = sizes[i]; return k })
    kids.forEach((k, i) => {
      if (i) {
        const line = document.createElement('div')
        line.className = 'line'
        // The line moves the nearest cells either side that can change size. A cell of a fixed size right beside the
        // line is moved by it too — it is given a new size, in pixels — as long as something on the other side can
        // give or take the room; two fixed cells with nothing free beyond them leave the line still.
        const free = (k) => !node.parts[k].fixed, fa = [...Array(i).keys()].reverse().find(free), fb = [...Array(kids.length).keys()].slice(i).find(free)
        const ia = !free(i - 1) && fb != null ? i - 1 : fa, ib = !free(i) && fa != null && free(i - 1) ? i : fb
        if (ia == null || ib == null) line.classList.add('still')
        else line.addEventListener('pointerdown', (e) => drag(e, line, node, kids, ia, ib, node.split === 'row'))
        el.append(line)
      }
      el.append(k)
    })
    return el
  }
  /** the line follows the pointer; the cells a and b either side of it share what they had between them */
  function drag(e, line, node, kids, ia, ib, across) {
    e.preventDefault()
    const a = kids[ia], b = kids[ib], fixed = [ia, ib].filter((k) => node.parts[k].fixed)
    const box = (k) => (across ? k.getBoundingClientRect().width : k.getBoundingClientRect().height)
    const start = across ? e.clientX : e.clientY, pa = box(a), pb = box(b), ga = +a.style.flexGrow, gb = +b.style.flexGrow, MIN = 60
    line.setPointerCapture(e.pointerId); line.classList.add('drag'); holder.classList.add('dragging')
    const move = (ev) => {
      const d = Math.max(MIN - pa, Math.min(pb - MIN, (across ? ev.clientX : ev.clientY) - start))
      if (fixed.length) { for (const k of fixed) kids[k].style.flex = `0 0 ${Math.round(k === ia ? pa + d : pb - d)}px`; return } // a fixed cell takes its new size; the free one beside it takes what is left
      a.style.flexGrow = ((ga + gb) * (pa + d)) / (pa + pb); b.style.flexGrow = ((ga + gb) * (pb - d)) / (pa + pb)
    }
    const up = () => {
      line.removeEventListener('pointermove', move); line.classList.remove('drag'); holder.classList.remove('dragging')
      for (const k of fixed) { const part = node.parts[k]; part.fixed = Math.round(box(kids[k])); if (part.id) changed('fixed', part) } // a panel's own size is the panel's; a group's is the layout's
      node.sizes = kids.map((k, i) => (node.parts[i].fixed ? 0 : +(+k.style.flexGrow).toFixed(3)))
      if (!fixed.length || fixed.some((k) => !node.parts[k].id)) changed('sizes', node)
    }
    line.addEventListener('pointermove', move)
    line.addEventListener('pointerup', up, { once: true }); line.addEventListener('pointercancel', up, { once: true })
  }
  holder.append(build(layout.split ? layout : { split: 'row', sizes: [1], parts: [layout] })) // a dashboard of one panel: that panel fills it
  root.replaceChildren(holder)
  /** a cell drawn again in place, the size it was */
  const refresh = (c) => { const old = els.get(c); if (!old) return; const fresh = cell(c); els.set(c, old); old.className = fresh.className; old.replaceChildren(...fresh.childNodes) } // the cell itself stays: the lines either side hold on to it
  /** how big a cell is drawn, in px: { width, height } — null for one that is not on the page */
  const box = (c) => { const r = els.get(c)?.getBoundingClientRect(); return r ? { width: r.width, height: r.height } : null }
  return { refresh, box, el: (c) => els.get(c) ?? null } // el: the cell's own element, for something laid over it (a dashboard's configure mode)
}
