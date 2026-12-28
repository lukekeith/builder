// Agent timeline: every fleet run and every agent run as a plain rectangle on one time axis.
//
// It is made to say a lot in little height — a strip a few dozen pixels tall still works — over anything from a day
// to years:
//   · time runs left to right and ends at now, on the right; nothing is drawn after now
//   · a fleet run is one rectangle, from when the fleet started to when it stopped, in a band of its own on top
//   · under it, every agent run (a session of yours, a headless run, an agent either sent out) is one rectangle
//   · rows are only there to keep things that ran at the same time apart. A run goes in the first row that is free,
//     so quiet stretches need one row and busy ones a few. The rows on screen share the height there is: with room
//     they are tall, without it they thin to hairlines; and when even that is not enough the runs that are left
//     share rows, drawn see-through so the overlap still shows. The view never asks for more height.
//   · the wheel zooms time around the pointer, a drag pans; the buttons jump to a day, a week … everything
//
// Colour is the project: every run of a project, fleet or agent, is that project's colour.
//
// Options: ?p=7d (1d 7d 1mo 3mo 1y all) · ?show=both|fleets|agents
import { C } from '../lib/kit.js'
import { page } from '../lib/flat.js'
import { store } from '../lib/store.js'
import { KIND, LANE, card } from '../lib/fleet.js'

const [WORK, FLEET] = await Promise.all([store.json('./data/real/work.json'), store.json('./data/real/fleet.json')])
if (!WORK && !FLEET) throw new Error('No records exported yet.\nRun: node mockups/tools/export-work.mjs  and  node mockups/tools/export-fleet.mjs <project folder>')
const q = new URLSearchParams(location.search), HOUR = 3600000, DAY = 24 * HOUR, FLEETC = C.st.running
const KINDS = [
  { id: 'session', name: 'your session', c: '#e8ecf2' }, { id: 'run', name: 'headless run', c: LANE.build }, { id: 'audit', name: 'audit', c: KIND.audit }, { id: 'implement', name: 'implement', c: KIND.implement },
  { id: 'review', name: 'review', c: KIND['task-review'] }, { id: 'fix', name: 'fix round', c: KIND.fix }, { id: 'walk', name: 'walk', c: KIND.walk }, { id: 'other', name: 'other agent', c: '#77819a' },
]
const PROJECTS = WORK?.projects ?? []
const FLEETP = PROJECTS.indexOf(FLEET?.project) // the project the fleet records are of
const AGENTS = (WORK?.units ?? []).filter((u) => u.n > 0 || u.b - u.a >= 120000) // a transcript opened and left is not work
  .map((u) => ({ a: u.a, b: Math.max(u.b, u.a + 30000), p: u.p, what: u.what, feature: u.feature, model: u.model, n: u.n, k: u.k, kind: u.k === 'agent' ? (KINDS.some((k) => k.id === u.role) ? u.role : 'other') : u.k })).sort((x, y) => x.a - y.a)
const FLEETS = (FLEET?.sessions ?? []).map((s) => ({ a: s.a, b: s.b, fleet: true, p: FLEETP, feats: s.features.map((f) => f.name) })).sort((x, y) => x.a - y.a)
const calls = PROJECTS.map(() => 0)
for (const u of AGENTS) calls[u.p] += u.n
const rank = calls.map((n, i) => i).sort((x, y) => calls[y] - calls[x])
// One colour per project, and everything of that project wears it — its agent runs and its fleet runs alike. The
// busiest eight take the palette; the rest get a hue of their own from their name, so it is the same every time.
const hue = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 45% 62%)` }
const PCOLOR = PROJECTS.map((name, i) => C.cat[rank.indexOf(i)] ?? hue(name))
const FIRST = Math.min(AGENTS[0]?.a ?? Infinity, FLEETS[0]?.a ?? Infinity)

const now = () => (store.shared ? store.now() : Date.now()) // on a grid, the grid's moment; on its own, the clock on the wall
const fmtDay = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const fmtClock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dur = (ms) => (ms >= DAY ? `${Math.floor(ms / DAY)} d ${Math.floor((ms % DAY) / HOUR)} h` : ms >= HOUR ? `${Math.floor(ms / HOUR)} h ${String(Math.floor((ms % HOUR) / 60000)).padStart(2, '0')} m` : `${Math.max(1, Math.round(ms / 60000))} min`)

const pg = page({
  n: '19', title: 'Agent timeline', question: 'When did fleets and agents run — over a day, a month, years?',
  source: 'every Claude transcript under ~/.claude/projects (times and tool-call counts only) · .builder/fleet/archive.json', real: 'real records',
  encoding: 'time runs left to right and ends at now · top band: one rectangle per fleet run · below: one rectangle per agent run · colour = the project · rows only keep apart what ran at the same time, and share whatever height there is · wheel zooms, drag pans',
  time: { end: 1, rate: 0, ms: () => 0 },
  legend: [],
})
document.head.insertAdjacentHTML('beforeend', `<style>
  .flat > .scrub, .flat > .span { display: none; } /* it follows the clock; there is nothing of its own to play */
  .flat .chart, .flat .chart:active { cursor: grab; }
  .chart canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
