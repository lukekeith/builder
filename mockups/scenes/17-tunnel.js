// Looking down time. This is 07 · Session helix seen from straight above and made flat: time is wound into one
// unbroken coil, a turn per hour (or per day, or per week), read clockwise from the top like a clock face — a coil
// and not separate rings, so that the hand at now and the arcs being drawn go round smoothly, with no step at the
// top. The centre is the latest moment on screen and the outer edge the earliest, so as time passes the coil leaves
// the centre and travels outward past the viewer — flying down a tunnel that is being built at its far end.
//
// What is drawn is all the agent work on this machine (mockups/data/real/work.json, from every Claude transcript
// under ~/.claude/projects — tools/work.mjs): the sessions you ran yourself, headless builder runs, and every agent
// either of them sent out, in every project. Every unit of work is an arc of its own, as long as it ran, in a band
// of its own across the coil's thickness — so there is one band while one agent is working and ten while ten are,
// and the arcs sit apart like the sessions on the helix instead of end to end like a bar. A band is a chart of its
// own: its thickness follows the tool calls a minute that unit was making, so a run that is only waiting on its
// agents is a thread and an agent hard at work is a full band. Only times and counts are read, never any text.
//
// It is watched live or after the fact:
//   · live — the hand is the clock on the wall; the server re-reads the transcripts that have grown and the view
//     takes them in every half minute (serve.mjs, /live/work.json). The view opens live.
//   · replay — press replay to watch the stretch on screen from its start to now: a month in half a minute. The
//     tunnel is held still at the present while the hand plays through it, so the stretch builds from the outer edge
//     in to the centre; a replay that catches up with the clock goes back to live. Dragging the scrubber instead
//     flies: the view travels with the hand.
//
// Two kinds of view, switched at the top:
//   · flying — the view follows now and looks back over any length of time: 6 h, 25 h, a week, a month, three
//     (the buttons, the box beside them, or ?p=25h); the coil widens toward the viewer, as in a tunnel. The wheel
//     zooms that length smoothly, from a few hours to a month and more, and a button glides to its length the same way
//   · a slice (today / this week / this month / this fleet / all) — one fixed stretch of time, evenly spaced;
//     now moves through it
// One turn is an hour, a day or a week, whichever keeps the turns few enough to read for the time on screen.
//
// Past now only what a running fleet could have known is drawn, in grey and thinner (lib/forecast.js, as in 16 and
// 06): the stages a feature has left, the build cut into one piece per task once the plan is written, and a ring
// where the merge is expected. That part comes from one project's fleet records (data/real/fleet.json), which are
// only as fresh as their last export.
// Flat canvas that always exactly fills its container: the outer edge of the tunnel is at the container's corners,
// so the coil runs off its sides and the clock face sits along its edge.
import { C } from '../lib/kit.js'
import { page } from '../lib/flat.js'
import { store } from '../lib/store.js'
import { KIND, LANE, card } from '../lib/fleet.js'
import { label, estimates, place, predict } from '../lib/forecast.js'
import { TAU, scale, under, lane, bands } from '../lib/tunnel.js'

const q = new URLSearchParams(location.search), HOUR = 3600000, GREY = '#aebcd6', BG = C.bg
const get = async (url) => { try { const r = await fetch(url); return r.ok ? await r.json() : null } catch { return null } } // for the live read, which must be fresh each time
// the export on disk opens the view at once; without one, the server is asked to read the transcripts, which takes a while the first time
const [FLEET, WORK] = await Promise.all([store.json('./data/real/fleet.json'), store.json('./data/real/work.json').then((w) => w ?? get('./live/work.json'))])
if (!WORK) throw new Error('No work exported yet.\nRun: node mockups/tools/export-work.mjs')

// Time is hours from a local midnight, counted back from the coming midnight, so today sits exactly on the clock face
// (a clock change earlier in the record shifts those days by an hour). The axis ends at that midnight.
const dayN = new Date(); dayN.setHours(24, 0, 0, 0)
const N = (WORK.days + 1) * 24, A = +dayN - N * HOUR
const wall = () => (Date.now() - A) / HOUR
const at = (h) => new Date(A + h * HOUR)
const date = (h) => at(h).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const clock = (h) => at(h).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const ampm = (h, min = true) => { const d = at(h), hr = d.getHours(); return `${hr % 12 || 12}${min ? ':' + String(d.getMinutes()).padStart(2, '0') : ''}${hr < 12 ? 'a' : 'p'}${min ? 'm' : ''}` }
const dur = (h) => (h >= 1 ? `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')} m` : h * 60 >= 1 ? `${Math.round(h * 60)} min` : `${Math.round(h * 3600)} s`)

// The fleet's own records, for what is still expected of a running fleet and for merges. Estimates are made per
// session, from the features that had landed before it began (as in 16), while times are still in ms.
const FEATS = (FLEET?.sessions ?? []).flatMap((s) => s.features)
FEATS.forEach(label)
const SESS = (FLEET?.sessions ?? []).map((s) => {
  const before = FEATS.filter((f) => f.b <= s.a), others = FEATS.filter((f) => !s.features.includes(f))
  return { a: (s.a - A) / HOUR, b: (s.b - A) / HOUR, feats: s.features, est: estimates(before.length >= 5 ? before : others, HOUR) }
})
for (const f of FEATS) place(f, A, HOUR)

