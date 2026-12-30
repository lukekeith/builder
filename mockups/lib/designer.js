// The dashboard designer: what a new dashboard opens on, before it has a layout.
//
//   designer(root, { done, start, cancel })
//       done(layout)   is handed the layout chosen or drawn: a tree of splits in the shape lib/gridview.js draws. A
//                      leaf is {} for a new, empty panel, or { panel } for one that was already there.
//       start          a layout to go on from (its leaves { panel, name }): the board opens on it, for editing
//       cancel()       with start: leave it as it was
//
// It is a drawing board: a matrix of points fills the page, and they are what a line snaps to.
//   1. Pick a layout — seven common ones, or Custom.
//   2. Custom: draw the panels. Press anywhere and drag across for a horizontal line, up or down for a vertical one.
//      A line belongs to the panel it starts in and runs from one side of that panel to the other. Dragged on past
//      the panel's edge, it carries through the next panel too. While the button is down a muted line shows the
//      line that letting go would make, and the stretch actually drawn — press to pointer — is white.
//   3. A line can be dragged to move it. Clicked, it shows a handle at each end: an end dragged back shortens the line
//      (the panels either side join), dragged on it runs through the next panel; delete removes the line.
//      A click on a panel sets its width and height: a share of the board, or a fixed number of pixels.

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PITCH = 28 // px between the matrix's points, near enough: the page is divided into whole cells
const MINC = 2 // cells: the least a panel can be, across or down
const EPS = 1e-6
const P = () => ({}), row = (sizes, ...parts) => ({ split: 'row', sizes, parts }), col = (sizes, ...parts) => ({ split: 'col', sizes, parts })

/** the layouts offered first; Custom is the eighth choice, drawn by hand */
export const LAYOUTS = [
  { id: 'single', name: 'Single', note: 'one panel', tree: () => P() },
  { id: 'halves', name: 'Two columns', note: 'side by side', tree: () => row([1, 1], P(), P()) },
  { id: 'thirds', name: 'Three columns', note: 'equal thirds', tree: () => row([1, 1, 1], P(), P(), P()) },
  { id: 'sidebar', name: 'Sidebar and main', note: 'a list beside a view', tree: () => row([1, 3], P(), P()) },
  { id: 'stack', name: 'Main and two stacked', note: 'one large, two small', tree: () => row([2, 1], P(), col([1, 1], P(), P())) },
  { id: 'quad', name: 'Four quadrants', note: 'two by two', tree: () => col([1, 1], row([1, 1], P(), P()), row([1, 1], P(), P())) },
  { id: 'strip', name: 'Sidebar, main and strip', note: 'a timeline under the view', tree: () => row([1, 4], P(), col([4, 1], P(), P())) },
]

const sum = (a) => a.reduce((x, y) => x + y, 0)
const fixedOf = (p) => (p.fixed > 0 ? p.fixed : 0)
/** Every node of a layout laid out in the rectangle r (px), as lib/gridview.js will: in a split, a part with a fixed
 *  size takes that many pixels and the rest share what is left by their sizes. visit(node, rect, parent, index). */
export function lay(n, r, visit, parent = null, i = 0) {
  visit(n, r, parent, i)
  if (!n.split) return
  const hz = n.split === 'row', len = hz ? r.x1 - r.x0 : r.y1 - r.y0
  const fx = n.parts.map(fixedOf), fsum = sum(fx), wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  const flex = Math.max(0, len - fsum), squeeze = fsum > len ? len / fsum : 1
  let t = hz ? r.x0 : r.y0
  n.parts.forEach((p, k) => {
    const a = t; t += fx[k] ? fx[k] * squeeze : (flex * n.sizes[k]) / wsum
    lay(p, hz ? { x0: a, x1: t, y0: r.y0, y1: r.y1 } : { x0: r.x0, x1: r.x1, y0: a, y1: t }, visit, n, k)
  })
}
/** every leaf of a layout as a rectangle, in a board w by h */
export function rects(tree, w = 1, h = 1) { const out = []; lay(tree, { x0: 0, y0: 0, x1: w, y1: h }, (n, r) => { if (!n.split) out.push({ ...r, leaf: n }) }); return out }
/** the least a part can be along a split of this kind, when every panel in it must keep m px */
function least(n, kind, m) {
  if (!n.split) return m
  const c = n.parts.map((p) => least(p, kind, m))
  if (n.split !== kind) return Math.max(...c)
  const fx = n.parts.map(fixedOf), wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  let flex = 0
  n.parts.forEach((p, k) => { if (!fx[k]) flex = Math.max(flex, (c[k] * wsum) / (n.sizes[k] || 1e-9)) })
  return sum(fx) + flex
}
/** a split's parts given these extents (px): a fixed part keeps to pixels, the others share by them */
const setExt = (n, ext) => n.parts.forEach((p, k) => { if (fixedOf(p)) p.fixed = Math.max(1, Math.round(ext[k])); else n.sizes[k] = Math.max(ext[k], 1e-6) })
const tidy = (n) => {
  if (!n.split) return { ...(n.panel ? { panel: n.panel } : null), ...(n.fixed > 0 ? { fixed: Math.round(n.fixed) } : n.panel ? { fixed: null } : null) } // a panel that is already there is named, so it keeps its view
  const fx = n.parts.map(fixedOf), wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  return { split: n.split, sizes: n.sizes.map((v, k) => (fx[k] ? 0 : +((v / wsum) * 100).toFixed(3))), parts: n.parts.map(tidy), ...(n.fixed > 0 ? { fixed: Math.round(n.fixed) } : null) }
}

const thumb = (tree, w = 132, h = 82) => `<svg viewBox="0 0 ${w} ${h}">${rects(tree, w, h).map((r) => `<rect x="${r.x0 + 2}" y="${r.y0 + 2}" width="${r.x1 - r.x0 - 4}" height="${r.y1 - r.y0 - 4}" rx="2"/>`).join('')}</svg>`
// Custom's picture: a board with a line being drawn across it
const CUSTOM = `<svg viewBox="0 0 132 82"><rect x="2" y="2" width="128" height="78" rx="2" stroke-dasharray="3 4"/><path class=m d="M2 46H130"/><path class=w d="M2 46H74"/><rect class=n x="71.5" y="43.5" width="5" height="5"/></svg>`