</style>`)
const cv = document.createElement('canvas'), ctx = cv.getContext('2d')
pg.chart.style.position = 'relative'; pg.chart.append(cv)

// ── what is on show ───────────────────────────────────────────────────────────────────────────────────────────────
const SPANS = [['1d', DAY], ['7d', 7 * DAY], ['1mo', 30 * DAY], ['3mo', 91 * DAY], ['1y', 365 * DAY], ['all', 0]]
const allSpan = () => Math.max(DAY, (now() - FIRST) * 1.02)
let SPAN = 0, END = null // SPAN: ms of time across the chart · END: the moment at its right edge, or null while that is now
let SHOW = ['fleets', 'agents'].includes(q.get('show')) ? q.get('show') : 'both'
const group = (title, items, cur, on) => {
  const el = document.createElement('div')
  el.className = 'views'; el.title = title
  el.innerHTML = items.map(([id, name]) => `<button data-v="${id}" tabindex=-1>${name ?? id}</button>`).join('')
  el.mark = (id) => { for (const b of el.children) b.classList.toggle('on', b.dataset.v === id) }
  el.addEventListener('click', (e) => { if (e.target.dataset?.v != null) { on(e.target.dataset.v); el.mark(e.target.dataset.v); e.target.blur() } })
  el.mark(cur); return el
}
const P0 = SPANS.some(([id]) => id === q.get('p')) ? q.get('p') : 'all'
const setSpan = (id) => { const ms = SPANS.find(([k]) => k === id)[1]; SPAN = ms || allSpan(); END = null }
const spans = group('how much time is on show', SPANS.map(([id]) => [id, id.replace(/(\d+)/, '$1 ')]), P0, setSpan)
const shows = group('what is drawn', [['both'], ['fleets'], ['agents']], SHOW, (v) => { SHOW = v })
const legend = () => {
  const live = rank.filter((i) => calls[i] > 0), items = live.slice(0, 8).map((i) => ({ c: PCOLOR[i], label: PROJECTS[i] })).concat(live.length > 8 ? [{ c: '#77819a', label: `${live.length - 8} more, each its own colour` }] : [])
  const el = document.querySelector('.flat .legend'); if (el) el.innerHTML = items.map((i) => `<li><i class=bar style="--c:${i.c}"></i>${i.label}</li>`).join('')
}
pg.bar.prepend(spans, shows); setSpan(P0); legend()
const colorOf = (u) => PCOLOR[u.p] ?? FLEETC

// ── rows ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// A run takes the first row that is free when it starts. Up to `cap` rows; past that it shares the row that frees
// soonest. Packed once per cap, over all of time, so a run keeps its row while the view pans and zooms.
const packs = new Map()
function pack(list, cap, key) {
  const k = key + cap
  if (packs.has(k)) return packs.get(k)
  const ends = [], row = new Uint16Array(list.length)
  list.forEach((u, i) => {
    let r = ends.findIndex((e) => e <= u.a)
    if (r < 0) { if (ends.length < cap) r = ends.length; else { r = 0; for (let j = 1; j < ends.length; j++) if (ends[j] < ends[r]) r = j } }
    ends[r] = Math.max(ends[r] ?? 0, u.b); row[i] = r
  })
  packs.set(k, row); return row
}

// ── drawing ───────────────────────────────────────────────────────────────────────────────────────────────────────
let W = 0, H = 0, hover = null, HIT = [] // HIT: what was drawn last frame, for the pointer: [x0, x1, y0, y1, unit]
const AXIS = 15, MINROW = 3, MAXROW = 14
const fit = () => { const d = devicePixelRatio || 1; W = pg.chart.clientWidth; H = pg.chart.clientHeight; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0) }
new ResizeObserver(fit).observe(pg.chart); fit()
const STEPS = [HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 'month', 'quarter', 'year']
/** the tick marks between t0 and t1, at a spacing that leaves room for their names */
function ticks(t0, t1) {
  const px = W / (t1 - t0), len = (s) => (s === 'month' ? 30.4 * DAY : s === 'quarter' ? 91 * DAY : s === 'year' ? 365 * DAY : s)
  const step = STEPS.find((s) => len(s) * px >= 64) ?? 'year', out = []
  const d = new Date(t0)
  if (typeof step === 'string') {
    const m = step === 'month' ? 1 : step === 'quarter' ? 3 : 12
    d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(Math.floor(d.getMonth() / m) * m)
    for (; +d <= t1; d.setMonth(d.getMonth() + m)) if (+d >= t0) out.push([+d, d.getMonth() === 0 ? String(d.getFullYear()) : d.toLocaleDateString('en-US', { month: 'short' }), d.getMonth() === 0])
  } else if (step >= DAY) {
    d.setHours(0, 0, 0, 0)
    const n = step / DAY, day0 = Math.floor((+d - new Date(d.getFullYear(), 0, 1)) / DAY)
    d.setDate(d.getDate() - (day0 % n))
    for (; +d <= t1; d.setDate(d.getDate() + n)) if (+d >= t0) out.push([+d, fmtDay(+d), d.getDate() === 1])
  } else {
    const h = step / HOUR
    d.setMinutes(0, 0, 0); d.setHours(Math.floor(d.getHours() / h) * h)
    for (; +d <= t1; d.setHours(d.getHours() + h)) if (+d >= t0) out.push([+d, d.getHours() === 0 ? fmtDay(+d) : fmtClock(+d), d.getHours() === 0])
  }
  return out
}
let ROWH = { fleet: 0, agent: 0 } // the row heights on screen, eased so they do not jump as the view moves
function draw() {
  const T = now(), t1 = END ?? T, t0 = t1 - SPAN, // END may lie past now: a zoom keeps the pointer's moment still, whatever that does to the edges
     x = (ms) => ((ms - t0) / SPAN) * W
  ctx.clearRect(0, 0, W, H); HIT = []
  const body = Math.max(MINROW, H - AXIS - 2), both = SHOW === 'both' && FLEETS.length && AGENTS.length
  // the hours, days, months
  ctx.font = '10px ui-sans-serif, system-ui, sans-serif'; ctx.textBaseline = 'alphabetic'
  for (const [t, name, major] of ticks(t0, t1)) {
    const px = Math.round(x(t)) + 0.5
    ctx.strokeStyle = `rgba(232,236,242,${major ? 0.16 : 0.07})`; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H - AXIS + 3); ctx.stroke()
    if (px + 4 + ctx.measureText(name).width < W) { ctx.fillStyle = major ? '#c3cbd8' : '#8d97a8'; ctx.fillText(name, px + 4, H - 3) }
  }
  ctx.strokeStyle = 'rgba(232,236,242,.14)'; ctx.beginPath(); ctx.moveTo(0, H - AXIS + 0.5); ctx.lineTo(W, H - AXIS + 0.5); ctx.stroke()
  // one band of rows: as many rows as its runs on screen use, sharing the height it was given
  const band = (list, key, top, room, name) => {
    const cap = Math.max(1, Math.floor(room / MINROW)), row = pack(list, cap, key)
    let used = 0, i0 = 0
    while (i0 < list.length && list[i0].b < t0 && list[i0].a < t0 - 40 * DAY) i0++ // nothing here runs for more than weeks
    for (let i = i0; i < list.length && list[i].a < t1; i++) if (list[i].b > t0) used = Math.max(used, row[i] + 1)
    const want = Math.min(MAXROW, room / Math.max(1, used))
    ROWH[name] = ROWH[name] ? ROWH[name] + (want - ROWH[name]) * 0.25 : want
    const rh = ROWH[name], gap = rh >= 5 ? 1 : 0, crowded = used >= cap
    for (let i = i0; i < list.length && list[i].a < t1; i++) {
      const u = list[i]
      if (u.b <= t0 || u.a >= T) continue
      const xa = Math.max(-2, x(u.a)), xb = Math.min(W + 2, x(Math.min(u.b, T))), w = Math.max(1, xb - xa), y = top + row[i] * rh
      if (y + rh > top + room + 0.5) continue
      ctx.globalAlpha = hover && hover !== u ? 0.3 : crowded ? 0.6 : u.fleet ? 0.9 : 0.85
      ctx.fillStyle = colorOf(u); ctx.fillRect(xa, y, w, Math.max(1, rh - gap))
      HIT.push(xa - 1, xa + w + 1, y, y + rh, u)
    }
    ctx.globalAlpha = 1
    return used * rh
  }
  let y = 1
  if (SHOW !== 'agents' && FLEETS.length) y += band(FLEETS, 'f', y, both ? Math.max(MINROW, Math.min(MAXROW * 2, body * 0.22)) : body, 'fleet') + (both ? 3 : 0)
  if (SHOW !== 'fleets' && AGENTS.length) band(AGENTS, 'a', y, body - (y - 1), 'agent')
  if (T > t1) { ctx.fillStyle = '#8d97a8'; ctx.textAlign = 'right'; ctx.fillText('now →', W - 4, 10); ctx.textAlign = 'left' } // now is off to the right
  else if (END != null) { // now is on screen with room after it: a line where time stops, and nothing beyond
    const px = Math.round(x(T)) + 0.5
    ctx.fillStyle = 'rgba(6,8,12,.55)'; ctx.fillRect(px, 0, W - px, H - AXIS)
    ctx.strokeStyle = 'rgba(232,236,242,.6)'; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H - AXIS + 3); ctx.stroke()
    if (px + 26 < W) { ctx.fillStyle = '#e8ecf2'; ctx.fillText('now', px + 4, 10) }
  }
  // what is on show, in words
  const seenF = FLEETS.filter((u) => u.b > t0 && u.a < t1).length, seenA = AGENTS.filter((u) => u.b > t0 && u.a < t1)
  const going = AGENTS.filter((u) => u.a <= T && u.b > T).length
  pg.stats([['on show', `${fmtDay(t0)} → ${END == null ? 'now' : fmtDay(Math.min(t1, T))} · ${dur(SPAN)}`], ['fleet runs', seenF], ['agent runs', seenA.length], ['running now', going || 'none', going ? C.st.running : undefined]])
}

// ── pointer ───────────────────────────────────────────────────────────────────────────────────────────────────────
pg.tip = (e) => {
  hover = null
  if (!e) return null
  const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top
  for (let i = HIT.length - 5; i >= 0; i -= 5) if (px >= HIT[i] && px <= HIT[i + 1] && py >= HIT[i + 2] && py < HIT[i + 3]) { hover = HIT[i + 4]; break }
  const u = hover, end = u && Math.min(u.b, now())
  if (!u) return null
  if (u.fleet) return card(FLEET?.project ?? 'Fleet run', `fleet run · ${u.feats.length} feature${u.feats.length === 1 ? '' : 's'}`, [['when', `${fmtDay(u.a)} · ${fmtClock(u.a)} → ${fmtDay(end) === fmtDay(u.a) ? '' : fmtDay(end) + ' · '}${fmtClock(end)}`], ['ran', dur(end - u.a)], ['features', u.feats.slice(0, 6).join(', ') + (u.feats.length > 6 ? ` +${u.feats.length - 6}` : '')]])
  const kind = KINDS.find((k) => k.id === u.kind).name
  return card(PROJECTS[u.p] ?? '', u.k === 'agent' ? (kind === 'other agent' ? 'agent' : kind + ' agent') : kind, [['what', u.what], ['feature', u.feature], ['when', `${fmtDay(u.a)} · ${fmtClock(u.a)} → ${fmtClock(end)}`], ['ran', dur(end - u.a)], ['model', u.model], ['tool calls', u.n]])
}
const MAXSPAN = () => Math.max(allSpan(), 5 * 365 * DAY)
let from = null
pg.grab = () => { from = END ?? now() }
pg.drag = (dx) => { // a drag pans, and stops at the ends of what there is; let go at now and it follows now again
  END = Math.max(FIRST + SPAN * 0.1, from - (dx / W) * SPAN)
  if (END >= now() - SPAN * 0.002) END = null
  spans.mark('')
}
// The wheel zooms about the pointer and nothing else: the moment under it stays under it, even when that pushes an
// edge past the first run or past now. Nothing is pulled back into place — that is what made the strip slide.
cv.addEventListener('wheel', (e) => {
  e.preventDefault()
  const r = cv.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), under = (END ?? now()) - (1 - f) * SPAN
  SPAN = Math.max(HOUR, Math.min(MAXSPAN(), SPAN * Math.exp((e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0016)))
  END = under + (1 - f) * SPAN
  spans.mark('')
}, { passive: false })
pg.onFrame(() => { draw(); pg.retip() })