// Every unit of work is one arc: a stretch of a session you ran, of a headless run, or of an agent either sent out.
const BIN = WORK.bin / HOUR, REST = 3 / 60 // BIN: tool calls are counted per half minute · REST: how long a band stays free before it is reused
const KINDS = [
  { id: 'session', name: 'your session', c: '#e8ecf2' }, { id: 'run', name: 'headless run', c: LANE.build }, { id: 'audit', name: 'audit', c: KIND.audit }, { id: 'implement', name: 'implement', c: KIND.implement },
  { id: 'review', name: 'review', c: KIND['task-review'] }, { id: 'fix', name: 'fix round', c: KIND.fix }, { id: 'walk', name: 'walk', c: KIND.walk }, { id: 'other', name: 'other agent', c: '#77819a' },
]
const kindOf = (u) => (u.k === 'agent' ? (KINDS.some((k) => k.id === u.role) ? u.role : 'other') : u.k)
let UNITS = [], PROJECTS = [], PCOLOR = [], PEAK = 1, exported = ''
/** tool calls a minute a unit was making around hour t, over a stretch `win` hours long */
const rate = (u, t, win) => {
  const n = u.cum.length - 1, lo = Math.max(0, Math.min(n, Math.round((t - win / 2 - u.a) / BIN))), hi = Math.max(lo + 1, Math.min(n, Math.round((t + win / 2 - u.a) / BIN)))
  return hi > n ? 0 : (u.cum[hi] - u.cum[lo]) / ((hi - lo) * BIN * 60)
}
function take(work) {
  exported = work.exported; PROJECTS = work.projects
  const at0 = Date.parse(work.exported)
  UNITS = work.units.filter((u) => u.n > 0 || u.b - u.a >= 120000).map((u) => { // a transcript opened and left is not work
    const a = (u.a - A) / HOUR, b = Math.max((u.b - A) / HOUR, a + 30 / 3600), cum = new Uint32Array(Math.ceil((b - a) / BIN) + 2)
    for (let i = 0; i < u.bins.length; i += 2) cum[Math.min(cum.length - 1, u.bins[i] + 1)] += u.bins[i + 1]
    for (let i = 1; i < cum.length; i++) cum[i] += cum[i - 1]
    return { ...u, a, b, cum, kind: kindOf(u), open: at0 - u.b < 180000 } // open: its transcript was still being written when this was read
  })
  // Each unit gets a band of its own for as long as it runs. Work that overlaps, or follows within a few minutes,
  // shares one set of bands — however many it took at its busiest — so units never sit end to end.
  for (let i = 0; i < UNITS.length;) {
    let j = i + 1, end = UNITS[i].b
    while (j < UNITS.length && UNITS[j].a < end + REST) end = Math.max(end, UNITS[j++].b)
    const set = UNITS.slice(i, j), nb = bands(set, REST)
    for (const u of set) u.nb = nb
    i = j
  }
  // the busiest a unit gets, give or take: a full-thickness band is this many calls a minute or more
  const v = []
  for (const u of UNITS) for (let t = u.a; t < u.b; t += 2 / 60) { const x = rate(u, t, 2 / 60); if (x > 0) v.push(x) }
  v.sort((p, n) => p - n); PEAK = v[Math.floor(v.length * 0.95)] || 1
  // projects by how much was done in them: the busiest eight get a colour of their own
  const calls = PROJECTS.map(() => 0)
  for (const u of UNITS) calls[u.p] += u.n
  const rank = calls.map((n, i) => i).sort((p, n) => calls[n] - calls[p])
  PCOLOR = PROJECTS.map((_, i) => C.cat[rank.indexOf(i)] ?? '#77819a')
  PRANK = rank.filter((i) => calls[i] > 0)
}
let PRANK = [], COLOR = q.get('c') === 'project' ? 'project' : 'kind'
const colorOf = (u) => (COLOR === 'project' ? PCOLOR[u.p] : KINDS.find((k) => k.id === u.kind).c)
take(WORK)

/** What could be said at hour T about the fleet session that is running: per unfinished feature the stages left, and when it should all be done. */
function ahead(T) {
  const s = SESS.find((s) => T >= s.a && T < s.b)
  if (!s) return null
  const list = []
  let free = T, end = T
  for (const f of s.feats) {
    if (T >= f.b) continue
    const p = predict(f, T, s.est, T < f.a ? free : T) // a queued feature starts when the build lane frees up
    free = Math.max(free, p.segs.findLast((g) => g.label === 'build')?.b ?? T)
    list.push({ f, p }); end = Math.max(end, p.end)
  }
  return { s, list, end }
}
/** where expected work is drawn: in the bands just inside the ones in use at T, one per feature — { j: the first, nl: bands across the coil } */
function aheadLanes(T, n) {
  let top = -1, nb = 1
  for (const u of UNITS) { if (u.a > T) break; if (u.b > T) { top = Math.max(top, u.band); nb = u.nb } }
  return { j: top + 1, nl: Math.max(nb, top + 1 + n) }
}

// The views. A flying view is "the last so much": any length of time, written 6h, 25h, 7d, 2w, 3mo (?p=…, or typed
// into the box). How long one ring is follows from the length, so there are never too many rings to read: an hour
// up to two days, a day up to ten weeks, a week beyond that. back and fwd are in rings; k is how much the rings
// widen toward the viewer. A slice is one fixed stretch: a calendar day, week or month, a fleet session, or everything.
const UNIT = { h: 1, d: 24, w: 168, mo: 720 }
const hoursOf = (txt) => { const m = /^\s*(\d+(?:\.\d+)?)\s*(h|d|w|mo)[a-z]*\s*$/i.exec(txt ?? ''); return m && +m[1] > 0 ? +m[1] * UNIT[m[2].toLowerCase()] : null }
const lengthName = (h) => (h % 720 === 0 ? `${h / 720} mo` : h % 168 === 0 && h >= 336 ? `${h / 168} w` : h % 24 === 0 && h >= 48 ? `${h / 24} d` : `${+h.toFixed(1)} h`)
const fly = (h) => { const turn = h <= 48 ? 1 : h <= 1680 ? 24 : 168, back = h / turn; return { id: lengthName(h).replace(' ', ''), name: lengthName(h), turn, back, fwd: 1, k: back <= 8 ? 1.3 : 1.7, gear: turn === 1 ? (h <= 8 ? 2 : 3) : turn === 24 ? 4 : 5 } }
const VIEWS = [
  ...[6, 24, 168, 720].map(fly),
  { id: 'day', name: 'today', turn: 1, slice: true, gear: 3 },
  { id: 'week', name: 'this week', turn: 24, slice: true, gear: 4 },
  { id: 'month', name: 'this month', turn: 24, slice: true, gear: 5 },
  { id: 'fleet', name: 'this fleet', turn: 1, slice: true, gear: 2 },
  { id: 'all', name: 'all', turn: 24, slice: true, gear: 5 },
]
VIEWS[0].name = 'last ' + VIEWS[0].name
/** the flying view for a length of time: one of the buttons if it is there, otherwise a new one */
const viewFor = (h) => { const v = fly(h); return VIEWS.find((x) => !x.slice && x.id === v.id) ?? (VIEWS.push(v), v) }
let VIEW = VIEWS.find((v) => v.id === q.get('p')) ?? (hoursOf(q.get('p')) ? viewFor(hoursOf(q.get('p'))) : VIEWS[0])
// a week ring begins on a Monday: how far into its week the first midnight is
const WOFF = ((at(0).getDay() + 6) % 7) * 24, WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
let OFF = 0

