// Token heatmap: when tokens are written — a column for each day, a cell for each hour down it, stronger the more there were — with
// what each day and each hour of the day comes to along the edges. The heatmap of the token monitor (28), on its own.
//
//   · time runs across, always, and the hours of the day down the side
//   · 24 hours       a column for each hour, a cell for each ten minutes of it
//   · against      nothing, the average, or a target for a work day: one colour above it and another below, for a cell, a day
//                  and an hour of the day, each held to its own share (heldTo, lib/heat.js). Neither is good or bad
//   · the clock      on a dashboard looking back, what came after that moment is faint and in no total, and its cell is ringed
//
// Output tokens, from the monitor (monitor/tokens.mjs), drawn again as they land. The cells: lib/heat.js.
// ?period=1|7|30|90 ; ?totals=on|off ; ?gap=on|off ; ?hours= and ?days= how each is written (lib/when.js) ; ?color=<colour> ; ?base=none|average|target ; ?target=3M ; ?above=<colour> ; ?below=<colour>
import { records } from '../lib/api.js'
import { store } from '../lib/store.js'
import { fmt, amount } from '../lib/kpi.js'
import { colorOf } from '../lib/palette.js'
import { DAYS, HOURS, dayAs, hourAs } from '../lib/when.js'
import { heldTo, linesOf, shade, STEPS } from '../lib/heat.js'