const CSS = `
  .dz { position: absolute; inset: 0; overflow: hidden; user-select: none; -webkit-user-select: none; font-size: 12px; }
  .dz > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .dz.draw > svg { cursor: crosshair; }
  .dz text { fill: var(--dim); font: 11px/1 ui-sans-serif, -apple-system, system-ui, sans-serif; font-variant-numeric: tabular-nums; pointer-events: none; }
  /* 1 · the layouts */
  .dz .pick { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 22px; padding: 24px; transition: opacity .18s ease; }
  .dz .pick.off { opacity: 0; pointer-events: none; }
  .dz .pick h2 { margin: 0; font-size: 17px; font-weight: 600; color: var(--text); }
  .dz .pick p { margin: -14px 0 0; color: var(--dim); font-size: 13px; }
  .dz .pick h3 { margin: 4px 0 -10px; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--dim); }
  .dz .card.ready span { white-space: normal; }
  .dz .cards { display: grid; grid-template-columns: repeat(4, 168px); gap: 12px; }
  .dz .card { all: unset; cursor: pointer; box-sizing: border-box; display: grid; gap: 9px; padding: 13px 13px 11px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 10px; background: #0b0f17; }
  .dz .card:hover, .dz .card:focus-visible { border-color: rgba(255, 255, 255, .6); background: #0e131c; }
  .dz .card svg { width: 100%; height: auto; display: block; }
  .dz .card svg rect { fill: rgba(255, 255, 255, .05); stroke: rgba(255, 255, 255, .34); }
  .dz .card:hover svg rect { stroke: rgba(255, 255, 255, .7); }
  .dz .card svg .m { stroke: rgba(255, 255, 255, .25); fill: none; }
  .dz .card svg .w { stroke: #fff; stroke-width: 1.5; fill: none; }
  .dz .card svg rect.n { fill: #fff; stroke: none; }
  .dz .card b { font-weight: 600; color: var(--text); }
  .dz .card span { display: block; margin-top: 3px; color: var(--dim); font-size: 11px; }
  /* 2 · drawing */
  .dz .hint { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; color: var(--dim); pointer-events: none; transition: opacity .18s ease; }
  .dz .hint.off { opacity: 0; }
  .dz .hint b { color: var(--text); font-weight: 600; }
  /* a panel's width and height: a red measure across it, its value on a tag in the middle — click the tag to type one */
  .dz .dv { all: unset; position: absolute; z-index: 2; transform: translate(-50%, -50%); box-sizing: border-box; height: 20px; padding: 0 7px; border-radius: 5px; background: #e5484d; color: #fff; font: 600 11px/20px ui-sans-serif, -apple-system, system-ui, sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer; }
  .dz button.dv:not(.off):hover { background: #f2555a; }
  .dz .dv.off { background: var(--bg); border: 1px solid rgba(255, 77, 90, .45); color: rgba(255, 77, 90, .9); line-height: 18px; cursor: default; } /* not this panel's to set: outlined in the line's own red, no fill (the board's colour behind the number, so the line does not strike through it) */
  .dz input.dv { width: 72px; text-align: center; cursor: text; outline: 1.5px solid #fff; }
`

const BAR_CSS = `
  .fbar { position: absolute; z-index: 6; box-sizing: border-box; display: flex; align-items: center; gap: 4px; height: 40px; padding: 0 6px 0 0; border: 1px solid rgba(255, 255, 255, .16); border-radius: 10px; background: #0b0f17; white-space: nowrap; font-size: 12px; user-select: none; -webkit-user-select: none; touch-action: none; transition: opacity .18s ease; }
  .fbar.off { opacity: 0; pointer-events: none; }
  .fbar > * { flex: none; } /* nothing in it gives way while the bar grows or shrinks: what does not fit yet is cut off at its edge */
  .fbar .grip { display: grid; place-content: center; width: 22px; align-self: stretch; cursor: grab; color: rgba(255, 255, 255, .4); }
  .fbar .grip:active { cursor: grabbing; }
  .fbar .grip svg { width: 8px; height: 14px; fill: currentColor; display: block; }
  .fbar .say { color: var(--dim); padding: 0 8px 0 4px; font-variant-numeric: tabular-nums; }
  .fbar .sep { width: 1px; height: 18px; margin: 0 4px; background: rgba(255, 255, 255, .14); }
  .fbar button { all: unset; cursor: pointer; box-sizing: border-box; display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px; border-radius: 7px; color: #aab3c2; font-weight: 600; }
  .fbar button svg { width: 14px; height: 14px; display: block; fill: none; stroke: currentColor; stroke-width: 1.4; }
  .fbar button:hover { color: #fff; background: rgba(255, 255, 255, .08); }
  .fbar button.on { color: #fff; background: rgba(255, 255, 255, .14); }
  .fbar button[disabled] { opacity: .35; pointer-events: none; }
  .fbar button.go { color: #06080c; background: #e8ecf2; }
  .fbar button.go:hover { background: #fff; }
`
/** the layout tool's mark: a board cut into panels */
export const LAYOUT_ICON = '<svg viewBox="0 0 16 16"><rect x="1.7" y="2.2" width="12.6" height="11.6" rx="1.6"/><path d="M6.2 2.2v11.6M6.2 8h8.1"/></svg>'
/** A toolbar that floats over host and can be dragged anywhere on it by its grip (or any bare part of it). Where it
 *  was left is remembered on this machine (key), as a share of the host, so it is there next time. */
export function floatbar(host, html, key = 'builder.bar') {
  if (!document.getElementById('fbar-css')) document.head.insertAdjacentHTML('beforeend', `<style id="fbar-css">${BAR_CSS}</style>`)
  const bar = document.createElement('div'), clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
  bar.className = 'fbar'; bar.setAttribute('role', 'toolbar')
  bar.innerHTML = `<span class=grip title="drag to move this toolbar"><svg viewBox="0 0 8 14"><circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/><circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/><circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/></svg></span>${html}`
  host.append(bar)
  const place = (x, y) => { bar.style.left = `${clamp(x, 4, Math.max(4, host.clientWidth - bar.offsetWidth - 4))}px`; bar.style.top = `${clamp(y, 4, Math.max(4, host.clientHeight - bar.offsetHeight - 4))}px` }
  const home = () => { // where it was left; the first time, low in the middle
    let at = null
    try { at = JSON.parse(localStorage.getItem(key)) } catch { /* nothing kept */ }
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) place(at.x * host.clientWidth, at.y * host.clientHeight); else place((host.clientWidth - bar.offsetWidth) / 2, host.clientHeight - bar.offsetHeight - 44)
  }
  let from = null
  bar.addEventListener('pointerdown', (e) => {
    e.stopPropagation() // a press on the bar is the bar's: nothing under it is drawn on
    if (e.button !== 0 || e.target.closest('button, input')) return
    from = { x: e.clientX - bar.offsetLeft, y: e.clientY - bar.offsetTop }
    try { bar.setPointerCapture(e.pointerId) } catch { /* it still moves while the pointer stays over it */ }
    e.preventDefault()
  })
  bar.addEventListener('pointermove', (e) => { if (from) place(e.clientX - from.x, e.clientY - from.y) })
  const drop = () => { if (!from) return; from = null; try { localStorage.setItem(key, JSON.stringify({ x: bar.offsetLeft / (host.clientWidth || 1), y: bar.offsetTop / (host.clientHeight || 1) })) } catch { /* not kept */ } }
  bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop)
  new ResizeObserver(home).observe(host); new ResizeObserver(home).observe(bar)
  home()
  // arriving from the other side of the layout editor (see leave): the bar that was there grows or shrinks into this
  // one, and what is under it comes in
  arrive(host, bar)
  return bar
}
/** the other half of leave: what is on host comes in, and its bar (if it has one) grows or shrinks from the one before */
export function arrive(host, bar = null) {
  for (const g of document.querySelectorAll('.fbar.ghost')) g.remove()
  let m = null
  try { m = JSON.parse(sessionStorage.getItem(MORPH)); sessionStorage.removeItem(MORPH) } catch { /* nothing to come from */ }
  if (m && Date.now() - m.at < 4000 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ease = 'cubic-bezier(.2, .7, .2, 1)'
    // once whoever made the bar has finished setting the page up: only what is showing comes in — a part that is put
    // away (the layout picker, while the board is up) stays away
    queueMicrotask(() => { for (const k of host.children) if (k !== bar && !k.classList.contains('off')) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: ease }) })
    if (bar && m.w) { bar.style.overflow = 'hidden'; bar.animate([{ width: `${m.w}px` }, { width: `${bar.offsetWidth}px` }], { duration: 260, easing: ease }).finished.catch(() => {}).then(() => { bar.style.overflow = '' }) }
  }
}
/** the matrix for a page this size: whole cells near PITCH across, counted in twelves each way so the page's half,
 *  thirds and quarters each fall on a point */
