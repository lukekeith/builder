// One session — or one agent run, the headless runs that built a feature laid end to end — on an even timescale, as
// Fleet run (16-run.js) draws a fleet. From the monitor: /api/view/session.
//
//   · the session's line along the bottom: solid while it worked, thin while it sat idle
//   · above it, its tool calls over time, stacked by kind of work (read, edit, shell, tests, agents, think)
//   · the agents it sent out branch off the line: each a bar from when it was sent to when it came back
//   · what it has cost so far climbs across the chart, when the session says what it cost
// Nothing is planned ahead in a session, so nothing is drawn right of the present: a session still going ends at an
// open edge. Flat SVG that fills its container; the wheel zooms time, a drag pans it.
// Which one: ?ids=<agent id>[,…] (and ?at=<epoch ms>, the moment to open on); on a dashboard, the one picked in the work list (store.focus.run); else the newest.
import { page } from '../lib/flat.js'
import { store } from '../lib/store.js'
import { KIND, esc, card } from '../lib/fleet.js'
import { data, records } from '../lib/api.js'

const q = new URLSearchParams(location.search)
const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think']
const BC = { read: '#338ced', edit: '#00a888', shell: '#9887ef', tests: '#d28e05', agents: '#e24d8b', think: '#8d97a8' }
const MEANS = { read: 'reading and searching', edit: 'editing files', shell: 'shell commands', tests: 'test runs', agents: 'sending agents out', think: 'thinking' }
const ROLE = { audit: KIND.audit, implement: KIND.implement, review: KIND['task-review'], fix: KIND.fix, walk: KIND.walk }, GREY = '#aebcd6', INK = '#e8ecf2'
const QUIET = 5 * 60000 // a session whose last work is younger than this is still going
const SIT = 20 // minutes: stretches of work closer together than this are one sitting

const picked = () => { const r = store.focus?.run; return r && r.kind !== 'fleet' && r.ids?.length ? r.ids : null }
let ids = q.get('ids')?.split(',').filter(Boolean) ?? picked()
if (!ids?.length) { const w = await data.work(), want = q.get('kind') === 'run' ? 'run' : 'session', last = (w?.units ?? []).filter((u) => u.k === want && u.id && (want === 'session' || !u.feature)).sort((x, y) => y.b - x.b)[0]; ids = last ? [last.id] : null } // ?kind=run: the newest agent run instead (the Run view's switch, on a page of its own)
if (!ids?.length) throw new Error('No session on record yet — or the monitor is not running (npm run dev:all).')
// on a dashboard, another session or agent run picked in the work list is loaded in this one's place
if (store.shared && !q.get('ids')) { const was = ids.join(), off = store.mobx.reaction(() => picked()?.join() ?? was, (now) => { if (now !== was) location.reload() }); addEventListener('pagehide', off) }
const SRC = `/api/view/session?ids=${ids.map(encodeURIComponent).join(',')}`
const load = () => records.json(SRC) // from the page's records (lib/api.js), as every view's are
let D = await load()
if (!D) throw new Error('That session is no longer on record.')