const q = new URLSearchParams(location.search)
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const PERIODS = [['1', '24 hours'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]
const state = { period: PERIODS.some(([v]) => v === q.get('period')) ? q.get('period') : '30', totals: q.get('totals') !== 'off', gap: q.get('gap') !== 'off', hours: Object.hasOwn(HOURS, q.get('hours')) ? q.get('hours') : 'ampm', days: Object.hasOwn(DAYS, q.get('days')) ? q.get('days') : null, // no days: a week by its weekdays, more by their dates
  base: ['average', 'target'].includes(q.get('base')) ? q.get('base') : 'none', target: amount(q.get('target')).v ?? null, above: colorOf(q.get('above')) ?? colorOf('blue'), below: colorOf(q.get('below')) ?? colorOf('amber') }
const HUE = colorOf(q.get('color')) ?? colorOf('blue'), DIM = '#8d97a8'

document.title = '29 Token heatmap — Builder viz'
document.head.insertAdjacentHTML('beforeend', `<style>
  .th { position: absolute; inset: 0; display: flex; flex-direction: column; color: var(--text); background: var(--bg); font-size: 12px; line-height: 16px; }
  .th-top { flex: none; display: flex; align-items: center; gap: 4px 18px; height: 34px; padding: 0 12px; color: var(--dim); white-space: nowrap; overflow: hidden; font-variant-numeric: tabular-nums; } .th-top b { color: var(--text); font-weight: 600; }
  .th-top .key { margin-left: auto; display: flex; align-items: center; gap: 3px; font-size: 11px; } .th-top .key i { width: 11px; height: 11px; background: var(--hue); } .th-top .key span { margin: 0 4px; }
  .th-map { position: relative; flex: 1 1 0; min-height: 0; } .th canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .th-tip { position: fixed; z-index: 20; padding: 5px 9px; border: 1px solid #333945; border-radius: 4px; background: #11151c; color: var(--dim); font-size: 11px; line-height: 16px; pointer-events: none; white-space: nowrap; font-variant-numeric: tabular-nums; } .th-tip b { color: var(--text); font-weight: 600; }
  .th-none { position: absolute; inset: 0; display: grid; place-items: center; color: var(--dim); padding: 0 20px; text-align: center; pointer-events: none; }
  .th [hidden] { display: none; }
</style>`)
const app = document.getElementById('app')
const bar = (() => { try { return q.has('widget') ? (window.frameElement?.titlebar ?? null) : null } catch { return null } })()
app.innerHTML = `<div class=th style="--hue:${HUE}"><div class=th-top hidden></div><div class=th-map><canvas></canvas><div class=th-none hidden></div></div><div class=th-tip role=tooltip hidden></div></div>`
const $ = (s) => app.querySelector(s), head = $('.th-top'), map = $('.th-map'), canvas = $('canvas'), none = $('.th-none'), tip = $('.th-tip')

let B = null // what they are held to
const sideOf = (v, b) => (!B ? HUE : v >= b ? state.above : state.below)
let d = null, L = null, H = null, pointer = null // what the monitor says · the lines of it · where things are as drawn
const n = (v) => fmt('count', Math.round(v)), short = () => state.period === '1'
const clock = (t) => hourAs(state.hours, t), date = (t) => dayAs(state.days ?? 'month', t), dayOf = (t) => (state.days === 'week' ? '' : `${new Date(t).toLocaleDateString('en-US', { weekday: 'short' })}, `) + date(t)
const lineName = (i) => (short() ? `${dayOf(L.lines[i])}, ${clock(L.lines[i])} – ${clock(L.lines[i] + 36e5)}` : dayOf(L.lines[i]))
const slotName = (k) => (short() ? `${k * 10} to ${k * 10 + 10} past the hour` : `${clock(new Date(L.lines[0]).setHours(k))} – ${clock(new Date(L.lines[0]).setHours(k + 1))}`)
/** the moment the dashboard looks back at, or null while it is live */
const back = () => (store.shared && store.live() - store.now() > 60000 ? store.now() : null)

function drawMap() {
  const w = map.clientWidth, h = map.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2), g = canvas.getContext('2d')
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); H = null
  if (!L || w < 60 || h < 40) return
  g.font = '11px system-ui, sans-serif'; g.textBaseline = 'middle'
  const many = L.lines.length, sums = state.totals && w >= 260 && h >= 180
  // the names of the hours at the left and of the days at the foot, their totals at the right and the top
  const rows = L.slots, cols = many, left = w < 160 ? 8 : 20 + Math.ceil(short() ? 20 : Math.max(...Array.from({ length: 24 }, (_, k) => g.measureText(clock(new Date(L.lines[0]).setHours(k))).width))), right = sums ? Math.round(Math.max(w < 360 ? 44 : 96, Math.min(200, w * 0.14))) : 10, up = sums ? Math.round(Math.max(26, Math.min(70, h * 0.1))) : 8, foot = h < 90 ? 6 : 24
  const cw = (w - left - right) / cols, ch = (h - up - foot) / rows
  const least = Math.min(cw, ch), gap = !state.gap ? 0 : least > 16 ? 3 : least > 6 ? 2 : least > 3 ? 1 : 0.4, whole = (v) => (gap ? v : Math.round(v * dpr) / dpr) // with no gap every edge is on a pixel, or a seam shows between two cells
  const X = (c) => whole(left + c * cw), Y = (r) => whole(up + r * ch), wideOf = (c) => X(c + 1) - X(c) - gap, highOf = (r) => Y(r + 1) - Y(r) - gap, until = back()
  for (const c of L.cells) {
    const x = X(c.line), y = Y(c.slot), s = shade(c.v, L.top)
    g.fillStyle = s ? sideOf(c.v, B?.cell) : '#fff'; g.globalAlpha = STEPS[s] * (c.later && s ? 0.22 : 1); g.fillRect(x, y, wideOf(c.line), highOf(c.slot))
  }
  g.globalAlpha = 1
  const ring = (c, color) => { g.strokeStyle = color; g.lineWidth = 1.5; g.strokeRect(X(c.line) - 0.75, Y(c.slot) - 0.75, wideOf(c.line) + 1.5, highOf(c.slot) + 1.5) }
  if (until != null) { const c = L.cells.findLast((c) => c.t <= until); if (c && until < c.t + L.len) ring(c, '#e8ecf2') }

  // the names: every line there is room for; days too close together, the Mondays alone
  const lines = (size, room) => { const all = L.lines.map((t, i) => [i, t]); if (size >= room) return all; if (short() || size * 7 < room) { const every = Math.ceil(room / size); return all.filter(([i]) => (many - 1 - i) % every === 0) } return all.filter(([, t]) => new Date(t).getDay() === 1) }
  const lineSays = (t) => (short() ? clock(t) : dayAs(state.days ?? (many <= 7 ? 'week' : 'month'), t))
  const slots = (size, room) => { const every = [1, 2, 3, 6, 12].find((k) => k * size >= room) ?? 12; return Array.from({ length: L.slots }, (_, k) => k).filter((k) => k % every === 0) }
  const slotSays = (k) => (short() ? `:${String(k * 10).padStart(2, '0')}` : clock(new Date(L.lines[0]).setHours(k)))
  g.fillStyle = DIM; g.textAlign = 'left'
  if (left > 20) for (const [r, t] of slots(ch, 13).map((k) => [k, slotSays(k)])) g.fillText(t, 12, Y(r) + (ch - gap) / 2)
  g.textAlign = 'center'
  let to = -Infinity
  if (foot > 10) for (const [c, t] of lines(cw, 48).map(([i, t]) => [i, lineSays(t)])) { const half = g.measureText(t).width / 2, x = Math.max(left + half, Math.min(w - 8 - half, X(c) + (cw - gap) / 2)); if (x - half < to) continue; to = x + half + 8; g.fillText(t, x, h - foot / 2) }

  // the totals: what each row and each column comes to
  if (sums) {
    const byRow = L.bySlot, byCol = L.byLine, maxR = Math.max(1, ...byRow, B?.slot ?? 0), maxC = Math.max(1, ...byCol, B?.line ?? 0), figures = ch >= 13 && right >= 96, x0 = X(cols) + 8, wide = right - 18 - (figures ? 42 : 0)
    // a bar turns to the other colour at the line it is held to
    const bar = (v, held, put) => { if (!v) return; g.fillStyle = B ? state.below : HUE; put(0, B ? Math.min(v, held) : v); if (B && v > held) { g.fillStyle = state.above; put(held, v) } }
    const long = (v) => (v / maxR) * wide, tall = (v) => (v / maxC) * (up - 16), end = X(cols) - gap
    g.globalAlpha = 0.6
    byRow.forEach((v, r) => bar(v, B?.slot, (a, z) => g.fillRect(x0 + long(a), Y(r), Math.max(1, long(z) - long(a)), highOf(r))))
    byCol.forEach((v, c) => bar(v, B?.line, (a, z) => { const t = Math.max(1, tall(z) - tall(a)); g.fillRect(X(c), up - 8 - tall(a) - t, wideOf(c), t) }))
    if (B) {
      const x = Math.round(x0 + long(B.slot)) + 0.5, y = Math.round(up - 8 - tall(B.line)) + 0.5
      g.strokeStyle = '#aab3c2'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(left, y); g.lineTo(end, y); g.moveTo(x, up); g.lineTo(x, Y(rows) - gap); g.stroke(); g.setLineDash([])
    }
    g.globalAlpha = 1; g.fillStyle = DIM; g.textAlign = 'left'
    g.strokeStyle = getComputedStyle(map.parentNode).backgroundColor; g.lineWidth = 5; g.lineJoin = 'round' // clear of the line across them
    if (figures) byRow.forEach((v, r) => { if (!v) return; const at = [n(v), x0 + Math.max(1, long(v)) + 6, Y(r) + (ch - gap) / 2]; if (B) g.strokeText(...at); g.fillText(...at) })
  }
  /** what is under a point: a cell, or the line or the slot a total is of */
  H = (x, y) => {
    const c = Math.floor((x - left) / cw), r = Math.floor((y - up) / ch), inC = c >= 0 && c < cols, inR = r >= 0 && r < rows
    if (inC && inR) { return { cell: L.cells.find((k) => k.line === c && k.slot === r) } }
    if (sums && inR && x > left) return { slot: r }
    if (sums && inC && y < up) return { line: c }
    return null
  }
  const on = pointer && H(pointer.x, pointer.y)
  if (on?.cell) ring(on.cell, 'rgba(255,255,255,.7)')
}

