// KPI chart: one figure over a period, as a line — its value large above it, how it changed against the period
// before — with the room under the line filled by a field of dots that thin out as they fall away from it
// (docs/specs/2026-12-29-kpi-panels-design.md).
//
// The same chart from plain to busy, each a setting:
//   · axes      simple — the line and three marks of time; under the pointer, its values come up at the right
//               full   — ticks along the bottom and values up the side, with faint lines across
//   · against   a second figure on a scale of its own, at the left (two axes)
//   · sections  the line and its dots coloured in stretches: above or below the period before's usual, or by day/week
//   · trends    a moving average, a straight fit, the period before drawn under it — or all three
//   · counted   a figure that is counted (spend, commits) as its level through the period, or as its running total
// Under the pointer: a line down the chart, the moment, and each line's value there.
//
// The figures are the monitor's own where there are any (lib/kpi-real.js), else made up (lib/kpi-sample.js) and marked so. ?kpi=<id> ; ?vs=<id> ; ?axes=simple|full ;
// ?sections=none|usual|spans ; ?trends=none|average|fit|before|all ; ?as=level|total ; ?period=1|7|30|90
import { CATALOG, byId, GROUPS, figure } from '../lib/kpi-sample.js'
import { fmt, change, status } from '../lib/kpi.js'
import { real, made } from '../lib/kpi-real.js'
import { records } from '../lib/api.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [[1, '24 hours', '1D'], [7, '7 days', '1W'], [30, '30 days', '1M'], [90, '90 days', '3M']]
const COLOR = { good: '#3fb950', warn: '#d28e05', bad: '#e5484d', neutral: '#aab3c2' }, SECOND = '#338ced', SPANS = ['#338ced', '#00a888', '#9887ef', '#d28e05', '#e24d8b', '#81c9fa']
const pick = (key, values, d) => (values.includes(q.get(key)) ? q.get(key) : d)
const state = {
  kpi: byId[q.get('kpi')] ? q.get('kpi') : 'spend', vs: byId[q.get('vs')] ? q.get('vs') : '',
  axes: pick('axes', ['simple', 'full'], 'simple'), sections: pick('sections', ['none', 'usual', 'spans'], 'none'),
  trends: pick('trends', ['none', 'average', 'fit', 'before', 'all'], 'none'), as: pick('as', ['level', 'total'], 'level'),
  days: PERIODS.some(([d]) => d === +q.get('period')) ? +q.get('period') : 30,
}