// ── what is drawn, worked out from the record (again each time the record changes) ──
let A, STRETCH, SITS, OWN, AGENTS, LANES, SPEND, COST, WORKED, PEAK = new Map()
const MIN = (ms) => (ms - A) / 60000
function derive() {
  A = D.a
  STRETCH = D.parts.flatMap((p) => p.stretches).filter((s) => s.b >= s.a).sort((x, y) => x.a - y.a)
  SITS = []
  for (const s of STRETCH) { const last = SITS.at(-1); if (last && s.a - last.b < SIT) last.b = Math.max(last.b, s.b); else SITS.push({ a: s.a, b: s.b }) }
  WORKED = SITS.reduce((n, s) => n + (s.b - s.a), 0)
  OWN = new Map() // minute → calls of each kind in it, in BANDS' order
  for (const [i, band] of BANDS.entries()) { const l = D.bands.own[band] ?? []; for (let k = 0; k < l.length; k += 2) { const row = OWN.get(l[k]) ?? OWN.set(l[k], BANDS.map(() => 0)).get(l[k]); row[i] += l[k + 1] } }
  // each agent on the first lane that is free when it is sent
  const free = []
  AGENTS = D.agents.map((a) => { const b = Math.max(a.b, a.a + 0.2); let lane = free.findIndex((t) => t <= a.a); if (lane < 0) lane = free.length; free[lane] = b + 0.3; return { ...a, b, lane } })
  LANES = free.length
  SPEND = []; COST = 0
  for (let k = 0; k < D.spend.length; k += 2) { COST += D.spend[k + 1]; SPEND.push([D.spend[k], COST]) }
  PEAK = new Map()
}
derive()
const going = () => Date.now() - D.b < QUIET
/** how far the record runs, in minutes: to the present while it is going, else to its last work */
const edge = () => (going() ? Math.max(MIN(D.b), MIN(store.live())) : MIN(D.b))
const END = () => Math.max(edge(), 1)

const at = (m) => new Date(A + m * 60000)
const clock = (m) => at(m).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const date = (m) => at(m).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const dur = (m) => (m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h` : m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.floor(m % 60)).padStart(2, '0')} m` : m >= 1 ? `${Math.round(m)} min` : `${Math.round(m * 60)} s`)
const usd = (n) => '$' + (n >= 100 ? n.toFixed(0) : n.toFixed(2))
const KINDNAME = { session: 'session', run: 'agent run', agent: 'agent' }
const NAME = D.kind === 'run' ? (D.feature ? D.feature.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Agent run') : 'Session'

const pg = page({
  n: '22', title: 'Session run', question: 'Inside one session: when did it work, on what kind of work, and which agents did it send out?',
  source: 'Claude transcripts (stretches of work, tool calls, agents sent out)', real: `real records · ${D.project}`,
  encoding: 'scroll zooms time · drag pans · bars = tool calls by kind of work · branches = agents it sent out · the line is solid while it worked',
  time: { start: END(), end: END() + 1440, rate: 1 / 60, speeds: [1, 60, 600], speed: 1, ms: (ms) => Math.max(0, MIN(ms)), label: (m) => `${date(m)} · ${clock(m)} · ${dur(Math.max(0, m))} in` },
  legend: [...BANDS.map((b) => ({ c: BC[b], label: MEANS[b], shape: 'bar' })), { c: GREY, label: 'an agent it sent out', shape: 'bar' }],
})
document.head.insertAdjacentHTML('beforeend', `<style>
  .sr text { font-size: 10px; fill: #8d97a8; font-variant-numeric: tabular-nums; }
  .sr .ag text { fill: #06080c; font-size: 10px; font-weight: 600; pointer-events: none; }
  .sr .ag rect { cursor: default; }
  .sr .lab { fill: #6d778a; }
  .sr .who { fill: ${INK}; font-size: 12px; font-weight: 600; }
</style>`)

// ── the window of time on screen ──
const PADL = 46, PADR = 10, AXIS = 22, TOP = q.has('widget') && !(+q.get('top') > 0) ? 40 : 10
let W = 0, H = 0, V0 = 0, SPAN = 60, PX = 1, dirty = true, held = false, held0 = 0, touched = 0
// The window never shows more than the session: its start and the end of its record sit a few pixels in from the edges
// (EDGEPX) when it is zoomed all the way out, and no window reaches further than that. A drag past either end stretches
// and springs back; a zoom keeps the moment under the pointer where it is, as far as those ends allow.
const EDGEPX = 18, plotW = () => Math.max(60, (pg.chart.clientWidth || W || 800) - PADL - PADR)
const most = () => END() / (1 - (2 * EDGEPX) / plotW()) // the longest stretch of time a window may show: all of it, and the margins
const bounds = (span = SPAN) => { const pad = (EDGEPX * span) / plotW(); return [-pad, Math.max(-pad, END() + pad - span)] }
const rub = (d, dim) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / dim + 1)) * dim
const stretch = (v, lo, hi, dim, k = 1) => (v < lo ? lo + rub((v - lo) * k, dim) / k : v > hi ? hi + rub((v - hi) * k, dim) / k : v) // k: pixels per minute
const look = (v0, span = SPAN, free = false) => {
  SPAN = Math.max(Math.min(span, most()), Math.min(most(), 2))
  const [lo, hi] = bounds()
  V0 = free ? v0 : Math.max(lo, Math.min(hi, v0)); dirty = true
}
/** the sitting a moment falls in — or the last one before it */
const sitting = (m) => SITS.find((s) => m >= s.a - 1 && m <= s.b + 1) ?? SITS.findLast((s) => s.a <= m) ?? SITS[0]
/** show one sitting whole, its ends the same few pixels in (up to the present, when it is the one going) */
const fit = (m) => { const s = sitting(m); if (!s) return look(0, most()); const b = going() && s === SITS.at(-1) ? edge() : s.b, span = Math.max(b - s.a, 4) / (1 - (2 * EDGEPX) / plotW()); look(s.a - (EDGEPX * span) / plotW(), span) }
fit(+q.get('at') ? MIN(+q.get('at')) : store.shared ? MIN(store.now()) : edge()) // ?at=<ms>: open on the sitting round that moment

