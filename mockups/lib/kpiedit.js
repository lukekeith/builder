// Editing the KPIs of a panel, on the panel itself (scenes/25-kpis.js, its edit mode): the card a tile opens — how
// important it is, what it shows, its accent, swap it, take it off — and the catalog to add or swap from.
//
//   parseKpis(text) → [{ id, as, spark, change, sub, accent }]      write(list) → text      fromSet(name) → list
//   card(anchor, k, { change(), swap(), remove() }) → close()      chooser(anchor, has, pick, closed, spot) → close()
//   anchor: () → the element it is about, asked again whenever that may have moved
//
// The list is kept as one line of text, so it travels like any other setting: 'score:hero,spend:hero:ns,commits' —
// an id, then optionally its importance (hero · compact; standard is not written) and how it is drawn: ns no line of
// days (or c-line · c-dots · c-bars: how that chart is drawn; a solid wash is not written), nc no change, nb nothing
// under the label, b-avg · b-prev a dotted line across the chart at the period's average or the period before's,
// x-time · x-both marks of time under the chart (and its highest and lowest values beside it), det its details written in the tile (not in a tooltip), a-<name> an accent colour.
//
// Both open over the page the panel is on, not inside the panel: a panel one tile high still has room for them.
import { CATALOG, byId, GROUPS, SETS } from './kpi-sample.js'

export const ACCENTS = { blue: '#338ced', teal: '#00a888', purple: '#9887ef', amber: '#d28e05', pink: '#e24d8b', sky: '#81c9fa' }
// how a tile's chart is drawn: the line with a solid wash under it, the line alone, the line over a field of dots, bars — or no chart
const SHOWS = [['change', 'Change'], ['sub', 'Line under the label']]
const CHARTS = [['area', 'Solid'], ['line', 'Line'], ['dots', 'Dots'], ['bars', 'Bars'], ['none', 'None']]
const BASES = [['none', 'None', 'no line across the chart'], ['avg', 'Average', 'a dotted line at the average of the period shown'], ['prev', 'Previous', 'a dotted line at the average of the period before']]
const AXES = [['none', 'None', 'the chart alone'], ['time', 'Time', 'when the chart starts, its middle and its end'], ['both', 'Time + values', 'the same, with its highest and lowest values']]
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const blank = (id, as = 'standard') => ({ id, as, spark: true, chart: 'area', change: true, sub: true, accent: null, details: false, base: 'none', axis: 'none' })

export function parseKpis(text) {
  return String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [id, ...rest] = s.split(':'), k = blank(id)
    for (const r of rest) { if (r === 'hero' || r === 'compact' || r === 'standard' || r === 'full') k.as = r; else if (r === 'ns') k.spark = false; else if (r === 'c-line' || r === 'c-dots' || r === 'c-bars') k.chart = r.slice(2); else if (r === 'nc') k.change = false; else if (r === 'det') k.details = true; else if (r === 'b-avg' || r === 'b-prev') k.base = r.slice(2); else if (r === 'x-time' || r === 'x-both') k.axis = r.slice(2); else if (r === 'nb') k.sub = false; else if (r.startsWith('a-') && ACCENTS[r.slice(2)]) k.accent = r.slice(2) }
    if (k.details && k.as === 'compact') k.as = 'standard' // details in the tile need a tile with room for them
    return k
  }).filter((k) => byId[k.id])
}
export const write = (list) => list.map((k) => [k.id, k.as !== 'standard' ? k.as : '', k.spark === false ? 'ns' : k.chart && k.chart !== 'area' ? `c-${k.chart}` : '', k.change === false ? 'nc' : '', k.details ? 'det' : '', k.base && k.base !== 'none' ? `b-${k.base}` : '', k.axis && k.axis !== 'none' ? `x-${k.axis}` : '', k.sub === false ? 'nb' : '', k.accent ? `a-${k.accent}` : ''].filter(Boolean).join(':')).join(',')
export const fromSet = (name) => (SETS[name] ?? SETS.overview).map((x) => blank(x.id ?? x, x.as))
export const newKpi = blank