export const cells = (W, H) => { const cols = Math.max(12, Math.round(W / PITCH / 12) * 12), rows = Math.max(12, Math.round(H / PITCH / 12) * 12); return { cols, rows, cw: W / cols, ch: H / rows } }
/** The matrix of points, drawn as host's own background and kept to its size: a point at every crossing, every
 *  fourth one a little stronger. It is the page's, not the layout editor's — the same points sit behind the dashboard
 *  and the drawing board, so nothing of it changes going from one to the other. What was drawn is remembered, for the
 *  page to put up before this module has loaded (index.html). */
export function matrix(host) {
  const dot = (w, h, d, o) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><rect x='${-d / 2}' y='${-d / 2}' width='${d}' height='${d}' fill='#fff' fill-opacity='${o}'/><rect x='${w - d / 2}' y='${-d / 2}' width='${d}' height='${d}' fill='#fff' fill-opacity='${o}'/><rect x='${-d / 2}' y='${h - d / 2}' width='${d}' height='${d}' fill='#fff' fill-opacity='${o}'/><rect x='${w - d / 2}' y='${h - d / 2}' width='${d}' height='${d}' fill='#fff' fill-opacity='${o}'/></svg>`)}")`
  const paint = () => {
    const W = host.clientWidth || 1, H = host.clientHeight || 1, { cw, ch } = cells(W, H)
    const css = { backgroundImage: `${dot(cw * 4, ch * 4, 2.5, 0.3)}, ${dot(cw, ch, 1.5, 0.16)}`, backgroundSize: `${cw * 4}px ${ch * 4}px, ${cw}px ${ch}px`, backgroundPosition: '0 0' } // each tile carries its point in quarters at its four corners: a point at every crossing, from the page's corner
    Object.assign(host.style, css)
    try { localStorage.setItem('builder.matrix', JSON.stringify({ W, H, css })) } catch { /* drawn here all the same */ }
  }
  new ResizeObserver(paint).observe(host)
  paint()
}
const MORPH = 'builder.morph'
/** Going into or out of the layout editor, which is another load of the page: what is on host goes out (the matrix behind it stays), its floating
 *  bar stays where it is, then go() — and the page that comes next brings its own in around that bar (floatbar). */
export function leave(host, go) {
  const bar = host.querySelector('.fbar:not(.off)'), still = matchMedia('(prefers-reduced-motion: reduce)').matches
  try { sessionStorage.setItem(MORPH, JSON.stringify({ html: bar?.outerHTML ?? '', css: BAR_CSS, w: bar?.offsetWidth ?? 0, at: Date.now() })) } catch { /* it arrives without the move */ }
  const out = still ? [] : [...(bar?.parentNode === host ? host.children : bar ? bar.parentNode.children : host.children)].filter((k) => k !== bar && !k.classList.contains('off')).map((k) => k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished)
  Promise.all(out).catch(() => {}).then(go)
}
/** a size as typed: 500 or 500px is pixels; 50% or 0.5 is a share */
export const readSize = (t) => { const m = /^\s*(\d*\.?\d+)\s*(px|%)?\s*$/i.exec(String(t)); if (!m) return null; const v = +m[1], u = m[2]?.toLowerCase(); if (!(v > 0)) return null; return u === '%' ? { unit: 'pct', value: v } : u === 'px' || v > 1 ? { unit: 'px', value: v } : { unit: 'pct', value: v * 100 } }