pg.chart.addEventListener('wheel', (e) => {
  e.preventDefault(); touched = performance.now()
  if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { loose = false; look(V0 + e.deltaX / PX); return left() }
  // the scale is worked out from the window as it is this instant (PX is refreshed once a frame; several wheel steps can land in one)
  const px = e.clientX - pg.chart.getBoundingClientRect().left, f = (px - PADL) / plotW(), m = V0 + f * SPAN
  const span = Math.max(Math.min(SPAN * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), most()), Math.min(most(), 2))
  // The zoom is about the pointer and nothing else: the moment under it stays under it, even when that leaves an end
  // of the session short of the chart's edge. Nothing pulls the window back afterwards (loose) — a pan does, by hand.
  look(m - f * span, span, true)
  const [lo, hi] = bounds(); loose = V0 < lo - 1e-9 || V0 > hi + 1e-9; left()
}, { passive: false })
let away = false // moved back by hand so that the present is off the right of the window: it is not followed until it is in sight again
const left = () => { away = edge() > V0 + SPAN + 1 / PX }
let loose = false // a zoom left the window past an end of the session, where it stays until it is moved by hand
pg.grab = () => { held = true; held0 = V0 }
pg.drop = () => (held = false) // stretched past an end, it springs back in the frame loop
pg.drag = (dx) => { touched = performance.now(); const [lo, hi] = bounds(), to = held0 - dx / PX; look(loose ? to : stretch(to, lo, hi, plotW(), PX), SPAN, true); if (loose) loose = V0 < lo || V0 > hi; left() } // loose: it follows the pointer exactly until it is back inside
const win = pg.span.querySelector('.win'), nowTick = pg.span.querySelector('.now')
new ResizeObserver(() => (dirty = true)).observe(pg.chart)