const CSS = `
.ke { position: fixed; z-index: 9000; box-sizing: border-box; width: 268px; padding: 10px 12px 12px; border: 1px solid #454d5c; border-radius: 8px; background: #11151c; color: #e8ecf2; font: 12px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; gap: 9px; }
.ke h4 { margin: 0; font-size: 13px; font-weight: 600; } .ke p { margin: 2px 0 0; color: #8d97a8; }
.ke h5 { margin: 0 0 4px; font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #6d778a; }
.ke button { font: inherit; color: #c3cad6; background: none; border: 1px solid rgba(255, 255, 255, .14); border-radius: 6px; padding: 4px 9px; cursor: pointer; white-space: nowrap; }
.ke button:hover { color: #fff; border-color: rgba(255, 255, 255, .3); background: rgba(255, 255, 255, .06); }
.ke button.on { color: #fff; background: rgba(255, 255, 255, .12); border-color: rgba(255, 255, 255, .34); }
.ke .seg { display: flex; } .ke .seg button { flex: 1; border-radius: 0; margin-left: -1px; padding-left: 4px; padding-right: 4px; text-align: center; }
.ke button:disabled { opacity: .35; pointer-events: none; }
.ke .seg button:first-child { border-radius: 6px 0 0 6px; margin-left: 0; } .ke .seg button:last-child { border-radius: 0 6px 6px 0; }
.ke label { display: flex; align-items: center; gap: 6px; padding: 2px 0; cursor: pointer; color: #c3cad6; } .ke label:hover { color: #fff; }
.ke .sw { display: flex; gap: 6px; align-items: center; } .ke .sw button { width: 20px; height: 20px; padding: 0; border-radius: 5px; background: var(--c, none); line-height: 1; }
.ke .sw button.on { outline: 2px solid #fff; outline-offset: 1px; }
.ke .foot { display: flex; gap: 6px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, .1); } .ke .foot i { flex: 1; }
.ke .del:hover { color: #ff7b7f; border-color: rgba(229, 72, 77, .6); background: rgba(229, 72, 77, .1); }
/* editing one KPI: the page goes dark but for that tile, and a press on the dark is done */
.ke-dark { position: fixed; inset: 0; z-index: 8998; cursor: default; }
.ke-hole { position: fixed; z-index: 8999; pointer-events: none; box-sizing: border-box; border: 1px solid #c3cad6; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .72); }
.ke-ring { position: fixed; z-index: 8990; pointer-events: none; box-sizing: border-box; border: 2px solid #338ced; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .6); opacity: 0; transition: opacity .16s ease; }
.ke-ring.in { opacity: 1; }
.ke-off { position: fixed; inset: 0; z-index: 8989; }
.ke-add { position: fixed; z-index: 8995; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 14px; border: 0; border-radius: 0 0 8px 8px; background: #338ced; color: #fff; font: 600 12px/1 system-ui, sans-serif; white-space: nowrap; cursor: pointer; opacity: 0; transition: opacity .16s ease; }
.ke-add.up { border-radius: 8px 8px 0 0; } .ke-add.in { opacity: 1; } .ke-add:hover { background: #4b9cf2; }
.ke .grab { cursor: grab; margin: -10px -12px 0; padding: 10px 12px 0; user-select: none; } .ke.dragging, .ke.dragging .grab { cursor: grabbing; }
.ke .grab h4 { display: flex; align-items: center; gap: 7px; } .ke .grab h4 svg { color: #566074; flex: none; } .ke .grab:hover h4 svg { color: #c3cad6; }
.ke .foot .ic { width: 30px; height: 28px; padding: 0; display: grid; place-items: center; }
.ke .foot .go { height: 28px; padding: 0 14px; color: #0b0e14; background: #e8ecf2; border-color: #e8ecf2; font-weight: 600; } .ke .foot .go:hover { background: #fff; color: #0b0e14; }
.ke.card { width: 720px; max-width: calc(100vw - 12px); padding: 14px 16px 16px; gap: 12px; font-size: 13px; } .ke.card .grab { margin: -14px -16px 0; padding: 14px 16px 0; } .ke.card .size, .ke.card .lay { gap: 8px; } .ke.card .size button { font-size: 11px; padding-bottom: 6px; } .ke.card .lay button { font-size: 12px; line-height: 15px; padding: 6px 6px 7px; }
.ke .more { align-self: flex-start; border: 0; padding: 0; color: #8d97a8; text-decoration: underline; text-underline-offset: 2px; } .ke .more:hover { background: none; color: #fff; }
.ke .cust { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; align-items: start; }
.ke .lay .pv { display: block; border-radius: 3px; background: #06080c; }
.ke .lay { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); align-content: start; gap: 8px; max-height: min(440px, 50vh); overflow-y: auto; overscroll-behavior: contain; margin-right: -8px; padding-right: 8px; scrollbar-width: thin; scrollbar-color: #454d5c transparent; }
.ke .lay button { flex: none; }
.ke .lay button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 4px 4px 5px; color: #8d97a8; white-space: normal; text-align: center; font-size: 11px; line-height: 13px; }
.ke .lay button svg { display: block; width: 100%; height: auto; border-radius: 3px; background: #0b0e14; color: #c3cad6; }
.ke .lay button.on { color: #fff; border-color: #338ced; background: rgba(51, 140, 237, .14); box-shadow: inset 0 0 0 1px #338ced; } .ke .lay button.on svg { color: #fff; }
/* the layouts as one sheet: a line round it and between each, no gaps and no corners; the one chosen is ringed */
.ke.card .lay { gap: 1px; padding: 1px; margin-right: 0; }
.ke.card .lay button { padding: 0; border: 0; border-radius: 0; background: #06080c; box-shadow: 0 0 0 1px #454d5c; position: relative; }
.ke.card .lay button:hover { background: #0b0e14; z-index: 1; box-shadow: 0 0 0 1px #8d97a8; }
.ke.card .lay button.on { z-index: 2; box-shadow: 0 0 0 1px #338ced, inset 0 0 0 1px #338ced; background: #06080c; }
.ke.card .lay .pv { border-radius: 0; background: none; } .ke.card .lay button:not(.on) .pv { opacity: .75; } .ke.card .lay button:hover .pv { opacity: 1; }
.ke .size { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.ke .size button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 0 0 4px; overflow: hidden; color: #6d778a; text-transform: uppercase; letter-spacing: .06em; font-size: 10px; font-weight: 600; text-align: center; }
.ke .size button svg { display: block; width: 100%; height: auto; background: #1a1f29; color: #c3cad6; }
.ke .size button.on { color: #fff; border-color: #338ced; box-shadow: inset 0 0 0 1px #338ced; } .ke .size button:not(.on) svg { opacity: .6; } .ke .size button:hover svg { opacity: 1; }
.ke .shut { position: absolute; right: 6px; top: 6px; width: 22px; height: 22px; padding: 0; border: 0; font-size: 15px; line-height: 1; color: #8d97a8; }
.ke { position: fixed; }
/* in and out: the dark comes up and the editor slides the last few pixels from the tile's side; out is the same, back */
.ke, .ke-hole { opacity: 0; transition: opacity .16s ease, transform .16s ease; }
.ke { transform: translate(var(--from-x, 0), var(--from-y, 0)); }
.ke.in, .ke-hole.in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .ke, .ke-hole { transition: none; } }
.ke.pick { width: 320px; padding: 0; gap: 0; max-height: 360px; overflow: hidden; }
.ke.pick input { box-sizing: border-box; width: 100%; height: 34px; flex: none; padding: 0 12px; border: 0; border-bottom: 1px solid rgba(255, 255, 255, .1); outline: none; background: none; color: #e8ecf2; font: inherit; }
.ke.pick .opts { overflow: auto; scrollbar-width: thin; padding: 4px 0 6px; }
.ke.pick h5 { margin: 0; padding: 8px 12px 3px; }
.ke.pick .opt { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 10px; width: 100%; padding: 5px 12px; border: 0; border-radius: 0; text-align: left; white-space: normal; }
.ke.pick .opt b { font-weight: 500; color: #e8ecf2; } .ke.pick .opt small { grid-column: 1; color: #8d97a8; font-size: 11px; }
.ke.pick .opt em { grid-row: 1 / 3; grid-column: 2; align-self: center; font-style: normal; color: #6d778a; font-size: 11px; }
.ke.pick .opt.has b { color: #8d97a8; } .ke.pick .none { padding: 16px; color: #6d778a; text-align: center; }
`
/**
 * el, opened beside what anchor() gives (an element of this page), over the page the panel is on.
 * spot: everything but the anchor goes dark, so what is being edited is the one thing lit — and a press anywhere on
 * the dark puts el away. Without it el opens under the anchor. → { close(), place() — again, when the anchor has moved }
 */