const pg = page({
  n: '17', title: 'Time tunnel', question: 'When does work happen — watched as it happens, looking down time?',
  source: 'every Claude transcript under ~/.claude/projects (times and tool-call counts only) · .builder/fleet/archive.jsonl for what a fleet has left', real: `real records · this machine, the last ${WORK.days} days`,
  encoding: 'the centre is the latest moment, the outer edge the earliest · one turn = an hour, a day or a week, clockwise from the top · every arc is one unit of work — a session of yours, a headless run, or an agent sent out — in a band of its own, as long as it ran · more bands = more agents out at once · thickness = how hard it was working: tool calls a minute · grey past now = expected of a running fleet · scroll zooms time, from hours to months · live follows the clock; replay plays the stretch on screen from its start',
  time: {
    end: N, rate: 1 / 3600, speeds: [1, 60, 600, 3600, 21600, 86400], speedNames: ['real time', '1 min/s', '10 min/s', '1 h/s', '6 h/s', '1 day/s'], speed: VIEW.gear, speedMenu: true,
    start: Math.min(N, wall()), ms: (ms) => (ms - A) / HOUR, label: (h) => `${date(Math.min(h, N - 1e-6))} · ${clock(h)}${LIVE ? ' · live' : ''}`,
  },
  legend: [],
})
document.head.insertAdjacentHTML('beforeend', `<style>
  .chart { cursor: default !important; }
  .chart canvas { display: block; width: 100%; height: 100%; }
  .flat .span { display: none; }
  .views { display: flex; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); overflow: hidden; }
  .views button { all: unset; cursor: pointer; padding: 5px 12px; font-size: 12px; color: var(--dim); white-space: nowrap; }
  .views button + button { border-left: 1px solid var(--rule); }
  .views button.on { color: var(--text); background: rgba(255, 255, 255, .09); }
  .views button.live.on { color: ${C.st.running}; }
  .window { width: 92px; background: var(--panel); color: var(--text); border: 1px solid var(--rule); border-radius: 8px; padding: 5px 8px; font: inherit; font-size: 12px; }
  .window.bad { border-color: ${C.st.failed}; }
</style>`)
const group = (title, items, on = (id) => pickView(id)) => {
  const el = document.createElement('div')
  el.className = 'views'; el.title = title
  el.innerHTML = items.map((v) => `<button data-v="${v.id}" tabindex=-1>${v.name}</button>`).join('')
  el.addEventListener('click', (e) => { if (e.target.dataset?.v != null) { on(e.target.dataset.v); e.target.blur() } })
  return el
}
const groups = [group('fly: the view follows now, this far back', VIEWS.filter((v) => !v.slice)), group('a slice: one stretch of time, held still', VIEWS.filter((v) => v.slice))]
const mark = () => { for (const g of groups) for (const b of g.children) b.classList.toggle('on', b.dataset.v === VIEW.id) }
// any other length of time: typed here, it becomes a button of its own
const box = document.createElement('input')
box.className = 'window'; box.placeholder = '25h, 2w, 3mo…'; box.title = 'any length of time to look back over: hours (h), days (d), weeks (w) or months (mo)'; box.setAttribute('aria-label', 'length of time to watch')
const addButton = (v) => { if (!groups[0].querySelector(`[data-v="${v.id}"]`)) groups[0].insertAdjacentHTML('beforeend', `<button data-v="${v.id}" tabindex=-1>${v.name}</button>`) }
box.addEventListener('keydown', (e) => {
  box.classList.remove('bad')
  if (e.key !== 'Enter') return
  const h = hoursOf(box.value)
  if (!h) { box.classList.add('bad'); return }
  const v = viewFor(h)
  addButton(v); pickView(v.id); box.value = ''; box.blur()
})
if (!VIEW.slice) addButton(VIEW)

// Live or replay. Live: the hand is the clock on the wall. Anything that moves time by hand — the scrubber, play,
// a speed, space, R — is a replay; one that catches up with the clock goes back to live.
let LIVE = true, auto = false, HELD = null // HELD: the moment a replay's stretch ends at — the tunnel is held still there while the hand plays through it
const modes = document.createElement('div')
modes.className = 'views'
modes.innerHTML = `<button class=live data-m=live tabindex=-1 title="follow the clock: what is happening now">● live</button><button data-m=replay tabindex=-1 title="watch the stretch of time on screen from its start">replay ▸</button>`
const flat = pg.chart.closest('.flat'), playBtn = flat.querySelector('.scrub button')
const setLive = (on) => { LIVE = on; if (on) HELD = null; modes.firstChild.classList.toggle('on', on); modes.lastChild.classList.toggle('on', HELD != null) }
const press = (el) => { auto = true; el?.click(); auto = false } // a click of our own, not the viewer's
function replay() {
  const v = VIEW, t = wall()
  HELD = t; setLive(false)
  pg.seek(Math.max(0, v.slice ? cur.min * cur.turn - OFF : t - SPAN))
  press(flat.querySelector(`.spds button[data-g="${v.slice ? v.gear : gearFor(SPAN)}"]`))
  if (playBtn.textContent === '▶') press(playBtn)
}
modes.addEventListener('click', (e) => { const m = e.target.dataset?.m; if (m === 'live') setLive(true); if (m === 'replay') replay(); e.target.blur?.() })
flat.querySelector('.scrub').addEventListener('click', (e) => {
  if (auto || !e.target.closest('button')) return
  setLive(false)
  if (e.target.closest('.spds') && playBtn.textContent === '▶') press(playBtn) // picking a speed means play at it — never a speed chosen on a clock that stays stopped
})
flat.querySelector('.scrub input').addEventListener('input', () => { HELD = null; setLive(false) }) // scrubbing by hand flies with the hand again
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && [' ', 'r', 'R'].includes(e.key)) setLive(false) })
setLive(!store.shared) // on a grid's shared clock it shows that moment; on its own it follows the wall clock

// What an arc's colour says: the kind of work (as in the other fleet views), or the project it was done in.
const tint = group('what colour says', [{ id: 'kind', name: 'by kind' }, { id: 'project', name: 'by project' }], (id) => { COLOR = id; legend() })
const legend = () => {
  const items = COLOR === 'project' ? PRANK.slice(0, 8).map((i) => ({ c: PCOLOR[i], label: PROJECTS[i], shape: 'bar' })).concat(PRANK.length > 8 ? [{ c: '#77819a', label: `${PRANK.length - 8} more`, shape: 'bar' }] : []) : KINDS.map((k) => ({ c: k.c, label: k.name, shape: 'bar' }))
  items.push({ c: GREY, label: 'thicker = more tool calls a minute', shape: 'sq soft' }, { c: C.st.done, label: 'merged' }, { c: GREY, label: 'expected of a running fleet', shape: 'bar' }, { c: C.st.done, label: 'estimated merge', shape: 'ring' })
  flat.querySelector('.legend').innerHTML = items.map((l) => `<li><i class="${l.shape ?? ''}" style="--c:${l.c}"></i>${l.label}</li>`).join('')
  for (const b of tint.children) b.classList.toggle('on', b.dataset.v === COLOR)
}
// how long one lap of the coil is, in a flying view: chosen here (or ?lap=3h), never changed by zooming
const LAPS = [{ id: '1', name: '1 h' }, { id: '3', name: '3 h' }, { id: '6', name: '6 h' }, { id: '12', name: '12 h' }, { id: '24', name: '1 d' }, { id: '168', name: '1 w' }]
let LAP = (() => { const h = hoursOf(q.get('lap') ?? ''); return LAPS.some((l) => +l.id === h) ? h : 1 })()
const laps = group('lap: how much time one turn of the coil is, in the views that follow now', LAPS, (id) => { LAP = +id; markLap() })
const markLap = () => { for (const b of laps.children) b.classList.toggle('on', +b.dataset.v === LAP) }
const lapTag = Object.assign(document.createElement('span'), { textContent: 'lap', title: laps.title })
lapTag.style.cssText = 'font-size:11px;color:var(--dim);margin:0 -2px 0 4px'
pg.bar.prepend(...(store.shared ? [] : [modes]), groups[0], box, lapTag, laps, groups[1], tint); mark() // on a grid the shared clock decides the moment: live and replay belong to its timeline; markLap(); legend()