// ── drawing ──
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080]
let BM = 1, lineY = 0, histTop = 0, histH = 0, laneH = 0, lanesTop = 0
/** the calls in each bin of `bm` minutes that is on screen: Map(bin → counts by kind) */
function bins(bm, m0, m1) {
  const out = new Map()
  for (const [m, row] of OWN) { if (m < m0 - bm || m > m1) continue; const k = Math.floor(m / bm), had = out.get(k) ?? out.set(k, BANDS.map(() => 0)).get(k); for (let i = 0; i < row.length; i++) had[i] += row[i] }
  return out
}
/** the busiest bin of that size in the whole session: the scale does not jump as the window moves */
const peak = (bm) => { if (!PEAK.has(bm)) { let top = 1; for (const row of bins(bm, -Infinity, Infinity).values()) top = Math.max(top, row.reduce((a, x) => a + x, 0)); PEAK.set(bm, top) } return PEAK.get(bm) }
function layout() {
  dirty = false
  W = pg.chart.clientWidth; H = pg.chart.clientHeight
  if (W < 60 || H < 60) return
  PX = (W - PADL - PADR) / SPAN
  const x = (m) => PADL + (m - V0) * PX, m0 = V0, m1 = V0 + SPAN, E = edge()
  lineY = H - AXIS - 12
  const room = lineY - TOP - 8
  laneH = LANES ? Math.max(5, Math.min(16, (room * 0.42) / LANES)) : 0
  const shown = LANES ? Math.min(LANES, Math.floor((room * 0.42) / laneH)) : 0
  lanesTop = TOP + 4
  histTop = lanesTop + shown * laneH + (shown ? 14 : 0); histH = Math.max(20, lineY - 6 - histTop)
  let s = `<svg class=sr viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><clipPath id=plot><rect x="${PADL}" y="0" width="${W - PADL - PADR}" height="${H}"/></clipPath></defs>`
  // the hours: a rule and a time at each
  const step = STEPS.find((t) => t * PX >= 64) ?? STEPS.at(-1), off = (at(0).getHours() * 60 + at(0).getMinutes() + at(0).getSeconds() / 60) % step
  let day = ''
  for (let m = Math.ceil((m0 + off) / step) * step - off; m <= m1; m += step) {
    const d = date(m), X = x(m)
    s += `<line x1="${X}" x2="${X}" y1="${TOP}" y2="${lineY + 6}" stroke="#fff" stroke-opacity=".05"/><text x="${X}" y="${H - 7}" text-anchor="middle">${step >= 1440 ? d : clock(m)}${step < 1440 && d !== day && day ? ` · ${d}` : ''}</text>`
    day = d
  }
  let all = s; s = '' // from here: the record itself, drawn twice below — in full left of the playhead, faint right of it
  // the agents it sent out: a bar each, on a lane, and the branch that leaves the line when it was sent
  let ag = ''
  for (const [i, a] of AGENTS.entries()) {
    if (a.b < m0 || a.a > m1 || a.lane >= shown) continue
    const c = ROLE[a.role] ?? GREY, X = x(a.a), w = Math.max(2, (a.b - a.a) * PX), y = lanesTop + (shown - 1 - a.lane) * laneH, h = Math.max(3, laneH - 2), chars = Math.floor((w - 8) / 5.6)
    pg.tips.set(`a${i}`, () => card(a.what || 'An agent it sent out', `${a.role && a.role !== 'other' ? a.role : 'agent'}${a.task ? ` · ${a.task}` : ''}`, [['Sent', `${date(a.a)} · ${clock(a.a)}`], ['Back after', dur(a.b - a.a)], ['Tool calls', a.calls], ['Model', a.model ?? '']]))
    ag += `<line x1="${X}" x2="${X}" y1="${y + h}" y2="${lineY}" stroke="${c}" stroke-opacity=".3"/><g class=ag><rect data-tip="a${i}" x="${X}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/>${laneH >= 13 && chars >= 4 && a.what ? `<text x="${X + 4}" y="${y + h - 3.5}">${esc(a.what.length > chars ? a.what.slice(0, chars - 1) + '…' : a.what)}</text>` : ''}</g>`
  }
  // its own tool calls, by kind of work: a stack for each stretch of minutes wide enough to see
  BM = STEPS.find((t) => t * PX >= 5) ?? STEPS.at(-1)
  const top = peak(BM), bw = Math.max(1, BM * PX - 1)
  for (const [k, row] of bins(BM, m0, m1)) {
    let y = lineY - 5
    for (let i = 0; i < row.length; i++) { if (!row[i]) continue; const h = Math.max(1, (row[i] / top) * histH); y -= h; s += `<rect x="${x(k * BM)}" y="${y}" width="${bw}" height="${h}" fill="${BC[BANDS[i]]}"/>` }
  }
  s += ag
  // what it has cost so far: a line that climbs, on a scale of its own
  if (COST > 0) {
    let d = '', last = null
    for (const [m, v] of SPEND) { if (m > E) break; const Y = lineY - 5 - (v / COST) * histH; d += `${d ? 'L' : 'M'}${x(m)} ${last ?? lineY - 5}L${x(m)} ${Y}`; last = Y }
    if (d) s += `<path d="${d}L${x(E)} ${last}" fill="none" stroke="${INK}" stroke-opacity=".45"/>`
  }
  // the session's own line: thin from start to the end of the record, solid where it worked
  s += `<line x1="${x(0)}" x2="${x(E)}" y1="${lineY}" y2="${lineY}" stroke="${INK}" stroke-opacity=".22"/>`
  for (const st of STRETCH) if (st.b >= m0 && st.a <= m1) s += `<rect x="${x(st.a)}" y="${lineY - 1.5}" width="${Math.max(1.5, (st.b - st.a) * PX)}" height="3" fill="${INK}"/>`
  // Left of the playhead is what has happened, in full colour; right of it the same marks are faint: not yet, at the
  // moment on show. A bar the playhead is passing through is cut there (the two clips are moved with it, each frame).
  s = `${all}<clipPath id=past><rect x="0" y="0" width="0" height="${H}"/></clipPath><clipPath id=ahead><rect x="0" y="0" width="${W}" height="${H}"/></clipPath><g clip-path="url(#plot)"><g clip-path="url(#past)">${s}</g><g clip-path="url(#ahead)" opacity=".22" style="pointer-events:none">${s}</g>`
  s += going() ? `<circle id=open cx="${x(E)}" cy="${lineY}" r="3.5" fill="#06080c" stroke="${INK}" stroke-width="1.5"/>` : `<rect x="${x(E) - 1}" y="${lineY - 5}" width="2" height="10" fill="${INK}" fill-opacity=".6"/>`
  s += `</g>`
  // what the rows are, down the left
  if (shown) s += `<text class=lab x="6" y="${lanesTop + 9}">agents</text>`
  s += `<text class=lab x="6" y="${histTop + 9}">calls</text><text class=lab x="6" y="${lineY + 3}">${D.kind === 'run' ? 'run' : 'session'}</text>`
  if (COST > 0) s += `<text x="${W - PADR - 2}" y="${histTop + 9}" text-anchor="end">${usd(COST)} so far</text>`
  s += `<g clip-path="url(#plot)"><line id=hover y1="${TOP}" y2="${lineY + 6}" stroke="#fff" stroke-opacity=".3" style="display:none"/><line id=play y1="${TOP}" y2="${lineY + 6}" stroke="${INK}" stroke-width="1.5"/></g></svg>`
  pg.chart.innerHTML = s
}