let keptAt = null // where the editor was last dragged to: it opens there again, not beside the next tile
function open(anchor, el, closed, spot = false, floats = false) {
  const frame = (() => { try { return window.frameElement } catch { return null } })()
  const doc = frame?.ownerDocument ?? document, win = doc.defaultView
  if (!doc.getElementById('ke-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="ke-css">${CSS}</style>`)
  const dark = spot ? Object.assign(doc.createElement('div'), { className: 'ke-dark' }) : null, hole = spot ? Object.assign(doc.createElement('div'), { className: 'ke-hole' }) : null
  if (spot) doc.body.append(dark, hole)
  doc.body.append(el)
  let placed = false
  const place = () => {
    const at = anchor()
    if (!at) return
    const f = at.ownerDocument === doc ? { left: 0, top: 0 } : frame?.getBoundingClientRect() ?? { left: 0, top: 0 }, a = at.getBoundingClientRect() // what it is about may be on the page itself
    const x = f.left + a.left, y = f.top + a.top, w = el.offsetWidth, h = el.offsetHeight, W = win.innerWidth, H = win.innerHeight, clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
    if (spot) Object.assign(hole.style, { left: `${x}px`, top: `${y}px`, width: `${a.width}px`, height: `${a.height}px` })
    // floating: it is put beside the tile once (or where it was last dragged to) and then stays — the tile may change size under it
    if (floats && placed) { el.style.left = `${clamp(el.offsetLeft, 6, Math.max(6, W - w - 6))}px`; el.style.top = `${clamp(el.offsetTop, 6, Math.max(6, H - h - 6))}px`; return }
    placed = true
    if (floats && keptAt) { el.style.left = `${clamp(keptAt.x, 6, Math.max(6, W - w - 6))}px`; el.style.top = `${clamp(keptAt.y, 6, Math.max(6, H - h - 6))}px`; return }
    const right = x + a.width + 8, left = x - w - 8, below = y + a.height + 6, above = y - h - 6
    if (spot && (right + w <= W - 6 || left >= 6)) { // beside it: right if there is room, else left
      el.style.left = `${right + w <= W - 6 ? right : left}px`; el.style.top = `${clamp(y, 6, H - h - 6)}px`
      el.style.setProperty('--from-x', right + w <= W - 6 ? '-8px' : '8px'); el.style.setProperty('--from-y', '0px')
    } else {
      el.style.left = `${clamp(x, 6, W - w - 6)}px`; el.style.top = `${Math.max(6, below + h <= H - 6 ? below : above >= 6 ? above : H - h - 6)}px`
      el.style.setProperty('--from-x', '0px'); el.style.setProperty('--from-y', below + h <= H - 6 ? '-6px' : '6px')
    }
  }
  place()
  void el.offsetWidth; el.classList.add('in'); hole?.classList.add('in') // from where it was placed, in
  // dragged by its heading, anywhere on the page
  let from = null
  const move = (e) => { if (!from) return; el.style.left = `${Math.max(6, Math.min(e.clientX - from.x, win.innerWidth - el.offsetWidth - 6))}px`; el.style.top = `${Math.max(6, Math.min(e.clientY - from.y, win.innerHeight - el.offsetHeight - 6))}px` }
  const let_ = () => { if (!from) return; from = null; keptAt = { x: el.offsetLeft, y: el.offsetTop }; el.classList.remove('dragging'); doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', let_) }
  if (floats) el.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !e.target.closest('.grab') || e.target.closest('button')) return; e.preventDefault(); from = { x: e.clientX - el.offsetLeft, y: e.clientY - el.offsetTop }; el.classList.add('dragging'); doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', let_) })
  let shut = false
  const close = () => { if (shut) return; shut = true; let_(); el.classList.remove('in'); hole?.classList.remove('in'); dark?.remove(); el.style.pointerEvents = 'none'; win.setTimeout(() => { el.remove(); hole?.remove() }, 180); win.removeEventListener('resize', place); for (const d of docs) { d.removeEventListener('pointerdown', out, true); d.removeEventListener('keydown', key, true) } closed?.() }
  const out = (e) => { if (!el.contains(e.target)) { if (e.target === dark) e.preventDefault(); close() } }
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  const docs = new Set([doc, document])
  win.addEventListener('resize', place)
  setTimeout(() => { if (!shut) for (const d of docs) { d.addEventListener('pointerdown', out, true); d.addEventListener('keydown', key, true) } }) // not the press that opened it
  return { close, place }
}

/**
 * The panel being edited, marked on the page it is on: a blue line round it, and everything else dark. A press on
 * the dark is done(). → off(). On a page of its own (no panel round the view) there is nothing to mark.
 */
export function marked(done, add) {
  const frame = (() => { try { return window.frameElement } catch { return null } })(), cell = frame?.parentElement
  if (!cell) return null
  const doc = frame.ownerDocument, win = doc.defaultView
  if (!doc.getElementById('ke-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="ke-css">${CSS}</style>`)
  // the dark is a thing of its own over the page, with a hole where the panel is: a press on it is caught here even
  // where what is under it is another panel's frame, which would otherwise keep the press to itself
  const ring = Object.assign(doc.createElement('div'), { className: 'ke-ring' }), off = Object.assign(doc.createElement('div'), { className: 'ke-off' })
  // adding is a button hung on the outside of the blue line, over the dark: under the panel, or above it when the
  // panel is at the foot of the page
  const plus = Object.assign(doc.createElement('button'), { className: 'ke-add', title: 'add a KPI from the catalog', innerHTML: `${PLUS}Add a KPI` })
  plus.addEventListener('click', () => add(plus))
  doc.body.append(off, ring, plus)
  const place = () => { const r = cell.getBoundingClientRect(); Object.assign(ring.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); const under = r.bottom + plus.offsetHeight + 4 <= win.innerHeight, over = r.top - plus.offsetHeight >= 0; plus.classList.toggle('up', !under && over); Object.assign(plus.style, { left: `${r.left + r.width / 2}px`, top: `${under ? r.bottom : over ? r.top - plus.offsetHeight : r.bottom - plus.offsetHeight - 2}px` }); off.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${r.left}px ${r.top}px, ${r.right}px ${r.top}px, ${r.right}px ${r.bottom}px, ${r.left}px ${r.bottom}px, ${r.left}px ${r.top}px)` }
  place(); void ring.offsetWidth; ring.classList.add('in'); plus.classList.add('in')
  const watch = new win.ResizeObserver(place); watch.observe(cell); watch.observe(doc.documentElement)
  const out = (e) => { if (!cell.contains(e.target) && !e.target.closest?.('.ke, .ke-dark, .ke-add')) done() }
  doc.addEventListener('pointerdown', out, true)
  return () => { watch.disconnect(); doc.removeEventListener('pointerdown', out, true); off.remove(); plus.remove(); ring.classList.remove('in'); win.setTimeout(() => ring.remove(), 180) }
}

const PLUS = '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>'
const GRIP = '<svg viewBox="0 0 8 14" width="7" height="12" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/><circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/><circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/></svg>'
const ICON = (d) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const TRASH = ICON('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.500 7M10 11v5M14 11v5"/>'), SWAP = ICON('<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>')
// The layouts a tile can be given: each is a whole way of drawing it — whether it has a chart and which kind, the
// line across it, its axis labels, its details — picked by its picture, with nothing more to set afterwards.
const L = (id, name, says, set) => ({ id, name, says, set: { spark: true, chart: 'area', base: 'none', axis: 'none', details: false, change: true, ...set } })
const LAYOUTS = [
  L('figure', 'Figure', 'the figure and its change, no chart', { spark: false }),
  L('area', 'Area chart', 'the figure with a filled chart of the period'),
  L('line', 'Line chart', 'the figure with a line alone'),
  L('dots-avg', 'Dotted, with average and dates', 'a dotted fill, a dotted line at the average, and when the chart starts and ends', { chart: 'dots', base: 'avg', axis: 'time' }),
  L('line-prev', 'Line against the period before', 'a line, a dotted line at the average of the period before, dates and values', { chart: 'line', base: 'prev', axis: 'both' }),
  L('area-axes', 'Area chart with dates and values', 'a filled chart with when it starts and ends and its highest and lowest values', { axis: 'both' }),
  L('bars', 'Bars with dates', 'a bar for each step of the period, and when it starts and ends', { chart: 'bars', axis: 'time' }),
  L('details', 'Details and chart', 'what it measures and what it was before, written in the tile, with its chart', { details: true }),
  L('details-avg', 'Details, dotted with average', 'its details written in the tile, over a dotted chart with its average and dates', { details: true, chart: 'dots', base: 'avg', axis: 'time' }),
  L('details-only', 'Details, no chart', 'the figure with its details under it', { details: true, spark: false }),
  // the one-line size has its own: there is a line of room, so a chart is a small one at its end
  L('sm', 'Figure and change', 'label, figure and change on one line', { spark: false }),
  L('sm-plain', 'Figure only', 'label and figure, nothing else', { spark: false, change: false }),
  L('sm-line', 'With a small line', 'label, figure and change, and a small line of the period at the end', { chart: 'line' }),
  L('sm-bars', 'With small bars', 'label, figure and change, and small bars of the period at the end', { chart: 'bars' }),
]
// Which layouts each size offers — only what reads at that size — and how its pictures are drawn: the tile's own
// shape at that size (w × h, shown smaller) and how many across. The first is what a tile is given on coming to the size.
const FOR = {
  compact: { ids: ['sm', 'sm-plain', 'sm-line', 'sm-bars'], w: 420, h: 46, cols: 2 },
  standard: { ids: ['area', 'figure', 'line', 'bars', 'dots-avg', 'details-only'], w: 270, h: 170, cols: 3 },
  hero: { ids: ['area', 'figure', 'line', 'dots-avg', 'line-prev', 'area-axes', 'bars', 'details', 'details-avg', 'details-only'], w: 540, h: 180, cols: 2 },
  full: { ids: ['area-axes', 'dots-avg', 'line-prev', 'bars', 'area', 'details', 'details-avg'], w: 980, h: 190, cols: 1 },
}
const offered = (k) => FOR[k.as].ids.map((id) => LAYOUTS.find((l) => l.id === id))
const same = (k, set) => (k.spark !== false) === set.spark && !!k.details === set.details && (k.change !== false) === set.change && (!set.spark || ((k.chart ?? 'area') === set.chart && (k.base ?? 'none') === set.base && (k.axis ?? 'none') === set.axis))
const layoutOf = (k) => offered(k).find((l) => same(k, l.set))?.id ?? null // null: drawn some way no layout is (an older setting)
// The sizes a tile comes in, drawn side by side to scale with each other: [importance, name, what it is, its share of the row]
const ROW = '<rect x="8.5" y="14.5" width="47" height="19" fill="none" stroke="currentColor" opacity=".35"/>', MINE = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="1.6"/>`, CUT = (x) => `<path d="M${x} 14.5v19" stroke="currentColor" opacity=".35"/>`
const SIZES = [
  ['compact', 'sm', 'minor: label, figure and change on one line — no chart, no details', ROW + MINE(8.5, 21, 23, 5)],
  ['standard', 'md', 'one cell of the grid: the figure, its change and what its layout adds', ROW + CUT(26.5) + CUT(41.5) + MINE(8.5, 14.5, 18, 19)],
  ['hero', 'lg', 'emphasized: a larger figure, and twice as wide in a grid', ROW + CUT(41.5) + MINE(8.5, 14.5, 33, 19)],
  ['full', 'full', 'emphasized, and a whole row of the grid to itself', MINE(8.5, 14.5, 47, 19)],
]
/** the card of one KPI on the panel: k is changed in place, and change() told; swap() and remove() are the panel's */
export function card(anchor, k, { change, swap, remove, closed, preview, css }) {
  const el = document.createElement('div'), c = byId[k.id]
  el.className = 'ke card'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${c.title}: how it is shown`)
  let more = false // the levers, opened
  let draw = () => {
    const lay = layoutOf(k), small = k.as === 'compact'
    const seg = (name, key, items, now) => `<div><h5>${name}</h5><div class=seg>${items.map(([v, t, says]) => `<button data-${key}=${v}${now === v ? ' class=on' : ''}${says ? ` title="${says}"` : ''}>${t}</button>`).join('')}</div></div>`
    el.innerHTML = `<div class=grab title="drag to move this editor"><h4>${GRIP}${esc(c.title)}</h4><p>${esc(c.about)}</p></div>`
      // how big it is — the sizes pictured in a row of the grid — and, unless it is the one-line size, how it is drawn
      + `<div><h5>Size</h5><div class=size>${SIZES.map(([v, name, says, share]) => `<button data-as=${v}${k.as === v ? ' class=on' : ''} title="${says}"><svg viewBox="0 0 64 48" aria-hidden="true">${share}</svg><span>${name}</span></button>`).join('')}</div></div>`
      + (`<div><h5>Layout</h5><div class=lay style="--cols:${FOR[k.as].cols}">${offered(k).map((l) => `<button data-lay=${l.id}${l.id === lay ? ' class=on' : ''} title="${l.name}: ${l.says}" aria-label="${l.name}">${preview ? `<span class=pv data-pv=${l.id}></span>` : `<span>${l.name}</span>`}</button>`).join('')}</div></div>`)
      + `<div><h5>Accent</h5><div class=sw><button data-accent=""${k.accent ? '' : ' class=on'} title="none">–</button>${Object.entries(ACCENTS).map(([name, col]) => `<button data-accent=${name}${k.accent === name ? ' class=on' : ''} style="--c:${col}" title="${name}" aria-label="${name}"></button>`).join('')}</div></div>`
      // every lever, for a tile no layout draws: opened by hand, and left open while the editor is
      + `<button class=more data-do=more aria-expanded=${more}>${more ? 'Hide customize' : 'Customize'}</button>`
      + (more ? `<div class=cust>${seg('Chart', 'chart', small ? CHARTS.filter(([v]) => v === 'none' || v === 'line' || v === 'bars') : CHARTS, k.spark === false || (small && k.chart !== 'line' && k.chart !== 'bars') ? 'none' : k.chart ?? 'area')}`
        + (small || k.spark === false ? '' : seg('Baseline', 'base', BASES, k.base ?? 'none') + seg('Axis labels', 'axis', AXES, k.axis ?? 'none'))
        + (small ? '' : seg('KPI details', 'details', [['0', 'Show in tooltip', 'what it measures and what it was before, on hover'], ['1', 'Show in KPI', 'the same, written in the tile']], k.details ? '1' : '0'))
        + `<div><h5>Shows</h5>${SHOWS.filter(([key]) => !small || key === 'change').map(([key, name]) => `<label><input type=checkbox data-flag=${key}${k[key] !== false ? ' checked' : ''}>${name}</label>`).join('')}</div></div>` : '')
      + `<div class=foot><button data-do=remove class="ic del" title="take this KPI off the panel" aria-label="remove this KPI">${TRASH}</button><button data-do=swap class=ic title="swap it for another KPI, drawn the same way" aria-label="swap for another KPI">${SWAP}</button><i></i><button data-do=shut class=go title="done (Esc, or click anywhere off it)">Done</button></div>`
  }
  // each layout's picture is the KPI's own tile in that layout, drawn at a readable size and shown small (zoom): it
  // is in a shadow root, so the view's styles for a tile come with it and nothing of the page's reaches it
  const pictures = () => {
    if (!preview) return
    // at the tile's own size on the panel, so each picture is exactly what picking it gives — the same wrapping, the
    // same room for its chart — only smaller
    const at = anchor()?.getBoundingClientRect(), PV = at?.width > 8 && at.height > 8 ? { w: at.width, h: at.height } : FOR[k.as]
    for (const host of el.querySelectorAll('.pv')) {
      const l = LAYOUTS.find((x) => x.id === host.dataset.pv), root = host.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${css()} :host { display: block; overflow: hidden; pointer-events: none; text-align: left; text-transform: none; letter-spacing: normal; font: 12px/16px system-ui, sans-serif; } .fit { zoom: ${host.clientWidth / PV.w}; width: ${PV.w}px; height: ${PV.h}px; } .fit .kt { width: 100%; height: 100%; box-shadow: none; }</style><div class=fit>${preview({ ...k, ...l.set })}</div>`
    }
  }
  const drawn = draw
  draw = () => { const at = el.querySelector('.lay')?.scrollTop ?? 0; drawn(); if (el.isConnected) pictures(); const lay = el.querySelector('.lay'); if (lay) lay.scrollTop = at } // the list stays where it was scrolled to
  drawn()
  const { close, place } = open(anchor, el, closed, true, true)
  pictures(); el.querySelector('.lay .on')?.scrollIntoView({ block: 'nearest' })
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.do === 'shut') return close()
    if (b.dataset.do === 'more') { more = !more; draw(); return place() }
    if (b.dataset.chart) { k.spark = b.dataset.chart !== 'none'; if (k.spark) k.chart = b.dataset.chart }
    else if (b.dataset.base) k.base = b.dataset.base
    else if (b.dataset.axis) k.axis = b.dataset.axis
    else if (b.dataset.details) k.details = b.dataset.details === '1'
    else if (b.dataset.lay) Object.assign(k, LAYOUTS.find((l) => l.id === b.dataset.lay).set)
    else if (b.dataset.as) { k.as = b.dataset.as; if (!layoutOf(k)) Object.assign(k, offered(k)[0].set) } // a layout this size does not offer gives way to the size's usual one
    else if ('accent' in b.dataset) k.accent = b.dataset.accent || null
    else if (b.dataset.do === 'swap') { close(); return swap() }
    else if (b.dataset.do === 'remove') { close(); return remove() }
    change(); draw(); place() // the tile first: the pictures are drawn at the size it now is
  })
  el.addEventListener('change', (e) => { const t = e.target; if (!t.dataset.flag) return; k[t.dataset.flag] = t.checked; change(); draw(); place() })
  return close
}