// A flying view looks back over SPAN hours, and SPAN is continuous: the wheel zooms it, a button sends it to its
// length, and either way the view glides there (SPANNOW follows SPAN). Zooming changes one thing only — how far
// from the centre a moment sits — and that at the same pace at every length:
//   · One lap of the coil is as long as the lap buttons say (LAP, an hour unless chosen otherwise) and zooming
//     never changes it, so no arc ever moves round: it only moves in or out.
//   · A lap that starts on a round time is a line that can be shown: midnight, noon, 6 pm, each hour. Which ones
//     are shown depends on room alone (lineOf): zooming in, lines fade in between the ones there; zooming out, the
//     in-between ones fade away. A line that is shown is never moved or swapped. Their names sit on them, in a row
//     to the left of the centre.
//   · Where laps are too thin to draw a unit's own chart, it is drawn as a plain groove instead (groove()).
const ZOOM = [3, 1680] // hours: how far the wheel goes
const MARKS = [1, 3, 6, 12, 24, 48, 96, 192, 168, 336, 672], ROOM = [24, 36] // hours between lines, each set holding the next · a set shows in full while no more than 24 of its lines fit, and is gone by 36
const unit = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => x * x * (3 - 2 * x)
const widen = (h) => 1.3 + 0.4 * unit(Math.log(h / 8) / Math.log(3)) // the longer the stretch, the more the coil widens toward the viewer
/** how strongly the lap that starts at hour n is drawn as a line when h hours are on screen, 0 to 1 — by the coarsest set it belongs to */
/** the sets of lines a lap of this many hours can show: the ones made of whole laps, each holding the next */
const marksOf = (lap) => MARKS.filter((v) => v % lap === 0 && (lap === 168 ? v % 168 === 0 : v < 168 || lap === 168)).map((v) => v / lap)
const lineOf = (n, h, lap = 1) => { const m = marksOf(lap); return unit((ROOM[1] - h / (m[m.findLastIndex((v) => n % v === 0)] * lap)) / (ROOM[1] - ROOM[0])) }
const gearFor = (h) => (h <= 8 ? 2 : h <= 48 ? 3 : h <= 400 ? 4 : 5)
let SPAN = VIEW.slice ? 6 : VIEW.back * VIEW.turn, SPANNOW = SPAN
/** the flying view of the last h hours at moment T — held still at HELD for a replay, and then spread more evenly */
const flown = (T, h) => { const B = (HELD ?? T) + (LAP === 168 ? WOFF : 0); return { turn: LAP, fly: h, max: (B + LAP) / LAP, min: (B - h) / LAP, k: HELD == null ? widen(h) : Math.min(widen(h), 0.8) } }

// Which stretch of time is on screen, in rings: { turn, max, min, k }.
function target(T, fc) {
  const v = VIEW
  if (!v.slice) return flown(T, SPANNOW)
  if (v.id === 'all') return { turn: 24, max: N / 24, min: 0, k: 0 }
  if (v.id === 'day') return { turn: 1, max: (Math.floor(T / 24) + 1) * 24, min: Math.floor(T / 24) * 24, k: 0 }
  if (v.id === 'week' || v.id === 'month') { // the calendar week (from Monday) or month that now is in, a ring per day
    const d = at(Math.min(T, N - 1e-6)), day = (x) => Math.round((x - A) / HOUR / 24)
    const a = v.id === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)) : new Date(d.getFullYear(), d.getMonth(), 1)
    const b = v.id === 'week' ? new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7) : new Date(d.getFullYear(), d.getMonth() + 1, 1)
    return { turn: 24, max: day(b), min: day(a), k: 0 }
  }
  // this fleet: the session that is running, or the last one that ran — from its first hour to the hour it is expected to end in
  const s = fc?.s ?? SESS.findLast((s) => s.a <= T) ?? SESS[0]
  if (!s) return { turn: 1, max: (Math.floor(T / 24) + 1) * 24, min: Math.floor(T / 24) * 24, k: 0 } // no fleet on record: today
  return { turn: 1, max: Math.max(Math.ceil(fc ? Math.max(fc.end, T) : s.b), Math.floor(s.a) + 2), min: Math.floor(s.a), k: 0 }
}
// A change of view glides when the rings mean the same thing before and after, and cuts when they do not.
let cur = null, from = null, glide = 1, lastReal = performance.now()
function pickView(id) {
  const was = VIEW
  VIEW = VIEWS.find((v) => v.id === id); mark()
  if (VIEW.slice) { from = cur && !cur.fly && VIEW.turn === cur.turn ? { ...cur } : null; glide = from ? 0 : 1 } // a slice glides in when its turns mean the same as what was on screen
  else { SPAN = VIEW.back * VIEW.turn; if (was.slice) SPANNOW = SPAN } // a flying view is zoomed to, through everything in between
  press(flat.querySelector(`.spds button[data-g="${VIEW.gear}"]`)) // each view opens at a speed that suits its turns
}

const cv = document.createElement('canvas'), ctx = cv.getContext('2d')
pg.chart.append(cv)
let W = 0, H = 0, CX = 0, CY = 0, RC = 0, RM = 0, sc = null, NOW = 0, FC = null, FCL = null
function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 2)
  W = pg.chart.clientWidth; H = pg.chart.clientHeight
  cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  CX = W / 2; CY = H / 2
  RM = Math.max(30, Math.hypot(W, H) / 2); RC = Math.max(16, Math.min(46, Math.min(W, H) * 0.085)) // the outer edge is at the corners: the tunnel fills the container, whatever its shape
}
new ResizeObserver(fit).observe(pg.chart); fit()