// presets: ready-made dashboards to offer above the bare layouts — [{ id, name, note, tree }], tree only for the
// picture; preset(id) is told which was picked (the dashboard takes its panels and their views whole).
// escape(): told of an Escape with nothing on the board to call off — from a board with lines on it, the first one goes
// back to the choices. Returns { drawn() }: the layout on the board now, or null while nothing has been drawn.
export function designer(root, { done, start = null, cancel = null, presets = [], preset = null, escape = null }) {
  if (!document.getElementById('dz-css')) document.head.insertAdjacentHTML('beforeend', `<style id="dz-css">${CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'dz'
  el.innerHTML = `<svg></svg>
    <div class="pick${start ? ' off' : ''}"><h2>New dashboard</h2><p>${presets.length ? 'Take a ready-made dashboard, start from a layout, or draw your own.' : 'Start from a layout, or draw your own.'}</p>${presets.length ? `<h3>Ready-made</h3><div class=cards>${presets.map((g) => `<button class="card ready" data-p="${esc(g.id)}">${thumb(g.tree)}<div><b>${esc(g.name)}</b><span>${esc(g.note)}</span></div></button>`).join('')}</div><h3>Layouts</h3>` : ''}<div class=cards>${LAYOUTS.map((l) => `<button class=card data-l="${l.id}">${thumb(l.tree())}<div><b>${l.name}</b><span>${l.note}</span></div></button>`).join('')}<button class=card data-l=custom>${CUSTOM}<div><b>Custom</b><span>draw the panels yourself</span></div></button></div></div>
    <div class="hint off"></div>`
  root.replaceChildren(el)
  const svg = el.querySelector('svg'), pick = el.querySelector('.pick'), hint = el.querySelector('.hint')
  // the tools float, and can be dragged anywhere on the board: the layout editor (on — pressed again, it is left with
  // the changes kept), then what it offers
  const tools = floatbar(el, `<button class=on data-do=done title="the layout editor — press to leave it, keeping the changes">${LAYOUT_ICON}Layout</button><i class=sep></i><span class=say></span><button data-do=undo title="take back the last change (⌘Z)">Undo</button>${start ? '<button data-do=cancel title="leave the layout as it was">Cancel</button>' : '<button data-do=back title="back to the layouts">Layouts</button>'}<button class=go data-do=done title="keep the layout as it is now and leave the editor">Save changes</button>`, 'builder.designer.bar')
  const say = tools.querySelector('.say')
  tools.classList.add('off')

  let W = 1, H = 1, cols = 8, rows = 6, cw = 1, ch = 1
  let drawing = false, tree = {}, past = [], sent = false
  let down = null, line = null // a line being drawn: where the press was, and what it would cut
  let mv = null, over = null // a line being moved; the line under the pointer
  let sl = null, overH = null // a panel being slid between its neighbours by its handle; the handle under the pointer
  let sel = null, ed = null, overEnd = -1 // a line picked out (its end handles show); one of its ends being dragged; the handle under the pointer
  let here = null, chosen = null, dim = null, dimKey = '' // the pointer; the panel whose size is being set, and its box
  let L = null // the layout as laid out now: every node's rectangle and parent, the panels, the lines between them
  const size = () => { W = el.clientWidth || 1; H = el.clientHeight || 1; ({ cols, rows, cw, ch } = cells(W, H)) }
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi), E = 0.5
  const at = (e) => { const b = el.getBoundingClientRect(); return { x: clamp(e.clientX - b.left, 0, b.width), y: clamp(e.clientY - b.top, 0, b.height) } }
  const pct = (v, of) => `${Math.round((v / of) * 100)}%`
  const keep = () => past.push(structuredClone(tree))

  function relay() {
    const rect = new Map(), parent = new Map(), leaves = [], lines = []
    lay(tree, { x0: 0, y0: 0, x1: W, y1: H }, (n, r, p, i) => { rect.set(n, r); if (p) parent.set(n, [p, i]); if (!n.split) leaves.push({ ...r, leaf: n }) })
    for (const [n, r] of rect) if (n.split) for (let k = 0; k < n.parts.length - 1; k++) { const hz = n.split === 'row', c = rect.get(n.parts[k]); lines.push({ n, k, hz, pos: hz ? c.x1 : c.y1, a0: hz ? r.y0 : r.x0, a1: hz ? r.y1 : r.x1 }) }
    return (L = { rect, parent, leaves, lines })
  }
  /** the part whose size along a split of this kind is this panel's: itself, or the column (or row) it sits in */
  const partOf = (leaf, kind) => { for (let n = leaf; ;) { const pr = L.parent.get(n); if (!pr) return null; if (pr[0].split === kind) return { node: n, par: pr[0], i: pr[1] }; n = pr[0] } }
  const lineAt = (p) => { let best = null; for (const d of L.lines) { const off = Math.abs((d.hz ? p.x : p.y) - d.pos), along = d.hz ? p.y : p.x; if (off <= 5 && along >= d.a0 - 1 && along <= d.a1 + 1 && (!best || off < best.off)) best = { ...d, off } } return best }
  /** the lines that make one straight line with d: on the same course, end to end */
  const run = (d) => { const out = [d]; for (let grew = true; grew;) { grew = false; for (const e of L.lines) if (!out.some((o) => o.n === e.n && o.k === e.k) && e.hz === d.hz && Math.abs(e.pos - d.pos) < E && out.some((o) => Math.abs(o.a1 - e.a0) < E || Math.abs(e.a1 - o.a0) < E)) { out.push(e); grew = true } } return out }

  // A panel with a panel either side of it in its row (or above and below it in its column) has a handle at its
  // middle: dragged, the panel moves along the row whole — the lines either side of it go together, so it keeps its
  // size and its neighbours take up and give the room. One move, in place of dragging both lines in turn.
  // It is the part of the row that has the handle — one panel, or a panel since cut into several: lines drawn inside it
  // leave it one unit to move.
  const handles = () => [...L.rect].flatMap(([n, r]) => { const pr = L.parent.get(n); return pr && pr[1] > 0 && pr[1] < pr[0].parts.length - 1 && r.x1 - r.x0 >= 64 && r.y1 - r.y0 >= 48 ? [{ leaf: n, par: pr[0], i: pr[1], hz: pr[0].split === 'row', x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }] : [] })
  const handleAt = (p) => handles().find((h) => Math.hypot(p.x - h.x, p.y - h.y) <= 10) ?? null
  function slide(v) {
    const { par, i, hz, ext, p0, start, span } = sl, step = hz ? cw : ch, m = MINC * step
    const lo = -(ext[i - 1] - least(par.parts[i - 1], par.split, m)), hi = ext[i + 1] - least(par.parts[i + 1], par.split, m)
    const d = clamp(snap(start + (v - p0), step, [[0, hz ? W : H], span]) - start, Math.min(lo, 0), Math.max(hi, 0)) // its leading edge comes to rest as a line would
    const e = ext.slice(); e[i - 1] += d; e[i + 1] -= d
    setExt(par, e)
    if (Math.abs(d) > E) sl.moved = true
  }

  /** where a line at v comes to rest: on the matrix — unless it is near a key level of the page or of a container it
   *  sits in (spans, each [from, to]): the half above all, then the quarters and thirds, which need not be on the matrix */
  const snap = (v, step, spans) => {
    let best = null
    for (const [a, b] of spans) for (const [f, reach] of [[0.5, 12], [0.25, 6], [0.75, 6], [1 / 3, 6], [2 / 3, 6]]) { const at = a + (b - a) * f, off = Math.abs(at - v); if (off <= reach && (!best || off / reach < best.w)) best = { at, w: off / reach } }
    return best ? best.at : Math.round(v / step) * step
  }
  /** the line the drag from `down` to p would draw: across (h) or up-and-down, where (pos), the panels it could run
   *  through (chain) and the ones it will cut (white) */
  function plan(p) {
    const dx = p.x - down.x, dy = p.y - down.y
    if (Math.hypot(dx, dy) < 8) return null // not yet a direction
    const h = Math.abs(dx) >= Math.abs(dy), all = L.leaves, r0 = all.find((r) => r.leaf === down.leaf)
    const lo = h ? 'y0' : 'x0', hi = h ? 'y1' : 'x1', a0 = h ? 'x0' : 'y0', a1 = h ? 'x1' : 'y1', step = h ? ch : cw, m = MINC * step
    if (!r0 || r0[hi] - r0[lo] < 2 * m - E) return null // a panel too small to cut this way
    const pos = clamp(snap(h ? down.y : down.x, step, [[0, h ? H : W], [r0[lo], r0[hi]]]), r0[lo] + m, r0[hi] - m)
    const fits = (r) => pos >= r[lo] + m - E && pos <= r[hi] - m + E
    const chain = [r0]
    for (let c = r0; ;) { const nx = all.find((r) => Math.abs(r[a0] - c[a1]) < E && r[lo] < pos - E && r[hi] > pos + E); if (!nx || !fits(nx)) break; chain.push(nx); c = nx }
    for (let c = r0; ;) { const nx = all.find((r) => Math.abs(r[a1] - c[a0]) < E && r[lo] < pos - E && r[hi] > pos + E); if (!nx || !fits(nx)) break; chain.unshift(nx); c = nx }
    const from = Math.min(h ? p.x : p.y, h ? down.x : down.y), to = Math.max(h ? p.x : p.y, h ? down.x : down.y)
    return { h, pos, chain, white: chain.filter((r) => r === r0 || (r[a1] > from + E && r[a0] < to - E)), a0, a1 }
  }
  /** a panel cut in two at pos. Cut inside a split of the same kind, the halves join it as its own parts. */
  function cut(leaf, kind, pos) {
    relay()
    const r = L.rect.get(leaf), pr = L.parent.get(leaf), a = pos - (kind === 'row' ? r.x0 : r.y0), b = (kind === 'row' ? r.x1 : r.y1) - pos
    if (pr && pr[0].split === kind) {
      const [par, i] = pr, was = par.sizes[i], fx = fixedOf(leaf)
      if (fx) leaf.fixed = Math.round(a)
      par.parts.splice(i, 1, leaf, fx ? { fixed: Math.round(b) } : {}) // the first half is still the panel that was there, with whatever view it shows
      par.sizes.splice(i, 1, (was * a) / (a + b), (was * b) / (a + b))
    } else {
      const made = { split: kind, sizes: [a, b], parts: [leaf, {}], ...(fixedOf(leaf) ? { fixed: leaf.fixed } : null) } // its fixed size is along the split it sits in: the pair keeps it
      delete leaf.fixed
      if (pr) pr[0].parts[pr[1]] = made; else tree = made
    }
  }
  /** the line being moved, taken to v — as far as the panels either side allow */
  function moveTo(v) {
    relay()
    let lo = -Infinity, hi = Infinity
    const items = mv.group.map(({ n, k }) => {
      const hz = n.split === 'row', A = L.rect.get(n.parts[k]), B = L.rect.get(n.parts[k + 1]), m = MINC * (hz ? cw : ch), s = hz ? A.x0 : A.y0, e = hz ? B.x1 : B.y1
      lo = Math.max(lo, s + least(n.parts[k], n.split, m)); hi = Math.min(hi, e - least(n.parts[k + 1], n.split, m))
      return { n, k, s, e, hz }
    })
    if (lo > hi) return
    const step = mv.hz ? cw : ch, pos = clamp(snap(v, step, [[0, mv.hz ? W : H], ...items.flatMap(({ n, s, e, hz }) => { const r = L.rect.get(n); return [[s, e], hz ? [r.x0, r.x1] : [r.y0, r.y1]] })]), lo, hi) // the page, the two panels the line parts, the row or column they are in
    for (const { n, k, s, e, hz } of items) { const ext = n.parts.map((p) => { const r = L.rect.get(p); return hz ? r.x1 - r.x0 : r.y1 - r.y0 }); ext[k] = pos - s; ext[k + 1] = e - pos; setExt(n, ext) }
    if (Math.abs(pos - mv.pos0) > E) mv.moved = true
    mv.pos = pos
  }

  // ── a line's ends: picked out, a line shows a handle at each end. An end dragged back along the line shortens it —
  // the panels either side of what is taken away join; dragged on, it runs through the next panel. An end can only
  // rest where another line or the board's edge meets it, so it moves from one such stop to the next. ──
  const board = () => ({ x0: 0, y0: 0, x1: W, y1: H })
  const selOf = (group) => ({ hz: group[0].hz, pos: group[0].pos, a0: Math.min(...group.map((d) => d.a0)), a1: Math.max(...group.map((d) => d.a1)) })
  const endsOf = (l) => [l.a0, l.a1].map((a) => (l.hz ? [l.pos, a] : [a, l.pos]))
  /** a layout for these panels: splits found by looking for lines that cross the whole of a region. null when the
   *  panels cannot be made by splitting alone (a pinwheel). */
  function build(rs, b, prefer) {
    if (rs.length === 1) return rs[0].leaf
    for (const kind of prefer === 'col' ? ['col', 'row'] : ['row', 'col']) {
      const lo = kind === 'row' ? 'x0' : 'y0', hi = kind === 'row' ? 'x1' : 'y1', seen = new Set()
      const cuts = rs.map((r) => r[hi]).filter((c) => c < b[hi] - E && !rs.some((r) => r[lo] < c - E && r[hi] > c + E) && !seen.has(Math.round(c)) && seen.add(Math.round(c))).sort((x, y) => x - y)
      if (!cuts.length) continue
      const edges = [b[lo], ...cuts, b[hi]], parts = [], sizes = []
      for (let i = 0; i < edges.length - 1; i++) {
        const n = build(rs.filter((r) => r[lo] >= edges[i] - E && r[hi] <= edges[i + 1] + E), { ...b, [lo]: edges[i], [hi]: edges[i + 1] }, kind === 'row' ? 'col' : 'row')
        if (!n) return null
        parts.push(n); sizes.push(edges[i + 1] - edges[i])
      }
      return { split: kind, sizes, parts }
    }
    return null
  }
  /** where an end of the line l can rest (end 0: its top or left), each with the panels the board would then have */
  function stopsFor(l, end) {
    const al0 = l.hz ? 'y0' : 'x0', al1 = l.hz ? 'y1' : 'x1', p0 = l.hz ? 'x0' : 'y0', p1 = l.hz ? 'x1' : 'y1', m = MINC * (l.hz ? cw : ch)
    const near = end ? al1 : al0, far = end ? al0 : al1, other = end ? l.a0 : l.a1, eq = (a, b) => Math.abs(a - b) < E
    const out = [{ v: end ? l.a1 : l.a0, rects: null }]
    let rs = L.leaves.map((r) => ({ ...r })), cur = out[0].v
    while (!eq(cur, other)) { // shorter: the panels either side of the end join, a pair at a time
      const A = rs.find((r) => eq(r[p1], l.pos) && eq(r[near], cur)), B = rs.find((r) => eq(r[p0], l.pos) && eq(r[near], cur))
      if (!A || !B || !eq(A[far], B[far])) break
      rs = [...rs.filter((r) => r !== A && r !== B), { x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1), leaf: A.leaf.panel || !B.leaf.panel ? A.leaf : B.leaf }] // joined, the pair is one panel: the first's, or whichever already shows a view
      cur = A[far]; out.push({ v: cur, rects: rs })
    }
    rs = L.leaves.map((r) => ({ ...r })); cur = out[0].v
    for (;;) { // longer: on through the next panel
      const R = rs.find((r) => eq(r[far], cur) && r[p0] < l.pos - E && r[p1] > l.pos + E)
      if (!R || l.pos - R[p0] < m - E || R[p1] - l.pos < m - E) break
      rs = [...rs.filter((r) => r !== R), { ...R, [p1]: l.pos }, { ...R, [p0]: l.pos, leaf: {} }]
      cur = R[near]; out.push({ v: cur, rects: rs })
    }
    return out.filter((o) => !o.rects || build(o.rects, board(), tree.split))
  }
  /** the board given these panels. A part held to a fixed size keeps it where it is still a part of the same kind of split. */
  function reshape(rs) {
    keep(); relay()
    const held = []
    for (const [n, r] of L.rect) { const pr = L.parent.get(n); if (pr && fixedOf(n)) held.push({ r, kind: pr[0].split }); delete n.fixed }
    tree = build(rs, board(), tree.split); relay()
    for (const [n, r] of L.rect) { const pr = L.parent.get(n); if (pr && held.some((h) => h.kind === pr[0].split && ['x0', 'y0', 'x1', 'y1'].every((k) => Math.abs(h.r[k] - r[k]) < 1))) n.fixed = Math.round(pr[0].split === 'row' ? r.x1 - r.x0 : r.y1 - r.y0) }
  }

  // ── a panel's size, set by hand: a share of the board, or a fixed number of pixels ──
  const closeDim = () => { dim?.remove(); dim = chosen = null; dimKey = '' }
  /** what can be said of a panel's size one way (kind 'row' = its width): the part it belongs to, the size, the unit */
  function sizeOf(leaf, kind) {
    const t = partOf(leaf, kind), r = L.rect.get(leaf), px = kind === 'row' ? r.x1 - r.x0 : r.y1 - r.y0, of = kind === 'row' ? W : H
    if (!t) return { px, of, whole: true }
    const others = t.par.parts.filter((p, k) => k !== t.i && !fixedOf(p)).length
    return { ...t, px, of, fixed: !!fixedOf(t.node), others, shared: t.node !== leaf }
  }
  function resize(leaf, kind, value, unit) {
    relay()
    const s = sizeOf(leaf, kind)
    if (s.whole || !(value > 0) || !s.others) return // nothing beside it can give or take the room
    const { par, i, node, of } = s, hz = kind === 'row', m = MINC * (hz ? cw : ch)
    const ext = par.parts.map((p) => { const r = L.rect.get(p); return hz ? r.x1 - r.x0 : r.y1 - r.y0 })
    // the room comes from, or goes to, the nearest part beside it that is not held to a fixed size
    const order = [i + 1, i - 1, ...par.parts.map((_, k) => k)].filter((k, at, all) => k >= 0 && k < par.parts.length && k !== i && !fixedOf(par.parts[k]) && all.indexOf(k) === at), j = order[0]
    const want = clamp(unit === 'px' ? value : (value / 100) * of, least(node, kind, m), ext[i] + ext[j] - least(par.parts[j], kind, m))
    keep()
    ext[j] -= want - ext[i]; ext[i] = want
    if (unit === 'px') node.fixed = Math.round(want); else delete node.fixed
    setExt(par, ext)
  }
  /** where a panel's two measures run: through its middle, crossing there. Each value sits on its own line, halfway
   *  from the crossing to the edge — on the side of the crossing that is nearer the middle of the board — and the
   *  panel's name is in its corner */
  const measures = (r) => {
    const w = r.x1 - r.x0, h = r.y1 - r.y0, cx = r.x0 + w / 2, cy = r.y0 + h / 2
    return { r, row: { x: r.x0 + w * (cx > W / 2 + 1 ? 0.25 : 0.75), y: cy }, col: { x: cx, y: r.y0 + h * (cy > H / 2 + 1 ? 0.25 : 0.75) } }
  }
  /** the layer the measures' values sit on, there for as long as the layout is being edited */
  function openDim() {
    closeDim()
    dim = document.createElement('div')
    dim.addEventListener('pointerdown', (e) => e.stopPropagation())
    dim.addEventListener('click', (e) => { // a value pressed: it can be typed — 500 or 500px, 50% or 0.5
      const b = e.target.closest('button.dv'); if (!b || b.classList.contains('off')) return
      const i = document.createElement('input'), kind = b.dataset.k, leaf = L.leaves[+b.dataset.i]?.leaf
      i.className = 'dv'; i.value = b.textContent; i.style.cssText = b.style.cssText; i.setAttribute('aria-label', kind === 'row' ? 'width' : 'height'); i.spellcheck = false
      b.replaceWith(i); i.focus(); i.select()
      let over = false
      const end = (ok) => {
        if (over) return; over = true
        const v = ok ? readSize(i.value) : null
        i.remove(); dimKey = ''
        if (v && leaf && L.rect.has(leaf)) resize(leaf, kind, v.value, v.unit)
        draw()
      }
      i.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') end(true); else if (ev.key === 'Escape') end(false) })
      i.addEventListener('blur', () => end(true))
    })
    el.append(dim)
  }
  /** every panel's values, put where its measures are now (left alone while one is being typed in) */
  function placeDims() {
    if (!dim || dim.querySelector('input')) return
    let html = ''
    if (L.leaves.length > 1) L.leaves.forEach((r, i) => {
      const leaf = r.leaf; if ( r.x1 - r.x0 < 64 || r.y1 - r.y0 < 48) return // no room for them
      const m = measures(r)
      const of = (kind) => { const z = sizeOf(leaf, kind); return { z, text: z.fixed ? `${Math.round(z.px)}px` : `${+((z.px / z.of) * 100).toFixed(1)}%`, can: !z.whole && !!z.others } }
      const why = (x, word, group) => (x.z.whole ? `the ${word} of the whole board` : !x.z.others ? `${word}: it takes what the others leave` : `${word}${x.z.shared ? ` of the ${group} this panel is in` : ''} — click to type one: 500 or 500px, 50% or 0.5`)
      const tag = (x, kind, at, word, group) => `<button class="dv${x.can ? '' : ' off'}" data-k=${kind} data-i=${i} style="left:${Math.round(at.x)}px;top:${Math.round(at.y)}px" title="${why(x, word, group)}">${x.text}</button>`
      html += tag(of('row'), 'row', m.row, 'width', 'column') + tag(of('col'), 'col', m.col, 'height', 'row')
    })
    if (html === dimKey) return
    dimKey = html; dim.innerHTML = html
  }

  function draw() {
    size(); relay()
    // the matrix: a point at every crossing, every fourth one a little stronger
    let s = '' // the matrix itself is the page's own background (matrix, below): the same points whether the layout is being edited or not
    let cursor = ''
    if (drawing) {
      const all = L.leaves, hit = new Set(line?.white.map((r) => r.leaf))
      all.forEach((r, i) => {
        const w = r.x1 - r.x0, h = r.y1 - r.y0, on = r.leaf === chosen, sw = sizeOf(r.leaf, 'row'), sh = sizeOf(r.leaf, 'col')
        s += `<rect x="${r.x0 + 0.5}" y="${r.y0 + 0.5}" width="${Math.max(0, w - 1)}" height="${Math.max(0, h - 1)}" fill="#fff" fill-opacity="${hit.has(r.leaf) || on ? 0.045 : 0.012}" stroke="#fff" stroke-opacity="${on ? 0.9 : 0.3}"/>`
        if (w > 70 && h > 44 && !on) s += `<text x="${r.x0 + 14}" y="${r.y0 + 34}" fill-opacity=".9" style="font-size:24px;font-weight:700">${r.leaf.name ? esc(r.leaf.name) : i + 1}</text>`
      })
      const stroke = (d, a, b) => (d.hz ? `M${d.pos} ${a}V${b}` : `M${a} ${d.pos}H${b}`)
      if (line) {
        // muted: the line that letting go now would make — the whole of every panel the drag has reached. White: the
        // stretch actually drawn, from where the press was to where the pointer is.
        const { h, pos, white, a0, a1 } = line, seg = (a, b) => (h ? `M${a} ${pos}H${b}` : `M${pos} ${a}V${b}`)
        const wa = white[0][a0], wb = white.at(-1)[a1], from = clamp(h ? down.x : down.y, wa, wb), to = clamp(h ? here.x : here.y, wa, wb)
        s += `<path d="${seg(wa, wb)}" stroke="#fff" stroke-opacity=".34" stroke-width="1.5"/><path d="${seg(Math.min(from, to), Math.max(from, to))}" stroke="#fff" stroke-width="2"/>`
        s += `<text x="${h ? Math.min(from, to) + 2 : pos + 8}" y="${h ? pos - 8 : Math.min(from, to) + 12}" fill="#e8ecf2">${h ? 'y ' + pct(pos, H) : 'x ' + pct(pos, W)}</text>`
      } else if (mv || over) { // a line that can be taken hold of, or is being moved: the whole of it, white
        const d0 = mv ?? over, group = mv ? L.lines.filter((d) => mv.group.some((g) => g.n === d.n && g.k === d.k)) : over.group
        for (const d of group) s += `<path d="${stroke(d, d.a0, d.a1)}" stroke="#fff" stroke-width="2"/>`
        cursor = d0.hz ? 'ew-resize' : 'ns-resize'
        if (mv && group[0]) s += `<text x="${mv.hz ? group[0].pos + 8 : here.x + 12}" y="${mv.hz ? here.y - 10 : group[0].pos - 8}" fill="#e8ecf2">${mv.hz ? 'x ' + pct(group[0].pos, W) : 'y ' + pct(group[0].pos, H)}</text>`
      } else if (here && !down && !overH && !sl) { // where a line would start: the matrix point nearest the pointer
        const x = Math.round(here.x / cw) * cw, y = Math.round(here.y / ch) * ch
        s += `<path d="M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}" stroke="#fff" stroke-opacity=".8"/><text x="${x + 11}" y="${y - 9}">x ${pct(x, W)} · y ${pct(y, H)}</text>`
      }
      if (sel) { // the line picked out: white, a handle at each end; an end being dragged shows how far it could go
        const o = ed ? (ed.end ? sel.a0 : sel.a1) : 0, a = ed ? Math.min(ed.at.v, o) : sel.a0, b = ed ? Math.max(ed.at.v, o) : sel.a1
        const ln = (u, w) => (sel.hz ? `M${sel.pos} ${u}V${w}` : `M${u} ${sel.pos}H${w}`), knob = (v) => { const [x, y] = sel.hz ? [sel.pos, v] : [v, sel.pos]; return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" fill="#06080c" stroke="#fff" stroke-width="1.5"/>` }
        if (ed) { const vs = [...ed.stops.map((x) => x.v), o]; s += `<path d="${ln(Math.min(...vs), Math.max(...vs))}" stroke="#fff" stroke-opacity=".3" stroke-width="1.5"/>` }
        if (!mv) s += (b - a > E ? `<path d="${ln(a, b)}" stroke="#fff" stroke-width="2"/>` : '') + knob(a) + (b - a > E ? knob(b) : '')
        if (ed || overEnd >= 0) cursor = sel.hz ? 'ns-resize' : 'ew-resize'
      }
      if (!line && L.leaves.length > 1) for (const r of L.leaves) { // every panel's measures: red, a tick at each end
        if ( r.x1 - r.x0 < 64 || r.y1 - r.y0 < 48) continue
        const m = measures(r)
        s += `<g stroke="#ff4d5a" stroke-opacity=".45" fill="none" pointer-events="none"><path d="M${r.x0} ${m.row.y}H${r.x1}M${m.col.x} ${r.y0}V${r.y1}" stroke-dasharray="4 4"/><path d="M${r.x0 + 0.5} ${m.row.y - 5}v10M${r.x1 - 0.5} ${m.row.y - 5}v10M${m.col.x - 5} ${r.y0 + 0.5}h10M${m.col.x - 5} ${r.y1 - 0.5}h10"/></g>` // the lines dashed, their end ticks whole
      }
      for (const h of line ? [] : handles()) { // the handle a panel between two others is moved by
        const on = sl ? sl.leaf === h.leaf : overH === h.leaf
        s += `<circle cx="${h.x}" cy="${h.y}" r="7.25" fill="#06080c" stroke="#fff" stroke-opacity="${on ? 1 : 0.7}" stroke-width="1.5"/>`
        if (on) cursor = h.hz ? 'ew-resize' : 'ns-resize'
      }
      const n = all.length
      say.textContent = `${n} panel${n === 1 ? '' : 's'}`
      hint.innerHTML = sel ? '<b>Line picked</b> · drag an end to shorten it or run it on · drag the line to move it · delete removes it' : n < 2 ? 'Press and drag to draw a line: <b>across</b> for a horizontal one, <b>up or down</b> for a vertical one' : `Drag to draw a line · drag a line to move it · click a red value to type a width or height`
      tools.querySelector('[data-do=undo]').disabled = !past.length
      for (const b of tools.querySelectorAll('[data-do=done]')) b.disabled = sent
      // Save changes is there to press only when there is something to save: a layout that was edited, or — on a new
      // dashboard — one that was chosen or drawn at all. Leaving without a change is the Layout button, or Cancel.
      tools.querySelector('.go').disabled = sent || (start ? !past.length : !drawing)
    }
    svg.style.cursor = cursor
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = s
    if (dim) { dim.style.display = line ? 'none' : ''; placeDims() }
  }
  const stage = (to) => { drawing = to; el.classList.toggle('draw', to); pick.classList.toggle('off', to); tools.classList.toggle('off', !to); hint.classList.toggle('off', !to); down = line = mv = over = sel = ed = sl = overH = null; closeDim(); if (to) openDim(); draw() }
  const finish = (layout) => { if (sent) return; sent = true; draw(); Promise.resolve(done(layout)).catch(() => {}).finally(() => { sent = false; draw() }) }

  pick.addEventListener('click', (e) => {
    const ready = e.target.closest('.card')?.dataset.p
    if (ready) { if (!sent) { sent = true; Promise.resolve(preset?.(ready)).catch(() => {}).finally(() => { sent = false }) } return }
    const id = e.target.closest('.card')?.dataset.l; if (!id) return
    if (id === 'custom') { tree = {}; past = []; stage(true) } else finish(LAYOUTS.find((l) => l.id === id).tree())
  })
  tools.addEventListener('click', (e) => {
    const what = e.target.closest('button')?.dataset.do
    if (what === 'undo') undo(); else if (what === 'back') stage(false); else if (what === 'cancel') cancel?.(); else if (what === 'done') { closeDim(); relay(); finish(tidy(tree)) }
  })
  const undo = () => { if (past.length) { tree = past.pop(); down = line = mv = over = sel = ed = sl = overH = null; dimKey = ''; draw() } }

  svg.addEventListener('pointerdown', (e) => {
    if (!drawing || e.button !== 0) return
    const p = at(e); relay()
    const d = lineAt(p), grip = sel ? endsOf(sel).findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) <= 9) : -1
    try { svg.setPointerCapture(e.pointerId) } catch { /* a pointer that cannot be held: it still works while it stays over the board */ }
    e.preventDefault(); here = p
    if (grip >= 0) { ed = { end: grip, stops: stopsFor(sel, grip) }; ed.at = ed.stops[0]; over = null; return draw() }
    const hd = handleAt(p)
    if (hd) { // a panel taken by its handle
      const r = L.rect.get(hd.leaf), pr = L.rect.get(hd.par)
      sl = { ...hd, ext: hd.par.parts.map((q) => { const b = L.rect.get(q); return hd.hz ? b.x1 - b.x0 : b.y1 - b.y0 }), p0: hd.hz ? p.x : p.y, start: hd.hz ? r.x0 : r.y0, span: hd.hz ? [pr.x0, pr.x1] : [pr.y0, pr.y1], was: structuredClone(tree), moved: false }
      sel = over = null; return draw()
    }
    sel = null
    if (d) { mv = { group: (e.altKey ? [d] : run(d)).map(({ n, k }) => ({ n, k })), hz: d.hz, pos0: d.pos, pos: d.pos, was: structuredClone(tree), moved: false }; over = null; return draw() } // alt: this stretch of the line alone
    const r = L.leaves.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)
    if (r) { down = { ...p, leaf: r.leaf }; line = null }
    draw()
  })
  svg.addEventListener('pointermove', (e) => {
    if (!drawing) return
    here = at(e)
    if (sl) slide(sl.hz ? here.x : here.y); else if (ed) { const v = sel.hz ? here.y : here.x; ed.at = ed.stops.reduce((b, o) => (Math.abs(o.v - v) < Math.abs(b.v - v) ? o : b)) } else if (mv) moveTo(mv.hz ? here.x : here.y); else if (down) line = plan(here); else { relay(); const d = lineAt(here); over = d ? { ...d, group: e.altKey ? [d] : run(d) } : null; overEnd = sel ? endsOf(sel).findIndex(([x, y]) => Math.hypot(here.x - x, here.y - y) <= 9) : -1 }
    overH = !sl && !ed && !mv && !down ? handleAt(here)?.leaf ?? null : null
    if (overH) over = null
    draw()
  })
  svg.addEventListener('pointerleave', () => { if (!down && !mv && !ed && !sl) { here = over = overH = null; draw() } })
  const up = (ok) => {
    if (sl) { if (ok && sl.moved) past.push(sl.was); else if (sl.moved) tree = sl.was; sl = null; dimKey = ''; return draw() } // a panel let go where it was slid to
    if (ed) { // an end let go: the board takes the panels of the stop it rests on
      if (ok && ed.at.rects) { const o = ed.end ? sel.a0 : sel.a1, v = ed.at.v; reshape(ed.at.rects); sel = Math.abs(v - o) < E ? null : { ...sel, [ed.end ? 'a1' : 'a0']: v } }
      ed = null; return draw()
    }
    if (mv) { // a line let go: moved, it stays there; only pressed, it is picked out — either way its handles show
      if (ok && mv.moved) past.push(mv.was); else if (mv.moved) tree = mv.was
      relay()
      const group = ok ? L.lines.filter((d) => mv.group.some((g) => g.n === d.n && g.k === d.k)) : []
      sel = group.length ? selOf(group) : null
      mv = null; return draw()
    }
    if (!down) return
    const { leaf } = down
    if (ok && line) { keep(); for (const r of line.white) cut(r.leaf, line.h ? 'col' : 'row', line.pos) }
    const click = ok && !line
    down = line = null
    draw()
  }
  svg.addEventListener('pointerup', () => up(true))
  svg.addEventListener('pointercancel', () => up(false))
  const key = (e) => {
    if (!el.isConnected) return removeEventListener('keydown', key, true)
    if (e.target.tagName === 'INPUT') return
    if (e.key === 'Escape' && escape && !(drawing && (down || mv || ed || sl || sel || chosen))) return drawing && tree.split ? stage(false) : escape()
    if (!drawing) return
    if (e.key === 'Escape' && (down || mv || ed || sl)) { e.preventDefault(); up(false) }
    else if (e.key === 'Escape' && sel) { sel = null; draw() }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !ed) { // the whole line taken away, where the panels either side can join
      e.preventDefault(); relay()
      const gone = stopsFor(sel, 0).find((o) => o.rects && Math.abs(o.v - sel.a1) < E)
      if (gone) { reshape(gone.rects); sel = null; draw() }
    } else if (e.key === 'Escape' && chosen) { closeDim(); draw() } else if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && !e.shiftKey) { e.preventDefault(); undo() }
  }
  addEventListener('keydown', key, true)
  new ResizeObserver(draw).observe(el)
  if (start) { tree = structuredClone(start); stage(true) } else draw() // a layout that is already there: straight to the board, its panels on it
  return { drawn: () => { if (!drawing || !tree.split) return null; closeDim(); relay(); return tidy(tree) } }
}
