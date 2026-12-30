// Token monitor: the tokens being written, as they land — or over a period, in bars — with the figures that matter and
// a heatmap of when, in one row under the chart; in a panel taller than it is wide, one under the other
// (docs/specs/2026-12-30-treemap-tokens-design.md).
//
//   · Live        tokens a second over the minute before, as the Tokens a second KPI counts them, for five minutes
//   · a period    the last hour by the minute, 24 hours by the hour, 7 and 30 days by the day, 90 days by the week
//   · divided by  project, kind of work or model — or not
//   · figures     now · the average, highest and lowest (of the bars that are over and had any: a night off is not the lowest) · in all
//   · heatmap     ten minutes a cell for a day or less; an hour a cell for more
//   · chart       a line over a field of dots, as a stock's is; or over a tint, or bars
//   · against     the average, or a target for a work day: a line across, one colour above it and another below. Neither is
//                 good or bad. A target is scaled to what a point is (an hour: an eighth of the day's; a week: five days')
// Output tokens: a reply's are counted when it is finished. The monitor's figures: monitor/tokens.mjs.
//
//   · side        the figures and the heatmap go under the chart, over it, or to its left or right, one under the other there
//
// ?period=live|hour|1|7|30|90 ; ?by=none|project|work|model ; ?side=bottom|top|left|right ;
// ?chart=dots|line|bars ; ?base=average|target|none ; ?target=3M ; ?above=<colour> ; ?below=<colour>
import { records } from '../lib/api.js'
import { fmt, amount } from '../lib/kpi.js'
import { colorOf as named } from '../lib/palette.js'
import { nameOf, rangeOf } from '../lib/buckets.js'
import { colorOf } from '../lib/work.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [['live', 'Live', 'the last five minutes'], ['hour', '1 hour', 'the last hour'], ['1', '24 hours', 'the last 24 hours'], ['7', '7 days', 'the last 7 days'], ['30', '30 days', 'the last 30 days'], ['90', '90 days', 'the last 90 days']]
const BY = [['none', 'all'], ['project', 'project'], ['work', 'type of work'], ['model', 'model']], pick = (key, of) => (of.some(([v]) => v === q.get(key)) ? q.get(key) : of[0][0])
const state = { period: pick('period', PERIODS), by: pick('by', BY), side: pick('side', [['bottom'], ['top'], ['left'], ['right']]),
  chart: pick('chart', [['dots'], ['line'], ['bars']]), base: pick('base', [['average'], ['target'], ['none']]), target: amount(q.get('target')).v ?? null, above: named(q.get('above')) ?? named('blue'), below: named(q.get('below')) ?? named('amber') }
const SHARE = { live: 1 / 28800, minute: 1 / 480, hour: 1 / 8, day: 1, week: 5 } // what a point is of a work day of eight hours
const ONE = '#338ced', REST = '#333945', TOP = 6, SPAN = 5 * 60000, BEHIND = 6000 // the chart is drawn this far behind, so its next point is known by the time it slides in