// ── hover: what it was doing then ──
let hoverX = null
pg.tip = (e, own) => {
  const r = pg.chart.getBoundingClientRect(), px = e ? e.clientX - r.left : -1
  hoverX = px >= PADL && px <= W - PADR ? px : null
  const l = pg.chart.querySelector('#hover'); if (l) { l.style.display = hoverX == null ? 'none' : ''; l.setAttribute('x1', hoverX ?? 0); l.setAttribute('x2', hoverX ?? 0) }
  if (own || hoverX == null) return own
  const m = V0 + (px - PADL) / PX
  if (m > edge()) return null
  const k = Math.floor(m / BM), row = bins(BM, k * BM, k * BM + BM - 0.001).get(k), out = AGENTS.filter((a) => m >= a.a && m <= a.b), busy = STRETCH.some((s) => m >= s.a && m <= s.b)
  const rows = row ? BANDS.map((b, i) => [MEANS[b], row[i] || '']) : []
  return card(`${clock(m)} · ${date(m)}`, `${dur(Math.max(0, m))} in · ${busy ? 'working' : 'idle'}`, [...rows, ['Agents out', out.length || '']], row ? `tool calls in ${BM === 1 ? 'that minute' : `those ${dur(BM)}`}` : '')
}

// ── the figures, in the title bar on a dashboard ──
function figures() {
  const E = edge(), on = going()
  pg.stats([
    [KINDNAME[D.kind] ?? 'session', esc(NAME === 'Session' ? D.project : NAME), INK], ['', on ? 'running' : `ended ${date(E)} · ${clock(E)}`, on ? '#81c9fa' : null], ['length', dur(E)], ['working', dur(WORKED)],
    ['tool calls', D.parts.reduce((n, p) => n + p.calls, 0).toLocaleString('en-US')], ...(AGENTS.length ? [['agents sent', AGENTS.length]] : []), ...(COST > 0 ? [['spend', usd(COST)]] : []), ...(D.model ? [['model', esc(D.model)]] : []),
  ])
}
figures()