function draw() {
  const until = back()
  L = d ? linesOf(d, +state.period, until ?? d.now) : null
  B = heldTo(L, state.base, state.target, until ?? d?.now)
  const why = !L ? (failed ? 'The tokens could not be read.' : 'Reading the records…') : L.top ? '' : d.todo ? `Reading ${d.todo.toLocaleString()} transcripts for their tokens…` : 'No tokens on record in this period.'
  none.hidden = !why; none.textContent = why
  const line = short() ? 'hour' : 'day', over = L?.byLine.filter((v, i) => v && L.lines[i + 1] <= (until ?? d.now)) ?? [] // the average is of those that are over and had any, as the token monitor has it
  const stats = !L?.sum ? [] : [['tokens', n(L.sum)], [`busiest ${line}`, `${short() ? clock(L.lines[L.bestLine]) : date(L.lines[L.bestLine])} · ${n(L.byLine[L.bestLine])}`], [short() ? 'busiest ten minutes' : 'busiest hour', `${short() ? '' : `${date(L.best.t)}, `}${clock(L.best.t)} · ${n(L.best.v)}`], ...(over.length ? [[`average ${line}`, `${n(over.reduce((a, b) => a + b, 0) / over.length)} · of ${over.length} with any`]] : [])]
  if (B) stats.splice(1, 0, [`above ${B.name}`, `${L.byLine.filter((v) => v && v >= B.line).length} of ${L.byLine.filter(Boolean).length} ${line}s`])
  head.hidden = !!bar || app.clientHeight < 200 || !stats.length
  if (!head.hidden) head.innerHTML = `${stats.slice(0, app.clientWidth < 460 ? 1 : app.clientWidth < 660 ? 2 : app.clientWidth < 920 ? 3 : 4).map(([a, b]) => `<span>${esc(a)} <b>${esc(b)}</b></span>`).join('')}<div class=key${app.clientWidth < 300 ? ' hidden' : ''}>${B ? `<i style="background:${state.below}"></i><span>below</span><i style="background:${state.above}"></i><span>above ${B.name}</span>` : `<span>less</span>${STEPS.slice(1).map((s) => `<i style="opacity:${s}"></i>`).join('')}<span>more</span>`}</div>`
  bar?.set({
    controls: [
      { title: 'the period', options: PERIODS.map(([, t]) => t), on: PERIODS.findIndex(([k]) => k === state.period), pick: (i) => { state.period = PERIODS[i][0]; draw() } },
    ],
    stats,
  })
  drawMap(); point()
}
function point() {
  const at = pointer && H?.(pointer.x, pointer.y), c = at?.cell, share = (v) => (L.sum ? ` · ${v / L.sum < 0.01 && v ? 'under 1' : Math.round((v / L.sum) * 100)}% of all` : '')
  const held = (v, b) => { if (!B || !v || !b) return ''; const by = Math.round((v / b - 1) * 100); return ` · ${by ? `${Math.abs(by)}% ${by > 0 ? 'above' : 'below'}` : 'at'} ${B.name}` }
  const html = c ? `${esc(dayOf(c.t))}, ${esc(clock(c.t))} – ${esc(clock(c.t + L.len))} · <b>${n(c.v)}</b> tokens${held(c.v, B?.cell)}${c.later ? ' · later than the moment shown' : ''}` : at?.line != null ? `${esc(lineName(at.line))} · <b>${n(L.byLine[at.line])}</b> tokens${held(L.byLine[at.line], B?.line)}${share(L.byLine[at.line])}` : at?.slot != null ? `${esc(slotName(at.slot))}, every ${short() ? 'hour' : 'day'} · <b>${n(L.bySlot[at.slot])}</b> tokens${held(L.bySlot[at.slot], B?.slot)}${share(L.bySlot[at.slot])}` : ''
  tip.hidden = !html
  if (!html) return
  tip.innerHTML = html
  tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, pointer.X + 12))}px`; tip.style.top = `${pointer.Y + 16 + tip.offsetHeight > innerHeight ? Math.max(4, pointer.Y - tip.offsetHeight - 8) : pointer.Y + 16}px`
}
map.addEventListener('pointermove', (e) => { const r = map.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top, X: e.clientX, Y: e.clientY }; drawMap(); point() })
map.addEventListener('pointerleave', () => { pointer = null; tip.hidden = true; drawMap() })

let ready = false, failed = false
const off = records.watch('tokens', '/api/tokens', (got) => { d = got; if (ready) draw() })
addEventListener('pagehide', () => off())
await off.first
ready = true; failed = !d
draw()
new ResizeObserver(() => draw()).observe(map)
// the dashboard's clock: drawn again when the moment it is at is another ten minutes, not every frame
let seen = null
const follow = () => { requestAnimationFrame(follow); const t = back(), k = t == null ? null : Math.floor(t / 6e5); if (k !== seen) { seen = k; draw() } }
if (store.shared) requestAnimationFrame(follow)