const rgba = (hex, o) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${o})`
const seen = (a, b) => (b + OFF) / cur.turn > cur.min - 1 && (a + OFF) / cur.turn < cur.max + 1
// Time winds inward as one unbroken coil: a moment's distance from the centre keeps changing as its angle does,
// so nothing — the hand, an arc being drawn — ever steps from one ring to the next at the top.
const turns = (t) => (t + OFF) / cur.turn
/** where moment t sits, a share f of the way across the coil's thickness (0 its outer line, 1 its inner) */
const point = (t, f) => { const s = turns(t), r = Math.max(sc.r(s + f), 0), th = s * TAU; return [CX + Math.sin(th) * r, CY - Math.cos(th) * r, r] }
/**
 * A stretch of time drawn along band j of nl. share(t) is how much of the band's thickness it fills at t, 0 to 1:
 * a constant for a plain arc, or the work a unit was doing, moment by moment, for a chart of its own.
 */
function strip(a, b, j, nl, color, share, step = Infinity) {
  if (!(b > a) || !seen(a, b)) return
  const L = lane(j, nl), turn = cur.turn
  a = Math.max(a, (cur.min - 1.2) * turn - OFF); b = Math.min(b, (cur.max + 0.2) * turn - OFF) // only the part that can be on screen is walked
  if (!(b > a)) return
  const n = Math.max(1, Math.ceil((b - a) / Math.min(step, turn / 180))), out = [], inn = []
  b -= Math.min((b - a) * 0.3, (1.5 / Math.max(point(b, L.mid)[2], 1) / TAU) * turn) // a hair short, so two arcs on one band stay two
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n, s = turns(t), th = s * TAU, mid = Math.max(sc.r(s + L.mid), 0.5), w = Math.min(sc.r(s + L.mid - L.half * 0.9) - sc.r(s + L.mid + L.half * 0.9), 22)
    const half = Math.max(1.2, w * share(t)) / 2, x = Math.sin(th), y = -Math.cos(th)
    out.push(CX + x * (mid + half), CY + y * (mid + half)); inn.push(CX + x * (mid - half), CY + y * (mid - half))
  }
  ctx.fillStyle = color; ctx.beginPath()
  for (let i = 0; i <= n; i++) ctx.lineTo(out[i * 2], out[i * 2 + 1])
  for (let i = n; i >= 0; i--) ctx.lineTo(inn[i * 2], inn[i * 2 + 1])
  ctx.closePath(); ctx.fill()
}
const arc = (a, b, j, nl, color, k = 1) => strip(a, b, j, nl, color, () => k)
/** a unit drawn as thick, moment by moment, as the work it was doing: the tool calls a minute it was making, against the busiest any unit gets */
let ACC = null
const ARCS = new Map()
function flushArcs() {
  const base = ctx.globalAlpha
  for (const { color, lw, alpha, at } of ARCS.values()) {
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha; ctx.beginPath()
    for (let i = 0; i < at.length; i += 3) { ctx.moveTo(CX + Math.cos(at[i + 1]) * at[i], CY + Math.sin(at[i + 1]) * at[i]); ctx.arc(CX, CY, at[i], at[i + 1], at[i + 2]) }
    ctx.stroke()
  }
  ARCS.clear(); ctx.globalAlpha = base
}
const RGB = new Map(), rgbOf = (c) => { let v = RGB.get(c); if (!v) { v = c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/[\d.]+/g).slice(0, 3).map(Number); RGB.set(c, v) } return v }
/** add a unit to the profile across the radius, if it is one that shows as a ring: 0 = it is not, 1 = its ring is in and its chart is still to draw, 2 = all done */
function soak(u, T) {
  const b = Math.min(u.b, T), sa = turns(u.a), sb = turns(b)
  if (sb - sa < 1) return 0
  const sm = (sa + sb) / 2, q = unit((sc.r(sm) - sc.r(sm + 1) - 5) / 3)
  if (q >= 1) return 0
  const L = lane(u.band, u.nb), wt = (1 - q) * Math.max(0.45, Math.min(1, L.half * 2)), [cr, cg, cb] = rgbOf(colorOf(u))
  let ra = sc.r(sa + L.mid), rb = sc.r(sb + L.mid)
  if (ra - rb < 1.2) { const m = (ra + rb) / 2; ra = m + 0.6; rb = m - 0.6 }
  const n = ACC.length / 4
  for (let i = Math.max(0, Math.floor(rb)), e = Math.min(n - 1, Math.floor(ra)); i <= e; i++) {
    const w = wt * Math.max(0, Math.min(ra, i + 1) - Math.max(rb, i)), k = i * 4
    ACC[k] = ACC[k] * (1 - w) + cr * w; ACC[k + 1] = ACC[k + 1] * (1 - w) + cg * w; ACC[k + 2] = ACC[k + 2] * (1 - w) + cb * w; ACC[k + 3] += w * (1 - ACC[k + 3])
  }
  return q > 0 ? 1 : 2
}
function ribbon(u, T, j, nl, ringed = false) {
  const b = Math.min(u.b, T), sm = turns((u.a + b) / 2), q = unit((sc.r(sm) - sc.r(sm + 1) - 5) / 3), base = ctx.globalAlpha // q: is a lap thick enough here to draw a chart in
  if (q < 1 && !ringed) { ctx.globalAlpha = base * (1 - q); groove(u.a, b, j, nl, colorOf(u)) }
  if (q > 0) {
    const step = Math.max(BIN, cur.turn / 240), win = Math.max(step, 2 / 60)
    ctx.globalAlpha = base * q
    strip(u.a, b, j, nl, colorOf(u), (t) => 0.1 + 0.9 * Math.min(1, rate(u, t, win) / PEAK) ** 0.7, step)
  }
  ctx.globalAlpha = base
}
/** a unit where laps are only a few pixels thick: a plain arc, or — once it runs for a lap or more — the ring it fills */
function groove(a, b, j, nl, color) {
  if (!(b > a) || !seen(a, b)) return
  const L = lane(j, nl), sa = turns(a), sb = turns(b), ra = sc.r(sa + L.mid), rb = sc.r(sb + L.mid), r = Math.max((ra + rb) / 2, 0.5)
  if (ra < RC * 0.8 || rb > RM + 2) return
  const base = ctx.globalAlpha, laps = sb - sa
  ctx.strokeStyle = color; ctx.beginPath()
  if (laps >= 1) { ctx.globalAlpha = base * Math.max(0.45, Math.min(1, L.half * 2)); ctx.lineWidth = Math.max(1.2, ra - rb); ctx.arc(CX, CY, r, 0, TAU) }
  else {
    // short arcs come by the thousand: they are gathered by colour, width and strength, and each lot is stroked once (flushArcs)
    const lw = Math.round(Math.max(1.2, (sc.r(sa) - sc.r(sa + 1)) * L.half * 1.2) * 2) / 2, key = `${color}|${lw}|${Math.round(base * 10)}`
    let lot = ARCS.get(key)
    if (!lot) ARCS.set(key, (lot = { color, lw, alpha: Math.round(base * 10) / 10, at: [] }))
    lot.at.push(r, sa * TAU - TAU / 4, Math.max(sb, sa + 1.5 / (TAU * r)) * TAU - TAU / 4)
    ctx.globalAlpha = base
    return
  }
  ctx.stroke(); ctx.globalAlpha = base
}
const text = (s, x, y, color, font = '11px ui-sans-serif, system-ui, sans-serif') => { ctx.font = font; ctx.fillStyle = color; ctx.fillText(s, x, y) }
/** a label that sits over the drawing: on a small rounded plate, so it reads against whatever passes under it */
const PLATE = 5
const pill = (s, x, y, color) => {
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
  const w = ctx.measureText(s).width
  ctx.fillStyle = 'rgba(24,30,43,.92)'; ctx.beginPath(); ctx.roundRect(x - w / 2 - PLATE, y - 8.5, w + PLATE * 2, 17, 6); ctx.fill()
  ctx.fillStyle = color; ctx.fillText(s, x, y + 0.5)
}

function draw(T) {
  const real = Math.min((performance.now() - lastReal) / 1000, 0.1); lastReal = performance.now()
  NOW = T; FC = ahead(T); FCL = FC && aheadLanes(T, FC.list.length)
  ctx.clearRect(0, 0, W, H)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineCap = 'butt'
  if (VIEW.slice) {
    const tg = target(T, FC)
    glide = Math.min(1, glide + real / 0.45)
    if (from && glide < 1 && from.turn === tg.turn) { const e = smooth(glide); cur = { turn: tg.turn, max: from.max + (tg.max - from.max) * e, min: from.min + (tg.min - from.min) * e, k: from.k + (tg.k - from.k) * e } }
    else if (cur && !cur.fly && cur.turn === tg.turn && glide >= 1) { const e = 1 - Math.exp(-real * 9); cur = { turn: tg.turn, max: cur.max + (tg.max - cur.max) * e, min: cur.min + (tg.min - cur.min) * e, k: tg.k } } // a slice that grows by an hour eases out to it
    else cur = tg
    paint(T, 1)
  } else {
    // the zoom eases toward where it was sent, evenly in the sense that matters: each step the same share longer or shorter
    SPANNOW = Math.abs(Math.log(SPAN / SPANNOW)) < 1e-4 ? SPAN : SPANNOW * Math.exp(Math.log(SPAN / SPANNOW) * (1 - Math.exp(-real * 7)))
    cur = flown(T, SPANNOW); paint(T, 1)
  }
  // the centre: the moment it is
  const big = RC >= 34
  text(date(Math.min(T, N - 1e-6)), CX, CY - (big ? 7 : 5), C.text, `600 ${big ? 13 : 10}px ui-sans-serif, system-ui, sans-serif`)
  text(ampm(T), CX, CY + (big ? 9 : 6), C.dim, `${big ? 11.5 : 9}px ui-sans-serif, system-ui, sans-serif`)
}
/** now: a hand at angle th across the turn that is being built — p hours of time deep — with its trail and the circle on its outer end */
function hand(T, th, p, rho) {
  const hx = Math.sin(th), hy = -Math.cos(th), r1 = Math.max(RC, rho(T + p)), r2 = Math.min(RM, rho(T))
  // behind it a trail that fades out: the same angle all the way across, so it is short near the centre and long near the edge
  const TRAIL = 0.42, h0 = th - TAU / 4, fade = ctx.createConicGradient(h0 - TRAIL, CX, CY)
  fade.addColorStop(0, 'rgba(232,236,242,0)'); fade.addColorStop(TRAIL / TAU, 'rgba(232,236,242,.2)'); fade.addColorStop(Math.min(1, TRAIL / TAU + 1e-4), 'rgba(232,236,242,0)')
  ctx.fillStyle = fade
  // its edges are the coil's own lines — the one the hand's end is drawing, and the turn inside it — not circles
  const back = (i) => (TRAIL * (24 - i)) / 24
  ctx.beginPath()
  for (let i = 0; i <= 24; i++) { const d = back(i), r = Math.min(RM, rho(T - (p * d) / TAU)); ctx.lineTo(CX + Math.sin(th - d) * r, CY - Math.cos(th - d) * r) }
  for (let i = 24; i >= 0; i--) { const d = back(i), r = Math.max(RC, rho(T + p - (p * d) / TAU)); ctx.lineTo(CX + Math.sin(th - d) * r, CY - Math.cos(th - d) * r) }
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = 'rgba(232,236,242,.22)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(CX + hx * RC, CY + hy * RC); ctx.lineTo(CX + hx * r1, CY + hy * r1); ctx.stroke()
  ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(CX + hx * r1, CY + hy * r1); ctx.lineTo(CX + hx * r2, CY + hy * r2); ctx.stroke()
  ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.arc(CX + hx * r2, CY + hy * r2, 3.5, 0, TAU); ctx.fill() // the hand's outer end
}
/** the whole picture for the view in `cur`, at a strength of alpha */
function paint(T, alpha) {
  sc = scale(cur, RC, RM); OFF = cur.turn === 168 ? WOFF : 0
  const turn = cur.turn, sNow = (T + OFF) / turn, n0 = Math.floor(sNow), thNow = (sNow - n0) * TAU, small = Math.min(W, H) < 220
  ctx.globalAlpha = alpha

  ctx.save()
  ctx.beginPath(); ctx.arc(CX, CY, RM, 0, TAU); ctx.arc(CX, CY, RC, 0, TAU, true); ctx.clip()

  // the coil's own line: one turn for each hour, day or week — drawn firmly as far as now, faintly past it,
  // and fading in as it leaves the centre
  ctx.lineWidth = 1
  for (let s = Math.max(Math.floor((cur.min - 1) * 8) / 8, sNow - (cur.fly ? 2400 : 400)), e = cur.max + 0.2; s < e; s += 1 / 8) {
    const w = cur.fly ? lineOf(Math.floor(s + 1e-9), cur.fly, turn) : 1 // in a flying view only the laps there is room for are lines
    if (w < 0.02) { s = Math.floor(s + 1e-9) + 7 / 8; continue }
    const r = sc.r(s + 1 / 16)
    if (r < RC * 0.8 || sc.r(s + 1 / 8) > RM + 1) continue
    ctx.beginPath()
    for (let i = 0; i <= 12; i++) { const x = s + i / 96, q = Math.max(sc.r(x), 0); ctx.lineTo(CX + Math.sin(x * TAU) * q, CY - Math.cos(x * TAU) * q) }
    const past = Math.max(0, Math.min(1, (sNow - s) * 8))
    ctx.strokeStyle = `rgba(232,236,242,${(0.1 + 0.2 * past) * Math.max(0, Math.min(1, (r - RC) / (RC * 0.7))) * w})`; ctx.stroke()
  }

  // the record, up to now
  // Where laps are thin, a unit that runs for a lap or more is a whole ring. There can be thousands, so they are
  // not drawn one by one: each is added to a profile across the radius (soak), which is then laid down in one go.
  const later = [], lit = HOVER && HOVER.a < T && seen(HOVER.a, HOVER.b) ? HOVER : null // the band under the pointer: drawn last, at full strength, over the rest dimmed
  if (lit) ctx.globalAlpha = alpha * 0.28
  if (cur.fly) { const n = (Math.ceil(RM) + 2) * 4; if (!ACC || ACC.length !== n) ACC = new Float32Array(n); else ACC.fill(0) }
  for (const u of UNITS) {
    if (u.a >= T) break
    if (!seen(u.a, u.b) || u === lit) continue
    const done = cur.fly ? soak(u, T) : 0
    if (done < 2) later.push(u, done)
  }
  if (cur.fly) {
    const n = ACC.length / 4, g = ctx.createRadialGradient(CX, CY, 0, CX, CY, n)
    let on = false
    for (let i = 0; i < n; i++) {
      const a = ACC[i * 4 + 3]
      if (a < 0.004) { if (on) g.addColorStop((i + 0.5) / n, 'rgba(232,236,242,0)'); on = false; continue }
      if (!on && i) g.addColorStop((i - 0.5) / n, 'rgba(232,236,242,0)')
      on = true
      g.addColorStop((i + 0.5) / n, `rgba(${Math.round(ACC[i * 4] / a)},${Math.round(ACC[i * 4 + 1] / a)},${Math.round(ACC[i * 4 + 2] / a)},${Math.min(1, a).toFixed(3)})`)
    }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(CX, CY, RM, 0, TAU); ctx.fill()
  }
  for (let i = 0; i < later.length; i += 2) ribbon(later[i], T, later[i].band, later[i].nb, later[i + 1] === 1)
  flushArcs()
  if (lit) { ctx.globalAlpha = alpha; ribbon(lit, T, lit.band, lit.nb); flushArcs() }
  // what is still expected of the running fleet: thinner and grey, the build one piece per task once that is known
  if (FC) FC.list.forEach(({ p }, fi) => {
    for (const g of p.segs) {
      const a = Math.max(g.a, T), n = g.label === 'build' && g.tasks > 0 ? Math.min(Math.ceil(g.tasks), 40) : 1, len = (g.b - a) / n
      for (let i = 0; i < n; i++) arc(a + i * len + (i ? len * 0.06 : 0), a + (i + 1) * len - (i < n - 1 ? len * 0.06 : 0), FCL.j + fi, FCL.nl, rgba(GREY, g.cur ? 0.42 : 0.3), 0.6)
    }
    if (p.after) arc(p.after[0], p.after[1], FCL.j + fi, FCL.nl, rgba(GREY, 0.16), 0.6)
  })
  // merges, on the coil's outer line: the ones that happened, and the ones expected
  const dot = (t, fill) => {
    if (!seen(t, t)) return
    const [x, y] = point(t, 0.07), rad = Math.max(2.5, Math.min(5, (sc.r(turns(t)) - sc.r(turns(t) + 1)) * 0.14))
    ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU)
    if (fill) { ctx.fillStyle = C.st.done; ctx.fill(); ctx.strokeStyle = BG; ctx.lineWidth = 1.5; ctx.stroke() } else { ctx.fillStyle = BG; ctx.fill(); ctx.strokeStyle = C.st.done; ctx.lineWidth = 1.5; ctx.stroke() }
  }
  for (const s of SESS) if (s.a < T && seen(s.a, s.b)) for (const f of s.feats) if (f.b <= T && f.b >= 0) dot(f.b, true)
  if (FC) for (const { p } of FC.list) dot(p.end, false)

  hand(T, thNow, turn, (t) => sc.r((t + OFF) / turn)) // it sweeps round without a step: the coil carries it inward as it goes

  // the name of each line, in a row to the left of the centre, as far as they fit
  const names = !small
  if (names) { // one band behind the whole row, so the names read against whatever passes under them
    const x1 = CX - RC - 6, band = ctx.createLinearGradient(x1 - 28, 0, x1, 0)
    band.addColorStop(0, rgba(BG, 0.5)); band.addColorStop(1, rgba(BG, 0)) // the page's own background at half strength; it lets go before the centre
    ctx.fillStyle = rgba(BG, 0.5); ctx.fillRect(0, CY - 10, x1 - 28, 20)
    ctx.fillStyle = band; ctx.fillRect(x1 - 28, CY - 10, 28, 20)
  }
  if (names && cur.fly) {
    // on the line itself, where it crosses that row; the lines of a coarser set are placed first, so they keep their names
    const took = [], lo = Math.max(Math.floor(cur.min), Math.ceil(cur.max) - 2400)
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const sets = marksOf(turn)
    for (let lv = sets.length - 1; lv >= 0; lv--) for (let n = Math.ceil(cur.max / sets[lv]) * sets[lv]; n >= lo; n -= sets[lv]) {
      if (lv < sets.length - 1 && n % sets[lv + 1] === 0) continue
      const w = lineOf(n, cur.fly, turn), r = sc.r(n + 0.75)
      if (w < 0.05) break
      if (r < RC + 14 || r > RM) continue
      const name = at(n * turn - OFF).getHours() === 0 ? date(n * turn - OFF) : ampm(n * turn - OFF, false), half = ctx.measureText(name).width / 2 + PLATE, x = CX - r
      if (x - half < 44 || took.some(([a, b]) => x + half + 5 > a && x - half - 5 < b)) continue
      took.push([x - half, x + half])
      ctx.globalAlpha = alpha * w; text(name, x, CY + 0.5, C.dim)
    }
    ctx.globalAlpha = alpha
  } else if (names) {
    let edge = CX - RC - 2
    for (let n = Math.ceil(cur.max); n >= Math.floor(cur.min); n--) {
      const ri = Math.max(sc.r(n + 1.75), RC), ro = Math.min(sc.r(n + 0.75), RM) // where turn n crosses that row
      if (ro - ri < 6) continue
      const h = n * turn - OFF, name = turn < 24 ? (at(h).getHours() === 0 ? date(h) : ampm(h, false)) : date(h)
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
      const w = ctx.measureText(name).width, x = CX - (ri + ro) / 2
      if (x + w / 2 + PLATE > edge - 3 || x - w / 2 < 50 || ro - ri < w + PLATE * 2 + 4) continue
      text(name, x, CY + 0.5, n === n0 ? C.text : C.dim); edge = x - w / 2 - PLATE
    }
  }
  ctx.restore()

  // the clock face, along the container's edge
  if (names) {
    const marks = turn === 168 ? 7 : turn === 24 ? 24 : turn === 6 ? 6 : 12, every = turn === 168 || turn === 6 ? 1 : turn === 3 ? 4 : turn === 24 && Math.min(W, H) <= 440 ? 6 : 3 // a 12 h turn is a clock face; 6 h and 3 h turns count hours on from the ring's start
    for (let i = 0; i < marks; i++) {
      const th = (i / marks) * TAU, sx = Math.sin(th), cy = -Math.cos(th), big = i % every === 0
      const d = Math.min(Math.abs(sx) > 1e-9 ? W / 2 / Math.abs(sx) : Infinity, Math.abs(cy) > 1e-9 ? H / 2 / Math.abs(cy) : Infinity) // how far the edge is in this direction
      ctx.strokeStyle = `rgba(232,236,242,${big ? 0.55 : 0.25})`; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(CX + sx * d, CY + cy * d); ctx.lineTo(CX + sx * (d - (big ? 6 : 4)), CY + cy * (d - (big ? 6 : 4))); ctx.stroke()
      if (!big) continue
      const name = turn === 1 ? ':' + String(i * 5).padStart(2, '0') : turn === 24 ? String(i).padStart(2, '0') + ':00' : turn === 168 ? WEEKDAY[i] : turn === 12 ? String(i || 12) : `+${turn === 6 ? i : i / 4} h`
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
      const w = ctx.measureText(name).width, x = CX + sx * (d - 9 - (w / 2) * Math.abs(sx) - 7 * Math.abs(cy)), y = CY + cy * (d - 9 - (w / 2) * Math.abs(sx) - 7 * Math.abs(cy))
      pill(name, Math.max(w / 2 + PLATE + 3, Math.min(W - w / 2 - PLATE - 3, x)), Math.max(12, Math.min(H - 12, y)), C.dim)
    }
  }

  ctx.globalAlpha = 1
}

// The wheel zooms time: in toward the last few hours, out toward a month and more, through every length in between.
cv.addEventListener('wheel', (e) => {
  e.preventDefault()
  if (VIEW.slice) { VIEW = { ...fly(SPAN), id: 'zoom' }; SPANNOW = SPAN } // from a slice, the wheel goes back to flying
  SPAN = Math.max(ZOOM[0], Math.min(ZOOM[1], SPAN * Math.exp((e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0016)))
  VIEW = VIEWS.find((v) => !v.slice && Math.abs(Math.log((v.back * v.turn) / SPAN)) < 0.03) ?? { ...fly(SPAN), id: 'zoom' } // a button lights when the zoom lands on its length
  mark()
}, { passive: false })

// Hover: the point is read back as a moment and a lane, and whatever was running there is named.
let pointer = null, HOVER = null // HOVER: the unit under the pointer, lit while the rest dim
pg.tip = (e) => {
  pointer = e; HOVER = null
  if (!e || !sc) return null
  const box = cv.getBoundingClientRect(), dx = e.clientX - box.left - CX, dy = e.clientY - box.top - CY, rad = Math.hypot(dx, dy)
  if (rad <= RC || rad >= RM) return null
  const u = under((Math.atan2(dx, -dy) + TAU) % TAU, rad, sc, cur.turn), t = u.t - OFF
  const inLane = (j, nl) => { const L = lane(j, nl); return Math.abs(u.f - L.mid) <= Math.max(L.half, 3 / Math.max(sc.r(u.n) - sc.r(u.n + 1), 1)) }
  if (t > NOW) {
    for (const [fi, { f, p }] of (FC?.list ?? []).entries()) {
      if (!inLane(FCL.j + fi, FCL.nl)) continue
      const g = p.segs.find((g) => t >= g.a && t < g.b)
      if (g) return card(f.name, `expected · ${g.label}`, [['from', `${date(Math.max(g.a, NOW))} · ${clock(Math.max(g.a, NOW))}`], ['about', dur(g.b - Math.max(g.a, NOW))], ['tasks left', g.tasks ?? ''], ['merge expected', `${date(p.end)} · ${clock(p.end)}`]], g.label === 'build' && g.tasks == null ? 'No plan yet, so the build is as long as builds usually are.' : 'An estimate from features that landed earlier.')
      if (p.after && t >= p.after[0] && t < p.after[1]) return card(f.name, 'expected · sign-off, fixes and the merge', [['about', dur(p.after[1] - p.after[0])], ['merge expected', `${date(p.end)} · ${clock(p.end)}`]], 'Fix rounds and repeat walks cannot be known ahead; only how long this stretch usually takes.')
    }
    return null
  }
  let hit = null
  for (const x of UNITS) { if (x.a > t) break; if (t < x.b && inLane(x.band, x.nb)) { hit = x; break } }
  if (!hit) return null
  HOVER = hit
  const end = Math.min(hit.b, NOW), r = rate(hit, t, 2 / 60), kind = KINDS.find((k) => k.id === hit.kind).name
  return card(PROJECTS[hit.p], hit.k === 'agent' ? `${kind === 'other agent' ? 'agent' : kind + ' agent'}` : kind, [['what', hit.what], ['feature', hit.feature], ['when', `${date(hit.a)} · ${clock(hit.a)} → ${clock(end)}`], ['ran', dur(end - hit.a)], ['model', hit.model], ['tool calls', hit.n], ['here', `${r >= 10 ? Math.round(r) : r.toFixed(1)} calls a minute`]], hit.b > NOW ? 'Still working at this moment.' : '')
}

// While the view is live the server is asked again every half minute: it re-reads only the transcripts that have grown.
let asked = performance.now(), asking = false
async function refresh() {
  if (asking || document.hidden) return
  asking = true
  const w = await get('./live/work.json')
  if (w && w.exported !== exported) take(w)
  asking = false; asked = performance.now()
}
// the first answer is whatever was on disk; asking sets the server reading, so the second, a few seconds on, is current
refresh().then(() => setTimeout(refresh, 4000))

let shown = ''
pg.onFrame((t) => {
  const now = wall()
  if (now >= N) return location.reload() // past midnight: the axis starts again from the new day
  if (!LIVE && t >= now) setLive(true) // a replay that has caught up with the clock
  const T = LIVE ? now : t
  if (LIVE) {
    pg.seek(T); if (performance.now() - asked > 30000) refresh()
    // Live is never paused. The page's own clock stops itself when a step carries it past the end of the day — a fast
    // speed does that in one frame late in the evening — and left stopped, the next speed picked would do nothing.
    if (playBtn.textContent === '▶') press(playBtn)
  }
  for (const u of UNITS) if (u.open && u.b <= now) u.b = now + 1 / 3600 // work that was still going when last read is taken to be going still
  draw(T)
  const out = []
  for (const u of UNITS) { if (u.a > T) break; if (u.b > T) out.push(u) }
  const names = [...new Set(out.map((u) => PROJECTS[u.p]))], kinds = [...new Set(out.map((u) => KINDS.find((k) => k.id === u.kind).name))]
  const rows = [
    ['agents working', out.length || 'none', out.length ? C.st.running : undefined],
    ['in', names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') : '—'],
    ['doing', kinds.slice(0, 4).join(', ') || '—'],
    ['fleet expected done', FC ? `${date(FC.end)} · ${clock(FC.end)}` : '—'],
    ['one turn', cur.turn === 1 ? 'an hour' : cur.turn === 24 ? 'a day' : cur.turn === 168 ? 'a week' : cur.turn + ' hours'],
  ], key = JSON.stringify(rows)
  if (key !== shown) { shown = key; pg.stats(rows) }
  if (pointer) pg.retip()
})