document.title = '28 Token monitor — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .tk { position: absolute; inset: 0; display: flex; flex-direction: column; min-width: 0; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .tk-body { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
  .tk-chart { position: relative; flex: 1 1 0; min-height: 0; } .tk canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .tk-names { position: absolute; z-index: 1; top: 7px; left: 10px; right: 10px; height: 16px; display: flex; flex-wrap: wrap; gap: 0 14px; overflow: hidden; color: var(--dim); font-size: 11px; pointer-events: none; }
  .tk-names span { display: flex; align-items: center; gap: 5px; white-space: nowrap; } .tk-names i { width: 8px; height: 8px; background: var(--c); }
  .tk-row { flex: none; display: flex; border-width: 1px 0 0; } .tk.tall .tk-row { flex-direction: column; }
  .tk.top .tk-body { flex-direction: column-reverse; } .tk.right .tk-body { flex-direction: row; } .tk.left .tk-body { flex-direction: row-reverse; }
  .tk.top .tk-row { border-width: 0 0 1px; } .tk.right .tk-row { border-width: 0 0 0 1px; } .tk.left .tk-row { border-width: 0 1px 0 0; } .tk-row { border-style: solid; border-color: #333945; }
  .tk-figs { flex: none; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); width: calc(var(--n) * 112px); } .tk.tall .tk-figs { width: auto; }
  .tk-figs div { min-width: 0; padding: 9px 8px 8px 12px; border-right: 1px solid #222731; display: flex; flex-direction: column; justify-content: center; } .tk.tall .tk-figs div { border-bottom: 1px solid #222731; }
  .tk-figs small, .tk-figs em { font-size: 11px; line-height: 15px; font-style: normal; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tk-figs b { font-size: 21px; line-height: 27px; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tk-heat { position: relative; flex: 1 1 0; min-width: 0; } .tk.tall .tk-heat { flex: none; }
  .tk.beside .tk-heat { flex: 1 1 0; min-height: 0; } .tk.beside .tk-figs div:last-child:nth-child(odd) { grid-column: span 2; } .tk.beside .tk-figs div { border-right: 0; } .tk.beside .tk-figs div:nth-child(odd):not(:last-child) { border-right: 1px solid #222731; }
  .tk-tip { position: fixed; z-index: 20; padding: 5px 9px; border: 1px solid #333945; border-radius: 4px; background: #11151c; color: var(--dim); font-size: 11px; line-height: 16px; pointer-events: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tk-tip b { color: var(--text); font-weight: 600; } .tk-tip p { margin: 0; display: flex; align-items: center; gap: 6px; } .tk-tip p b { margin-left: auto; padding-left: 12px; } .tk-tip i { width: 8px; height: 8px; background: var(--c); }
  .tk-none { position: absolute; inset: 0; display: grid; place-items: center; color: var(--dim); padding: 0 20px; text-align: center; pointer-events: none; }
  .tk [hidden] { display: none; }
</style>`)
const app = document.getElementById('app')
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
app.innerHTML = `<div class=tk style="padding-top:${Math.max(+q.get('top') || 0, bar ? 32 : 0)}px"><div class=tk-body>
  <div class=tk-chart><div class=tk-names></div><canvas></canvas><div class=tk-none hidden></div></div>
  <div class=tk-row><div class=tk-figs></div><div class=tk-heat><canvas></canvas></div></div></div><div class=tk-tip role=tooltip hidden></div></div>`
const $ = (s) => app.querySelector(s), root = $('.tk'), body = $('.tk-body'), chart = $('.tk-chart'), names = $('.tk-names'), none = $('.tk-none'), row = $('.tk-row'), figs = $('.tk-figs'), heat = $('.tk-heat'), tip = $('.tk-tip')

let past = null, now = null
const n = (v) => fmt('count', v), rate = (v) => `${v > 0 && v < 10 ? v.toFixed(1) : n(Math.round(v))}/s`, clock = (t, s = false) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', ...(s ? { second: '2-digit' } : null) })
const live = () => state.period === 'live', added = (rows, len) => { const out = new Array(len).fill(0); for (const r of rows) r.v.forEach((v, i) => { out[i] += v }); return out }
/** what is drawn: each thing with its colour, the largest first, those past the sixth as one */
function series() {
  const from = live() ? now?.rows : past?.periods[state.period]?.rows
  if (!from) return null
  const len = live() ? Math.max(0, ...Object.values(from).flat().map((r) => r.v.length)) : past.periods[state.period].at.length
  if (state.by === 'none') return [{ name: 'all', c: ONE, v: added(from.project, len) }]
  const all = from[state.by], out = all.slice(0, TOP).map((r, i) => ({ ...r, c: colorOf(state.by, r.name, i) }))
  if (all.length > TOP) out.push({ name: `${all.length - TOP} more`, c: REST, v: added(all.slice(TOP), len) })
  return out
}
/** the bars that are over and had any: [value, when it was] */
const whole = (p) => added(p.rows.project, p.at.length).slice(0, -1).map((v, i) => [v, p.at[i]]).filter(([v]) => v > 0)
const recent = () => { const xs = added(now.rows.project, 184).slice(-SPAN / now.step); return xs.map((v, i) => [v, now.end - (xs.length - 1 - i) * now.step]).filter(([v]) => v > 0) }
const mean = (some) => (some.length ? some.reduce((a, [v]) => a + v, 0) / some.length : null)
/** what the chart is held against: { v, name } — or null. A target not set yet is the average */
function against() {
  if (state.base === 'none' || (live() ? !now : !past)) return null
  if (state.base === 'target' && state.target) return { v: state.target * SHARE[live() ? 'live' : past.periods[state.period].by], name: 'target' }
  const v = mean(live() ? recent() : whole(past.periods[state.period]))
  return v ? { v, name: 'average' } : null
}
/** how much of it was above that: a tile, after the average */
function above(some, unit) { const b = against(); return b ? [[`Above ${b.name}`, !some.length ? '—' : live() ? `${Math.round((some.filter(([v]) => v >= b.v).length / some.length) * 100)}%` : `${some.filter(([v]) => v >= b.v).length} of ${some.length}`, b.name === 'target' ? `${live() ? rate(b.v) : n(Math.round(b.v))} ${live() ? '' : `a ${unit}`}` : live() ? 'of the time' : `${unit}s`]] : [] }
/** the figures: [name, value, what is said under it] */
function figures() {
  const cur = now ? added(now.rows.project, 184).at(-1) : null, out = [['Now', cur == null ? '—' : rate(cur), 'last minute']]
  if (live()) {
    if (!now) return out
    const some = recent(), hi = some.reduce((a, b) => (b[0] > a[0] ? b : a), [0]), lo = some.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity])
    return [...out, ['Average', some.length ? rate(mean(some)) : '—', 'while at work'], ...above(some), ['Highest', some.length ? rate(hi[0]) : '—', some.length ? clock(hi[1], true) : ''], ['Lowest', some.length ? rate(lo[0]) : '—', some.length ? clock(lo[1], true) : ''], ['In all', n(now.landed), 'in five minutes']]
  }
  const p = past?.periods[state.period]
  if (!p) return out
  const xs = added(p.rows.project, p.at.length), over = whole(p), hi = over.reduce((a, b) => (b[0] > a[0] ? b : a), [0]), lo = over.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity]), name = (t) => (p.by === 'minute' ? clock(t) : p.by === 'week' ? `week of ${nameOf(p.by, t)}` : nameOf(p.by, t))
  return [...out, [`Average ${p.by}`, over.length ? n(Math.round(over.reduce((a, [v]) => a + v, 0) / over.length)) : '—', `of ${over.length} with any`], ...above(over, p.by), [`Highest ${p.by}`, over.length ? n(hi[0]) : '—', over.length ? name(hi[1]) : ''], [`Lowest ${p.by}`, over.length ? n(lo[0]) : '—', over.length ? name(lo[1]) : ''], ['In all', n(xs.reduce((a, b) => a + b, 0)), PERIODS.find(([k]) => k === state.period)[2].replace('the ', '')]]
}

function sized(c) { const w = c.parentNode.clientWidth, h = c.parentNode.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.font = '11px system-ui, sans-serif'; return { g, w, h } }
const steps = (top) => { const raw = top / 3, mag = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw; return [s, 2 * s, 3 * s].filter((v) => v <= top * 1.001) }
/** a column of the dots, drawn once for each colour and size: thousands of them a frame would be too many to draw one by one */
const strips = new Map()
function strip(c, GAP, rows, far) {
  const k = `${c}|${GAP}|${rows}|${Math.round(far)}`, had = strips.get(k)
  if (had) return had
  if (strips.size > 60) strips.clear()
  const d = Math.min(devicePixelRatio || 1, 2), el = document.createElement('canvas'), g = el.getContext('2d')
  el.width = GAP * d; el.height = Math.max(1, rows) * GAP * d; g.scale(d, d); g.fillStyle = c
  for (let i = 0; i < rows; i++) { const near = 1 - Math.min(1, (i * GAP) / Math.max(40, far)), r = 1.05 * near ** 0.9; if (r < 0.18) break; g.globalAlpha = 0.2 + 0.6 * near; g.beginPath(); g.arc(GAP / 2, (i + 0.5) * GAP, r, 0, 6.2832); g.fill() }
  strips.set(k, el)
  return el
}
let pointer = null
let S = null, C = null, high = 0 // what is divided how · the chart as drawn · the top of the live scale, which eases to where it should be
function drawChart() {
  const { g, w, h } = sized(chart.querySelector('canvas'))
  if (!S?.length || w < 40 || h < 30) { C = null; return }
  const len = S[0].v.length, sums = added(S, len), box = { x: 10, y: state.by === 'none' ? 14 : 28, r: 46, b: h > 90 ? 22 : 6 }, L = live(), p = L ? null : past.periods[state.period]
  box.w = w - box.x - box.r; box.h = h - box.y - box.b
  const B = against(), most = Math.max(...sums, L ? 5 : 1, B?.v ?? 0) * 1.08, whole = state.by === 'none', bars = state.chart === 'bars'
  high = L && high ? high + (most - high) * 0.08 : most
  const Y = (v) => box.y + box.h - (v / high) * box.h, foot = box.y + box.h, right = box.x + box.w, hue = (v) => (!B ? ONE : v >= B.v ? state.above : state.below)
  g.textBaseline = 'middle'; g.textAlign = 'left'
  for (const v of steps(high)) { const y = Math.round(Y(v)) + 0.5; g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(box.x, y); g.lineTo(right, y); g.stroke(); g.fillStyle = '#8d97a8'; g.fillText(L ? rate(v) : n(v), right + 7, y) }
  g.strokeStyle = '#333945'; g.beginPath(); g.moveTo(box.x, foot + 0.5); g.lineTo(right, foot + 0.5); g.stroke()
  const mark = (text, x) => { const t = g.measureText(text).width / 2; g.fillStyle = '#8d97a8'; g.textAlign = 'center'; g.fillText(text, Math.max(box.x + t, Math.min(right - t, x)), h - 9) }
  // where a point is, and which point is where: live, by its moment, sliding; else side by side
  const end = Date.now() - BEHIND, at = (i) => now.end - (len - 1 - i) * now.step, each = box.w / len, slide = L ? box.w * (now.step / SPAN) : 0
  const X = L ? (i) => right - ((end - at(i)) / SPAN) * box.w : bars ? (i) => box.x + (i + 0.5) * each : (i) => box.x + (len > 1 ? i / (len - 1) : 1) * box.w
  const index = L ? (x) => len - 1 - (now.end - (end - ((right - x) / box.w) * SPAN)) / now.step : bars ? (x) => (x - box.x) / each - 0.5 : (x) => ((x - box.x) / box.w) * (len - 1)
  const between = (xs, x) => { const t = Math.max(0, Math.min(len - 1, index(x))), i = Math.min(len - 2, Math.floor(t)); return len < 2 ? xs[0] : xs[i] + (xs[i + 1] - xs[i]) * (t - i) }
  let base = new Array(len).fill(0)
  const bands = S.map((s) => { const from = base, to = base.map((v, i) => v + s.v[i]); base = to; return { c: s.c, from, to } })
  g.save(); g.beginPath(); g.rect(box.x, 0, box.w + (L ? 0 : 4), h); g.clip()
  if (bars) {
    const wide = L ? slide : each, gap = wide > 12 ? 3 : wide > 5 ? 1 : 0.5
    for (const b of bands) b.to.forEach((v, i) => { if (v === b.from[i]) return; const bar = (c, lo, hi) => { g.fillStyle = c; g.fillRect(X(i) - wide / 2 + gap / 2, Y(hi), wide - gap, Y(lo) - Y(hi)) }; g.globalAlpha = !L && i === len - 1 ? 0.55 : 1; if (!whole || !B) return bar(whole ? ONE : b.c, b.from[i], v); bar(state.below, 0, Math.min(v, B.v)); if (v > B.v) bar(state.above, B.v, v) }) // the last is not over: paler
    g.globalAlpha = 1
  } else {
    const line = (xs, from = 0, to = len - 1) => { for (let i = from; i <= to; i++) (i === from ? g.moveTo(X(i), Y(xs[i])) : g.lineTo(X(i), Y(xs[i]))) }
    if (state.chart === 'dots') { // a grid of dots under the line, full size against it and thinner the further below
      const GAP = w * h > 5e5 ? 6 : w > 500 ? 5 : 4
      const row = (y) => Math.floor((foot - (GAP >> 1) - y) / GAP), rows = row(box.y) + 1 // the rows of the grid, from the foot up
      // rows first down to last, in a colour: the strip's own dots from its skip-th on
      const put = (x, c, first, last, far, skip = 0) => { const many = first - last + 1; if (many <= 0) return; const el = strip(c, GAP, rows, far), k = el.width / GAP, tall = Math.min(rows - skip, many) * GAP; if (tall > 0) g.drawImage(el, 0, skip * GAP * k, el.width, tall * k, x - GAP / 2, foot - (GAP >> 1) - first * GAP - GAP / 2, GAP, tall) }
      const cut = B ? row(Y(B.v)) : null // the first row under the line it is held against
      for (let x = box.x + (GAP >> 1); x <= right; x += GAP) for (const b of bands) {
        const first = row(Y(between(b.to, x)) + 1), last = Math.max(0, row(Y(between(b.from, x))))
        if (!whole) put(x, b.c, first, last, box.h * 0.4)
        else if (!B) put(x, ONE, first, 0, box.h * 0.9)
        else { put(x, state.above, first, cut + 1, box.h * 1.1); const from = Math.min(first, cut); put(x, state.below, from, 0, Math.max(40, (foot - Y(B.v)) * 1.5), cut - from) } // under the line every column thins out alike, by how far under it is
      }
    } else for (const b of bands) {
      const fill = (c) => { g.fillStyle = c; g.globalAlpha = whole ? 0.2 : 0.5; g.beginPath(); line(b.to); for (let i = len - 1; i >= 0; i--) g.lineTo(X(i), Y(b.from[i])); g.fill() }
      if (whole) sided(fill); else fill(b.c)
    }
    g.globalAlpha = 1; g.lineJoin = 'round'
    for (const b of bands) {
      const draw = (c) => { g.strokeStyle = c; g.lineWidth = 1.75; g.beginPath(); line(b.to, 0, L ? len - 1 : Math.max(0, len - 2)); g.stroke(); if (!L && len > 1) { g.setLineDash([3, 4]); g.beginPath(); line(b.to, len - 2); g.stroke(); g.setLineDash([]) } } // to the last point in dashes: it is not over
      if (whole) sided(draw); else draw(b.c)
    }
    g.lineWidth = 1
  }
  g.restore()
  /** the same thing drawn twice, each time only on its side of the line it is held against */
  function sided(draw) {
    if (!B) return draw(ONE)
    const y = Y(B.v)
    for (const [c, a, z] of [[state.above, 0, y], [state.below, y, h]]) { if (z <= a) continue; g.save(); g.beginPath(); g.rect(box.x - 2, a, box.w + 8, z - a); g.clip(); draw(c); g.restore() }
  }
  if (B) {
    const y = Math.round(Y(B.v)) + 0.5, text = `${B.name} ${L ? rate(B.v) : n(Math.round(B.v))}`, t = g.measureText(text).width
    g.setLineDash([2, 4]); g.strokeStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(box.x, y); g.lineTo(right, y); g.stroke(); g.setLineDash([])
    const ty = y - 10 < box.y ? y + 10 : y - 10
    g.fillStyle = 'rgba(6,8,12,.8)'; g.fillRect(box.x, ty - 7, t + 8, 14); g.fillStyle = '#c3cad6'; g.textAlign = 'left'; g.fillText(text, box.x + 4, ty)
  }
  const spot = (x, v, ring) => { if (ring) { g.fillStyle = '#06080c'; g.beginPath(); g.arc(x, Y(v), 5.5, 0, 6.2832); g.fill() } g.fillStyle = whole ? hue(v) : '#e8ecf2'; g.beginPath(); g.arc(x, Y(v), 3.5, 0, 6.2832); g.fill() }
  if (!bars) spot(L ? right : X(len - 1), L ? between(sums, right) : sums[len - 1])
  if (box.b > 10) {
    if (L) for (let k = 0; k <= 5; k += box.w < 170 ? 5 : box.w < 380 ? 2.5 : 1) mark(k ? `${k % 1 ? '2½' : k} min ago` : 'now', right - (k / 5) * box.w)
    else { const every = Math.max(1, Math.ceil(len / Math.max(2, Math.floor(box.w / 72)))); for (let i = len - 1; i >= 0; i -= every) mark(p.by === 'minute' ? clock(p.at[i]) : nameOf(p.by, p.at[i]), X(i)) }
  }
  const i = (x) => Math.max(0, Math.min(len - 1, Math.round(index(x))))
  C = { box, at, i, sums, B }
  if (pointer?.on === 'chart' && pointer.x >= box.x && pointer.x <= right) { const k = i(pointer.x), x = Math.max(box.x, Math.min(right, X(k))); g.setLineDash([1, 3]); g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(Math.round(x) + 0.5, box.y); g.lineTo(Math.round(x) + 0.5, foot); g.stroke(); g.setLineDash([]); if (!bars) spot(x, sums[k], true) }
}

let H = null // the heatmap as drawn: a cell → its moment and its tokens
function drawHeat() {
  const { g, w, h } = sized(heat.querySelector('canvas')); H = null
  if (!past || w < 60 || h < 30) return
  const short = ['live', 'hour', '1'].includes(state.period), days = short ? 0 : +state.period, cells = [], end = past.now
  const down = root.classList.contains('beside') && h > w * 0.9 // a strip beside the chart: time goes down it, not across
  let cols, rows, left, foot = h >= 74 ? 16 : 0
  const names = [], under = []
  if (down && short) {
    cols = 6; rows = 24; left = 36; foot = 0
    past.tens.v.forEach((v, i) => { const t = past.tens.at + i * 6e5; if (t <= end) cells.push({ c: i % 6, r: Math.floor(i / 6), v, t, len: 6e5 }) })
    for (let r = 0; r < 24; r += h < 200 ? 6 : 3) names.push([r, nameOf('hour', past.tens.at + r * 36e5)])
  } else if (short) {
    cols = 24; rows = 6; left = 0
    past.tens.v.forEach((v, i) => { const t = past.tens.at + i * 6e5; if (t <= end) cells.push({ c: Math.floor(i / 6), r: i % 6, v, t, len: 6e5 }) })
    for (let c = 0; c < 24; c += w < 380 ? 6 : 3) under.push([c, nameOf('hour', past.tens.at + c * 36e5)])
  } else {
    const at = past.hours.at.slice(-days), v = past.hours.v.slice(-days), wide = days > 7 && !down, each = !wide ? 1 : h - foot >= 96 ? 1 : h - foot >= 48 ? 2 : 4 // hours a cell
    cols = wide ? days : 24; rows = wide ? 24 / each : days; left = wide ? 0 : days > 7 ? 40 : 34
    at.forEach((d, i) => { for (let k = 0; k < 24; k += each) { const t = new Date(d).setHours(k); if (t <= end) cells.push({ c: wide ? i : k, r: wide ? k / each : i, v: v[i].slice(k, k + each).reduce((a, b) => a + b, 0), t, len: each * 36e5 }) } })
    if (wide) for (let c = days - 1; c >= 0; c -= Math.ceil(days / Math.max(2, Math.floor(w / 80)))) under.unshift([c, nameOf('day', at[c])])
    else { const every = days > 7 ? Math.ceil((days * 16) / (h - foot)) : 1; at.forEach((d, i) => { if ((days - 1 - i) % every === 0) names.push([i, days > 7 ? nameOf('day', d) : new Date(d).toLocaleDateString(undefined, { weekday: 'short' })]) }); for (let k = 0; k < 24; k += w < 200 ? 12 : w < 380 ? 6 : 3) under.push([k, nameOf('hour', new Date(at[0]).setHours(k))]) }
  }
  const x0 = 10 + left, y0 = 9, cw = (w - x0 - 10) / cols, ch = Math.min((h - y0 - 7 - foot) / rows, down ? Math.max(14, cw * 1.6) : Infinity), gap = Math.min(cw, ch) > 6 ? 2 : Math.min(cw, ch) > 3 ? 1 : 0.4, top = Math.max(1, ...cells.map((c) => c.v))
  for (const c of cells) { const s = c.v ? Math.ceil(Math.sqrt(c.v / top) * 5) : 0; g.fillStyle = s ? ONE : '#fff'; g.globalAlpha = [0.045, 0.2, 0.38, 0.56, 0.78, 1][s]; g.fillRect(x0 + c.c * cw, y0 + c.r * ch, cw - gap, ch - gap) }
  g.globalAlpha = 1; g.fillStyle = '#8d97a8'; g.textBaseline = 'middle'; g.font = '10px system-ui, sans-serif'
  if (ch >= 8 || days > 7 || (down && short)) for (const [r, t] of names) { g.textAlign = 'left'; g.fillText(t, 10, y0 + (r + 0.5) * ch - gap / 2) }
  if (foot) { let to = 0; for (const [c, t] of under) { const half = g.measureText(t).width / 2, x = Math.max(x0 + half, Math.min(w - 8 - half, x0 + (c + 0.5) * cw)); if (x - half < to) continue; to = x + half + 8; g.textAlign = 'center'; g.fillText(t, x, down ? y0 + rows * ch + 8 : h - 11) } }
  H = { at: (x, y) => { const c = Math.floor((x - x0) / cw), r = Math.floor((y - y0) / ch); return cells.find((k) => k.c === c && k.r === r) } }
}

/** how much there is room for: the figures and the heatmap in one row, or under each other */
function layout() {
  const W = body.clientWidth, Hh = body.clientHeight, beside = (state.side === 'left' || state.side === 'right') && W >= 420, tall = beside || Hh > W, small = Hh < (beside ? 110 : 170) || W < 200
  root.classList.toggle('tall', tall); root.classList.toggle('beside', beside); row.hidden = small
  for (const s of ['top', 'left', 'right']) root.classList.toggle(s, state.side === s && (s === 'top' || beside))
  row.style.width = beside ? `${Math.round(Math.max(196, Math.min(300, W * 0.28)))}px` : ''
  if (small) return 0
  if (beside) { // as many figures as leave the heatmap half the height; where that is too low to read, figures alone
    const rows = Math.max(1, Math.min(3, Math.floor((Hh < 190 ? Hh : Hh / 2) / 62)))
    figs.style.setProperty('--n', 2); row.style.height = heat.style.height = ''
    return Math.min(5, rows * 2)
  }
  const cols = tall ? (W >= 560 ? 5 : W >= 330 ? 3 : 2) : W >= 860 ? 5 : W >= 700 ? 4 : W >= 540 ? 3 : 2, many = tall ? (W >= 560 ? 5 : W >= 330 ? 3 : 4) : cols
  figs.style.setProperty('--n', cols)
  row.style.height = tall ? '' : `${Math.round(Math.max(76, Math.min(170, Hh * 0.3)))}px`; heat.style.height = tall ? `${Math.round(Math.max(80, Math.min(220, Hh * 0.24)))}px` : ''
  return many
}
function drawFigures(many) {
  const all = figures(), html = all.slice(0, many).map(([a, b, c]) => `<div><small>${esc(a)}</small><b>${esc(b)}</b><em>${esc(c)}</em></div>`).join('')
  if (figs.said !== html) figs.innerHTML = figs.said = html
  bar?.set({
    controls: [
      { title: 'the period', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([k]) => k === state.period), pick: (i) => { state.period = PERIODS[i][0]; high = 0; draw() } },
      { label: 'by', title: 'what the tokens are divided by', options: BY.map(([, t]) => t), on: BY.findIndex(([k]) => k === state.by), pick: (i) => { state.by = BY[i][0]; draw() } },
    ],
    stats: [['tokens now', all[0][1]], ...(all[1] ? [[all[1][0].toLowerCase(), all[1][1]]] : [])],
  })
}
function draw() {
  S = series()
  const many = layout(), list = state.by === 'none' ? '' : (S ?? []).map((s) => `<span style="--c:${s.c}"><i></i>${esc(s.name)}</span>`).join('')
  if (names.said !== list) names.innerHTML = names.said = list
  const empty = S && !S.some((s) => s.v.some(Boolean)), why = failed && !S ? 'The tokens could not be read.' : !S ? 'Reading the records…' : !empty ? '' : live() ? 'No tokens in the last five minutes.' : past.todo ? `Reading ${past.todo.toLocaleString()} transcripts for their tokens…` : 'No tokens on record in this period.'
  none.hidden = !why; none.textContent = why
  drawFigures(many); drawChart(); if (many) drawHeat()
  if (pointer) point()
}

function point() {
  const { on, x, y, X, Y } = pointer
  let html = ''
  if (on === 'chart' && C) {
    const i = C.i(x), len = S[0].v.length
    if (i >= 0 && i < len && x >= C.box.x && x <= C.box.x + C.box.w) {
      const p = past?.periods[state.period], said = live() ? rate : n, when = live() ? clock(C.at(i), true) : p.by === 'minute' ? clock(p.at[i]) : rangeOf(p, i), sum = S.reduce((a, s) => a + s.v[i], 0)
      html = `${esc(when)} · <b>${said(sum)}</b>${live() ? '' : ' tokens'}${C.B && sum ? ` · ${Math.abs(Math.round((sum / C.B.v - 1) * 100))}% ${sum >= C.B.v ? 'above' : 'below'} ${C.B.name}` : ''}${state.by === 'none' ? '' : S.filter((s) => s.v[i] > 0).map((s) => `<p style="--c:${s.c}"><i></i>${esc(s.name)}<b>${said(s.v[i])}</b></p>`).join('')}`
    }
  } else if (on === 'heat' && H) { const c = H.at(x, y); if (c) html = `${esc(new Date(c.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}, ${esc(clock(c.t))} – ${esc(clock(c.t + c.len))} · <b>${n(c.v)}</b> tokens` }
  tip.hidden = !html
  if (!html) return
  if (tip.said !== html) tip.innerHTML = tip.said = html
  tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, X + 12))}px`; tip.style.top = `${Y + 16 + tip.offsetHeight > innerHeight ? Math.max(4, Y - tip.offsetHeight - 8) : Y + 16}px`
}
for (const [on, el] of [['chart', chart], ['heat', heat]]) { el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); pointer = { on, x: e.clientX - r.left, y: e.clientY - r.top, X: e.clientX, Y: e.clientY }; if (on === 'chart' && !live()) drawChart(); point() }); el.addEventListener('pointerleave', () => { pointer = null; tip.hidden = true; if (on === 'chart' && S) drawChart() }) }

let ready = false, failed = false
const offs = [records.watch('tokens', '/api/tokens', (d) => { past = d; if (ready) draw() }), records.watch('tokens:now', '/api/tokens/now', (d) => { now = d; if (!ready) return; if (live()) draw(); else drawFigures(layout()) })]
addEventListener('pagehide', () => { for (const off of offs) off() })
await Promise.all(offs.map((o) => o.first))
ready = true; failed = !past && !now
draw()
new ResizeObserver(() => draw()).observe(body)
const move = () => { requestAnimationFrame(move); if (live() && now && !document.hidden) { drawChart(); if (pointer?.on === 'chart') point() } }
requestAnimationFrame(move)