/** the catalog to add or swap from: has — the ids on the panel now; pick(id) with the one chosen */
export function chooser(anchor, has, pick, closed, spot = false) {
  const el = document.createElement('div')
  el.className = 'ke pick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'choose a KPI')
  el.innerHTML = '<input placeholder="Search the KPIs…" aria-label="search the KPIs"><div class=opts></div>'
  const opts = el.querySelector('.opts'), inp = el.querySelector('input')
  const fill = () => {
    const q = inp.value.trim().toLowerCase()
    opts.innerHTML = Object.entries(GROUPS).map(([g, name]) => {
      const hits = CATALOG.filter((k) => k.group === g && (!q || `${k.title} ${k.about} ${name}`.toLowerCase().includes(q)))
      return hits.length ? `<h5>${esc(name)}</h5>${hits.map((k) => `<button class="opt${has.has(k.id) ? ' has' : ''}" data-id=${k.id}><b>${esc(k.title)}</b><small>${esc(k.about)}</small>${has.has(k.id) ? '<em>on the panel</em>' : k.comparable ? '<em>comparable</em>' : ''}</button>`).join('')}` : ''
    }).join('') || '<div class=none>Nothing by that name.</div>'
  }
  fill()
  const { close } = open(anchor, el, closed, spot)
  inp.addEventListener('input', fill)
  opts.addEventListener('click', (e) => { const b = e.target.closest('.opt'); if (b) { close(); pick(b.dataset.id) } })
  inp.focus()
  return close
}