document.title = '27 KPI chart — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .kc { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .kc-ex { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 14px; border-bottom: 1px solid #333945; color: var(--dim); font-size: 11px; }
  .kc-ex div { display: flex; align-items: center; gap: 6px; }
  .kc-ex button, .kc-ex select { font: inherit; color: var(--dim); background: none; border: 1px solid #333945; border-radius: 4px; padding: 2px 8px; cursor: pointer; }
  .kc-ex select { background: #0b0e14; color: var(--text); }
  .kc-ex button:hover { color: var(--text); background: rgba(255, 255, 255, .06); }
  .kc-ex button.on { color: var(--text); background: #1a1f29; }
  .kc-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; container-type: size; }
  .kc-head { flex: none; display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 14px; padding: clamp(6px, 4cqh, 18px) clamp(10px, 2.4cqw, 28px) 0; min-width: 0; }
  .kc-head .l { flex: 0 0 100%; color: var(--dim); font-size: clamp(11px, 3.4cqh, 13px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kc-head .v { font-size: clamp(18px, min(13cqh, 7cqw), 56px); line-height: 1.15; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -.1em; padding-right: .1em; white-space: nowrap; }
  .kc-head .c { display: flex; align-items: center; gap: .45em; font-size: clamp(11px, min(4.4cqh, 2.6cqw), 16px); font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--st); }
  .kc-head .c span { color: #6d778a; }
  .kc-head .c svg { width: .8em; height: .8em; flex: none; }
  .kc-head .k2 { margin-left: auto; display: flex; align-items: center; gap: 6px; color: var(--dim); white-space: nowrap; }
  .kc-head .k2 i { width: 10px; height: 2px; background: ${SECOND}; } .kc-head .k2 b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
  @container (max-height: 150px) { .kc-head .l { flex: 0 1 auto; order: -1; } }
  .kc-plot { position: relative; flex: 1 1 0; min-height: 0; cursor: crosshair; }
  .kc-plot canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .kc-when { position: absolute; top: 2px; padding: 3px 8px; border: 1px solid #333945; border-radius: 4px; background: #11151c; color: var(--dim); font-size: 11px; line-height: 15px; white-space: nowrap; pointer-events: none; transform: translateX(-50%); }
  .kc-when b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; } .kc-when u { text-decoration: none; color: ${SECOND}; }
  .kc-when[hidden] { display: none; }
</style>`)

const app = document.getElementById('app')
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
app.innerHTML = `<div class=kc style="padding-top:${Math.max(+q.get('top') || 0, bar ? 32 : 0)}px"><div class=kc-body><div class=kc-head></div><div class=kc-plot><canvas class=base></canvas><canvas class=over></canvas><div class=kc-when hidden></div></div></div></div>`
const head = app.querySelector('.kc-head'), plot = app.querySelector('.kc-plot'), base = plot.querySelector('.base'), over = plot.querySelector('.over'), when = plot.querySelector('.kc-when')

const CHOICES = [
  ['axes', 'axes', [['simple', 'simple'], ['full', 'full']]],
  ['sections', 'sections', [['none', 'none'], ['usual', 'above · below usual'], ['spans', 'by span']]],
  ['trends', 'trends', [['none', 'none'], ['average', 'average'], ['fit', 'straight fit'], ['before', 'period before'], ['all', 'all']]],
  ['as', 'counted as', [['level', 'level'], ['total', 'running total']]],
  ['days', 'period', PERIODS.map(([d, t]) => [d, t])],
]
// On a page of its own (the catalog): what a panel's settings would choose is chosen here instead.
if (!q.has('widget')) {
  const ex = document.createElement('div'), opts = (sel, none) => (none ? '<option value="">none</option>' : '') + Object.entries(GROUPS).map(([g, name]) => `<optgroup label="${esc(name)}">${CATALOG.filter((k) => k.group === g && k.unit !== 'text').map((k) => `<option value="${k.id}"${k.id === sel ? ' selected' : ''}>${esc(k.title)}</option>`).join('')}</optgroup>`).join('')
  ex.className = 'kc-ex'
  ex.innerHTML = `<div><span>figure</span><select data-k=kpi>${opts(state.kpi)}</select></div><div><span>against</span><select data-k=vs>${opts(state.vs, true)}</select></div>`
    + CHOICES.map(([key, name, items]) => `<div><span>${name}</span>${items.map(([v, t]) => `<button data-k=${key} data-v="${v}">${t}</button>`).join('')}</div>`).join('')
  ex.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state[b.dataset.k] = b.dataset.k === 'days' ? +b.dataset.v : b.dataset.v; draw() })
  ex.addEventListener('change', (e) => { if (e.target.dataset.k) { state[e.target.dataset.k] = e.target.value; draw() } })
  app.querySelector('.kc').prepend(ex)
}

const ARROW = { up: '<svg viewBox="0 0 10 10"><path d="M5 1.5 9 8H1z" fill="currentColor"/></svg>', down: '<svg viewBox="0 0 10 10"><path d="M5 8.5 1 2h8z" fill="currentColor"/></svg>', flat: '<svg viewBox="0 0 10 10"><path d="M1.5 5h7" stroke="currentColor" stroke-width="1.6"/></svg>' }
const counted = (k) => k.how === 'sum'
/** a line of the chart: the points of a figure over the period, and of the period before */
function line(id) {
  const k = byId[id], f = figure(id, state.days), total = state.as === 'total' && counted(k), per = 24 / (f.step / 3600e3)
  const run = (xs) => { let a = 0; return xs.map((v) => (a += v / per)) } // a counted figure's steps are a rate by the day: summed, its running total
  const smooth = (xs) => { const w = Math.max(1, Math.round(per / 4)); return xs.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(xs.length - 1, i + w); j++) { s += xs[j]; n++ } return s / n }) }
  const shape = (xs) => (total ? run(xs) : counted(k) ? smooth(xs) : xs)
  if (!f.detail.length) f.detail = [0, 0] // nothing on record in the period
  if (!f.before.length) f.before = f.detail.map(() => 0)
  const ch = change(f.cur, f.prev, k.unit), st = status(ch, k.good, k.alert, f.cur)
  const show = (v) => (k.plain ? (+v).toFixed(v < 10 ? 2 : 1) : fmt(k.unit, v))
  return { k, f, ch, st, show, total, xs: shape(f.detail), was: shape(f.before), unit: total || !counted(k) ? '' : ' a day' }
}
const nice = (lo, hi, n) => { // round values across lo…hi, about n of them
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  return out
}
const at = (L, t) => new Date(L.end - (L.xs.length - 1 - t) * L.f.step) // a real-time figure's points are seconds apart
const stamp = (d, long) => (byId[state.kpi].motion ? d.toLocaleTimeString() : long ? d.toLocaleString(undefined, state.days <= 7 ? { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }) : state.days === 1 ? d.toLocaleTimeString(undefined, { hour: 'numeric' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))

let S = null // what is drawn: the lines, the box of the plot, the scales
function draw() {
  for (const b of app.querySelectorAll('.kc-ex button')) b.classList.toggle('on', String(state[b.dataset.k]) === b.dataset.v)
  const A = line(state.kpi), B = state.vs && state.vs !== state.kpi ? line(state.vs) : null
  A.end = Date.now(); if (B) B.end = A.end
  const col = COLOR[A.st]
  head.style.setProperty('--st', col)
  head.innerHTML = `<span class=l>${esc(A.k.title)}${A.total ? ' · running total' : ''} · ${A.f.motion ? 'the last three minutes' : PERIODS.find(([d]) => d === state.days)[1].toLowerCase()}</span><b class=v>${esc(A.show(A.total ? A.xs.at(-1) : A.f.cur))}</b>`
    + (A.ch ? `<span class=c>${ARROW[A.ch.dir]}<b>${A.ch.dir === 'flat' ? 'no change' : A.ch.pctText}</b>${A.ch.dir === 'flat' ? '' : `<span>${esc(A.ch.text)}</span>`}</span>` : '')
    + (B ? `<span class=k2><i></i>${esc(B.k.title)} <b>${esc(B.show(B.total ? B.xs.at(-1) : B.f.cur))}</b></span>` : '')
  const W = plot.clientWidth, H = plot.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2)
  if (W < 20 || H < 20) return
  for (const c of [base, over]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
  const g = base.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
  const full = state.axes === 'full' && W > 220 && H > 90, labels = H > 60
  g.font = '11px system-ui, sans-serif'
  const want = (t) => state.trends === t || state.trends === 'all'
  // the scale of each line: its own values, the period before's when that is drawn, a little room above
  const scale = (L, n) => {
    const all = want('before') ? [...L.xs, ...L.was] : L.xs
    let lo = Math.min(...all), hi = Math.max(...all)
    if (lo >= 0 && lo < (hi - lo) * 1.5) lo = 0; else lo -= (hi - lo) * 0.12
    hi += (hi - lo) * 0.08
    const ticks = nice(lo, hi, n)
    if (full && ticks.length > 1) { lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks.at(-1)) }
    return { lo, hi, ticks }
  }
  const yn = Math.max(2, Math.min(6, Math.round(H / 56))), sa = scale(A, yn), sb = B ? scale(B, yn) : null
  const wide = (L, sc) => Math.ceil(Math.max(...sc.ticks.map((v) => g.measureText(L.show(v)).width))) + 14
  const box = { l: full && B ? wide(B, sb) : 10, r: full ? wide(A, sa) : 12, t: 22, b: labels ? 22 : 6 }
  box.w = W - box.l - box.r; box.h = H - box.t - box.b
  const X = (i, n = A.xs.length) => box.l + (i / (n - 1)) * box.w, Y = (v, sc) => box.t + box.h - ((v - sc.lo) / (sc.hi - sc.lo)) * box.h
  // the colour of each stretch of the line
  const usual = A.was.reduce((a, b) => a + b, 0) / A.was.length, better = (v) => (A.k.good === 'down' ? v <= usual : v >= usual)
  const spanOf = (i) => { const d = at(A, i); return state.days === 1 ? Math.floor(d.getHours() / 6) : state.days === 7 ? d.getDay() : Math.floor((A.end - d) / (7 * 864e5)) }
  const hue = (i) => (state.sections === 'usual' && !A.total ? (better(A.xs[i]) ? COLOR.good : COLOR.bad) : state.sections === 'spans' ? SPANS[((spanOf(i) % SPANS.length) + SPANS.length) % SPANS.length] : col)
  // faint lines across and the values up the side
  g.textBaseline = 'middle'
  if (full) {
    for (const v of sa.ticks) { const y = Math.round(Y(v, sa)) + 0.5; g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(box.l, y); g.lineTo(box.l + box.w, y); g.stroke(); g.fillStyle = '#8d97a8'; g.textAlign = 'left'; g.fillText(A.show(v), box.l + box.w + 8, y) }
    if (B) for (const v of sb.ticks) { g.fillStyle = SECOND; g.textAlign = 'right'; g.fillText(B.show(v), box.l - 8, Y(v, sb)) }
  }
  if (state.sections === 'usual' && !A.total) { const y = Math.round(Y(usual, sa)) + 0.5; g.setLineDash([2, 4]); g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(box.l, y); g.lineTo(box.l + box.w, y); g.stroke(); g.setLineDash([]); g.fillStyle = '#6d778a'; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(`usual ${A.show(usual)}`, box.l + 2, y - 3); g.textBaseline = 'middle' }
  // the marks of time: three when simple, as many as there is room for otherwise
  if (labels) {
    const n = full ? Math.max(3, Math.min(9, Math.floor(box.w / 96))) : 3
    g.fillStyle = '#8d97a8'; g.textBaseline = 'alphabetic'
    for (let j = 0; j < n; j++) { const i = Math.round((j / (n - 1)) * (A.xs.length - 1)), x = X(i); g.textAlign = j === 0 ? 'left' : j === n - 1 ? 'right' : 'center'; g.fillText(stamp(at(A, i)), x, H - 6); if (full) { g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(Math.round(x) + 0.5, box.t + box.h); g.lineTo(Math.round(x) + 0.5, box.t + box.h + 4); g.stroke() } }
  }
  // under the line, a field of dots on a grid: full size against the line, thinning out as they fall away from it
  const lineY = (px) => { const t = ((px - box.l) / box.w) * (A.xs.length - 1), i = Math.max(0, Math.min(A.xs.length - 2, Math.floor(t))), u = t - i; return [Y(A.xs[i] + (A.xs[i + 1] - A.xs[i]) * u, sa), Math.round(t)] }
  const GAP = W > 900 ? 5 : 4, floor = box.t + box.h
  for (let px = box.l + (GAP >> 1); px <= box.l + box.w; px += GAP) {
    const [top, i] = lineY(px)
    g.fillStyle = hue(Math.min(A.xs.length - 1, i))
    for (let py = floor - (GAP >> 1); py > top + 1; py -= GAP) {
      const fall = (py - top) / Math.max(40, box.h * 0.85), r = 1.05 * (1 - Math.min(1, fall)) ** 0.9
      if (r < 0.18) continue
      g.globalAlpha = 0.2 + 0.6 * (1 - Math.min(1, fall))
      g.beginPath(); g.arc(px, py, r, 0, 6.2832); g.fill()
    }
  }
  g.globalAlpha = 1
  const path = (xs, sc, n = xs.length) => { g.beginPath(); xs.forEach((v, i) => (i ? g.lineTo(X(i, n), Y(v, sc)) : g.moveTo(X(i, n), Y(v, sc)))) }
  g.lineJoin = 'round'; g.lineCap = 'round'
  // what the line is measured against: the period before under it, its moving average, a straight fit
  if (want('before')) { g.strokeStyle = 'rgba(170,179,194,.38)'; g.lineWidth = 1; path(A.was, sa); g.stroke() }
  if (B) { g.strokeStyle = SECOND; g.lineWidth = 1.5; path(B.xs, sb); g.stroke() }
  if (want('average')) { const w = Math.max(2, Math.round(A.xs.length / 12)), avg = A.xs.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= i; j++) { s += A.xs[j]; n++ } return s / n }); g.setLineDash([5, 4]); g.strokeStyle = '#e8ecf2'; g.lineWidth = 1; path(avg, sa); g.stroke(); g.setLineDash([]) }
  if (want('fit')) { const n = A.xs.length, mx = (n - 1) / 2, my = A.xs.reduce((a, b) => a + b, 0) / n; let num = 0, den = 0; A.xs.forEach((v, i) => { num += (i - mx) * (v - my); den += (i - mx) ** 2 }); const m = num / den; g.setLineDash([1, 4]); g.strokeStyle = '#e8ecf2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(0), Y(my - m * mx, sa)); g.lineTo(X(n - 1), Y(my + m * (n - 1 - mx), sa)); g.stroke(); g.setLineDash([]) }
  // the line itself, a stretch at a time in its colour, and where it stands now
  g.lineWidth = 1.75
  for (let i = 1, from = 0; i <= A.xs.length; i++) if (i === A.xs.length || hue(i) !== hue(from)) { g.strokeStyle = hue(from); g.beginPath(); for (let j = from; j <= Math.min(i, A.xs.length - 1); j++) (j === from ? g.moveTo(X(j), Y(A.xs[j], sa)) : g.lineTo(X(j), Y(A.xs[j], sa))); g.stroke(); from = i }
  g.fillStyle = hue(A.xs.length - 1); g.beginPath(); g.arc(X(A.xs.length - 1), Y(A.xs.at(-1), sa), 3.5, 0, 6.2832); g.fill()
  S = { A, B, sa, sb, box, X, Y, W, H, dpr, full, hue }
  point(null)
  bar?.set({
    sample: made(state.kpi),
    controls: [{ title: 'the period the chart is of', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([d]) => d === state.days), pick: (i) => { state.days = PERIODS[i][0]; draw() } }],
    stats: [[A.k.title, A.show(A.f.cur), col], ...(B ? [[B.k.title, B.show(B.f.cur), SECOND]] : [])],
  })
}
/** under the pointer: a line down the chart, the moment, each line's value there — and, when the chart is simple, the values up the side */
function point(px) {
  if (!S) return
  const { A, B, sa, sb, box, X, Y, W, H, dpr, full, hue } = S, g = over.getContext('2d')
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
  if (px == null || px < box.l - 6 || px > box.l + box.w + 6) { when.hidden = true; return }
  const i = Math.max(0, Math.min(A.xs.length - 1, Math.round(((px - box.l) / box.w) * (A.xs.length - 1)))), x = X(i)
  g.setLineDash([1, 3]); g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(Math.round(x) + 0.5, box.t); g.lineTo(Math.round(x) + 0.5, box.t + box.h); g.stroke(); g.setLineDash([])
  const dot = (y, c) => { g.fillStyle = '#06080c'; g.beginPath(); g.arc(x, y, 5.5, 0, 6.2832); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 3.5, 0, 6.2832); g.fill() }
  if (B) dot(Y(B.xs[i], sb), SECOND)
  dot(Y(A.xs[i], sa), hue(i))
  if (!full && W > 220) { g.font = '11px system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; for (const v of sa.ticks) { const y = Y(v, sa); if (y < box.t + 6 || y > box.t + box.h - 4) continue; const t = A.show(v), w = g.measureText(t).width; g.fillStyle = 'rgba(6,8,12,.8)'; g.fillRect(box.l + box.w - w - 8, y - 8, w + 8, 16); g.fillStyle = '#8d97a8'; g.fillText(t, box.l + box.w - 2, y) } }
  when.innerHTML = `${esc(stamp(at(A, i), true))} · <b>${esc(A.show(A.xs[i]))}</b>${esc(A.unit)}${B ? ` · <u>${esc(B.show(B.xs[i]))}</u>` : ''}`
  when.hidden = false
  when.style.left = `${Math.max(when.offsetWidth / 2 + 2, Math.min(W - when.offsetWidth / 2 - 2, x))}px`
}
plot.addEventListener('pointermove', (e) => point(e.clientX - plot.getBoundingClientRect().left))
plot.addEventListener('pointerleave', () => point(null))
await real.on(() => draw())
const moves = () => byId[state.kpi].motion || byId[state.vs]?.motion
real.follow(moves); if (!records.base) setInterval(() => { if (!document.hidden && moves()) draw() }, 2000)
new ResizeObserver(() => draw()).observe(plot)
draw()