// ── the record changing under it (a session still going): read again, redrawn where it is ──
let busy = false
const again = async () => { if (busy) return; busy = true; const d = await load(); busy = false; if (d) { D = d; derive(); figures(); dirty = true } }
if (D.projectId) { const off = records.on(`project:${D.projectId}`, again); addEventListener('pagehide', off) }

let lastT = null, lastE = 0, shownAt = 0
pg.onFrame((T, moving) => {
  const E = edge()
  // the clock taken somewhere else in the session (a click in the work list, a drag on the timeline): show that sitting
  if (lastT != null && Math.abs(T - lastT) > Math.max(SPAN * 0.5, 2) && (T < V0 || T > V0 + SPAN) && performance.now() - touched > 800) { loose = false; away = false; fit(Math.min(T, E)) }
  else if (moving && !held && performance.now() - touched > 1500 && lastT != null && lastT <= V0 + SPAN && T > V0 + SPAN * 0.96 && T < E - 1) look(T - SPAN * 0.3) // played back, the playhead walks off the right: the window moves on
  lastT = T
  if (going() && Math.abs(E - lastE) * PX > 1) { // the open edge moves on with the present — and a window resting on it goes with it
    lastE = E; dirty = true
  }
  // Live, the present is kept in sight: when it reaches the right of the window the window goes along with it, whatever
  // the zoom. Not while the clock is on the past, and not once the window has been moved back by hand to read earlier
  // work (away) — until it is brought to the present again.
  if (going() && T >= E - 0.05 && !held && !away && performance.now() - touched > 600) {
    const to = E + (EDGEPX * SPAN) / plotW() - SPAN
    if (to > V0 + 0.5 / PX) { const nowMs = performance.now(), dt = Math.min(nowMs - (pg.lastMs ?? nowMs), 100); V0 = (to - V0) * PX < 1.5 ? to : V0 + (to - V0) * (1 - Math.exp(-dt / 140)); loose = false; dirty = true }
  }
  if (!held) { // spring back from an end the window was dragged past
    const [lo, hi] = bounds(), to = V0 < lo ? lo : V0 > hi ? hi : null
    if (to != null && !loose) { const nowMs = performance.now(), dt = Math.min(nowMs - (pg.lastMs ?? nowMs), 100); V0 = Math.abs(to - V0) * PX < 0.5 ? to : V0 + (to - V0) * (1 - Math.exp(-dt / 110)); dirty = true }
  }
  pg.lastMs = performance.now()
  if (dirty) layout()
  const p = pg.chart.querySelector('#play'), X = PADL + (Math.min(T, E) - V0) * PX
  if (p) { p.setAttribute('x1', X); p.setAttribute('x2', X) }
  const past = pg.chart.querySelector('#past rect'), ahead = pg.chart.querySelector('#ahead rect')
  if (past) { past.setAttribute('width', Math.max(0, X)); ahead.setAttribute('x', Math.max(0, X)) }
  const end = END(), w0 = Math.max(0, Math.min(end, V0)), w1 = Math.max(0, Math.min(end, V0 + SPAN))
  win.style.left = (w0 / end) * 100 + '%'; win.style.width = (Math.max(w1 - w0, 0) / end) * 100 + '%'; nowTick.style.left = (Math.min(T, end) / end) * 100 + '%'
  if (performance.now() - shownAt > 20000) { shownAt = performance.now(); figures() } // running → ended, and the length, as time passes
})
