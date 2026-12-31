// A timeline: a strip of time that says what moment every view on the dashboard is showing, and moves it.
//
// Every view on a dashboard reads one clock (lib/store.js). This is that clock's face and its handle:
//   · the strip is a window of time (?span=12h) that ends at now, unless it is moved back (?zoom=on: the wheel zooms
//     it round the pointer; sideways, or with shift, moves it — and so does a drag)
//   · in it, every agent run in its project's colour, and a green line wherever a feature merged
//   · the playhead is the moment on show. Drag it, or click the strip, to go to another (?head=drag|show|hide); ?follow=on: when it
//     runs off the strip, the strip goes with it
//
// Several timelines work together. Each one's window is in the store (store.timelines, lib/timelines.js), so a longer
// one draws the windows of the shorter ones (?hide=<ids> leaves some out), and a window dragged there, or taken by its edge,
// moves or zooms that timeline (?grab=on); a click beside it brings it there. The one under the pointer is lit wherever it is drawn.
//
// The controls sit in a row of their own, as on a film player (?controls=below|above|none): back 30 min, play/pause, forward 30
// min (?skip=), from task to task (?steps=), replay speeds (?speeds=), the playhead's time, now, and live. As a panel it
// fills the panel; on its own page it is shown at three heights at once, with a long one under them, all on one clock.
import { C } from '../lib/kit.js'
import { page } from '../lib/flat.js'
import { store } from '../lib/store.js'
import { data } from '../lib/api.js'
import { projectColors } from '../lib/projects.js'
import { place } from '../lib/forecast.js'
import { GEAR, RESET } from '../lib/titlebar.js'
import { timelineOf, settingsOf, shownOn, zoomed, ticks, spanName, nameOf } from '../lib/timelines.js'

const [DATA, ACT, WORK] = await Promise.all([data.fleet(), data.activity(), data.work()])
if (!DATA?.sessions.length) throw new Error('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
const q = new URLSearchParams(settingsOf(Object.fromEntries(new URLSearchParams(location.search)))), runOf = (d) => (d.sessions[d.default] ? d.default : d.sessions.length - 1)
let SES = DATA.sessions[runOf(DATA)] // the fleet run the records say is the one to look at
const MIN = 60000, DAY = 24 * 60 * MIN
const PAD = (SES.b - SES.a) * 0.02, A = SES.a - PAD, B = SES.b + PAD, SPAN = B - A // a little room either side of the run

// how many agents were working in each minute of the run
// How many agents were working in each minute — every agent on the machine (work.json); the fleet session's own agents
// alone if that file is not there.
// All of it is worked out again as the records change: a dashboard is left open for days.
let RUNS, M0, BINS, BUSY, MERGES, UNITS, PCOL
const packs = new Map()
function take(fleet, act, work) {
  SES = fleet.sessions[runOf(fleet)]
  RUNS = (work?.units ?? []).filter((u) => u.n > 0 || u.b - u.a >= 120000)
  const who = RUNS.length ? RUNS : act?.sessions?.[runOf(fleet)] ?? []
  let a = A, b = B
  for (const u of who) { a = Math.min(a, u.a); b = Math.max(b, u.b) }
  M0 = Math.floor(a / MIN); BINS = Math.ceil(b / MIN) - M0 + 1; BUSY = new Float32Array(BINS)
  for (const g of who) for (let i = Math.floor(g.a / MIN) - M0, e = Math.floor(g.b / MIN) - M0; i <= e; i++) BUSY[i]++
  MERGES = fleet.sessions.flatMap((x) => x.features.filter((f) => !f.open).map((f) => f.b)) // a feature still in flight has not merged
  UNITS = RUNS.map((u) => ({ a: u.a, b: Math.max(u.b, u.a + 30000), p: u.p })).sort((p, n) => p.a - n.a); PCOL = projectColors(work).color
  packs.clear()
}
take(DATA, ACT, WORK)
const busyAt = (ms) => BUSY[Math.floor(ms / MIN) - M0] ?? 0

// on its own page nothing has set the clock yet: it opens part-way into the run, at real-time pace, as the grid does
if (!store.shared) store.setTime(Math.round(SES.a + (SES.b - SES.a) * 0.45), 1)

const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const hm = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// On a dashboard, a timeline with no title bar over it has its row of controls for one: the settings button of the
// panel sits at the far right of that row (the cell hands it over: frame.settings — lib/gridview.js).
const OPEN = (() => { try { return window.frameElement?.settings ?? null } catch { return null } })()
const FRAME = (() => { try { return window.frameElement ?? null } catch { return null } })(), SHOWN = !!FRAME?.preview // a preview reads the page's state and changes none of it
const BARRED = !!FRAME?.titlebar, RESETS = 'reset this timeline: live, at the zoom it is set to' // under a title bar the reset button is up there, left of the settings button
const CTL = 32 // px: the controls' row, as tall as a panel's title bar (lib/titlebar.js); the strip takes the rest of the height
const CONTROLS = ['above', 'none'].includes(q.get('controls')) ? q.get('controls') : 'below', ABOVE = CONTROLS === 'above'
const HEAD = ['show', 'hide'].includes(q.get('head')) ? q.get('head') : 'drag', on = (key) => q.get(key) !== 'off'
const ZOOM = on('zoom'), FOLLOW = on('follow'), GRAB = on('grab'), STEPS = on('steps'), PACES = on('speeds'), DRAW = q.get('draw') === 'busy' ? 'busy' : 'runs', TICKS = on('merges')
const HIDDEN = (q.get('hide') ?? '').split(',').filter(Boolean)
// which of the page's timelines this is. The page that lays the panels out has told the store of them all; a preview is one of its own
const ME = FRAME?.panel ?? 'timeline', PARAMS = Object.fromEntries(['span', 'zoom'].filter((k) => q.has(k)).map((k) => [k, q.get(k)])), LONG = 'timeline-long'
const COPY = SHOWN || !FRAME?.panel ? timelineOf(ME, { title: FRAME?.panelTitle, params: PARAMS }) : null
if (!SHOWN && !store.timeline(ME)) store.setTimelines([...store.timelines, timelineOf(ME, { params: PARAMS }), ...(q.has('widget') ? [] : [timelineOf(LONG, { params: { span: '30d' } })])])
const timeline = (id) => (SHOWN ? COPY : store.timeline(id) ?? COPY ?? timelineOf(id, { params: PARAMS }))
/** something of the page to do when the store's state moves, for as long as this view is there */
const whenever = (fn) => { const off = store.mobx.autorun(fn); addEventListener('pagehide', off) }
const SPEEDS = [1, 10, 60, 300] // replay speeds, × real time: offered only while the playhead is behind now
const SKIP = Math.max(1, +q.get('skip') || 30) // ?skip=30: minutes the skip buttons jump
const pg = page({
  n: '18', title: 'Master timeline', question: 'What moment is every view showing — and where in the run is that?',
  source: 'lib/store.js (the shared clock) · .builder/fleet/archive.json · agent transcripts', real: 'real records',
  encoding: 'a strip of time that ends at now, its right edge: every agent run a rectangle in its project’s colour, in rows that keep apart what ran together · green line = a merge · the playhead rests at now: drag it to move every view · a long strip shows the windows of the shorter ones: drag one to move it',
  time: { end: SPAN / MIN, rate: 1 / 60, ms: (ms) => (ms - A) / MIN, label: (m) => `${day(A + m * MIN)} · ${hm(A + m * MIN)}` },
  legend: [{ c: '#6aabf1', label: 'an agent run, in its project’s colour', shape: 'bar' }, { c: C.st.done, label: 'merged', shape: 'bar' }, { c: '#e8ecf2', label: 'the moment on show', shape: 'bar' }],
})
document.head.insertAdjacentHTML('beforeend', `<style>
  .flat > .scrub, .flat > .span { display: none; } /* this page is the scrubber */
  .chart { cursor: default !important; display: flex; flex-direction: column; justify-content: center; gap: 26px; padding: 0 24px; }
  .widget .chart { padding: 0; gap: 0; justify-content: stretch; }
  .tl-cap { font-size: 11px; color: var(--dim); margin: 0 0 6px; }
  .tl { display: flex; flex-direction: column; font-size: 11px; line-height: 1; user-select: none; -webkit-user-select: none; }
  .tl.above { flex-direction: column-reverse; } /* ?controls=above */
  .widget .tl { flex: 1 1 0; min-height: 0; }
  /* the controls: a row of their own, as on a film player — transport, timecode, live */
  .tl .ctl { flex: none; height: ${CTL}px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; padding: 0 ${BARRED ? 12 : 0}px 0 0; box-sizing: border-box; font-size: 12px; line-height: 16px; }
  .tl button { all: unset; cursor: pointer; color: var(--dim); display: grid; place-content: center; white-space: nowrap; }
  .tl button:hover { color: var(--text); }
  .tl .mid { display: flex; align-items: center; gap: 6px; }
  .tl .side { display: flex; align-items: center; align-self: stretch; gap: 8px; min-width: 0; overflow: hidden; white-space: nowrap; color: var(--dim); font-variant-numeric: tabular-nums; }
  .tl .speeds { display: flex; margin-right: auto; height: 24px; box-sizing: border-box; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); overflow: hidden; }
  .tl .speeds.off { visibility: hidden; }
  .tl .speeds button { padding: 0 9px; }
  .tl .speeds button + button { border-left: 1px solid var(--rule); }
  .tl .speeds button.on { color: var(--text); background: rgba(255, 255, 255, .09); }
  .tl .side.right { justify-content: flex-end; }
  .tl .mid > button.prev, .tl .mid > button.next { width: 32px; height: 32px; }
  .tl .mid > button { width: 28px; height: 28px; border-radius: 6px; }
  .tl .mid > button:hover { background: rgba(255, 255, 255, .07); }
  .tl .ctl svg.jump { width: 22px; height: 22px; }
  .tl .ctl svg.step { width: 16px; height: 16px; }
  .tl .ctl svg { width: 14px; height: 14px; fill: currentColor; display: block; }
  .tl .play { color: var(--text); }
  .tl .code b { font-weight: 500; color: var(--text); }
  /* Live, as a title bar's cell is (Figma · Builder · "Live"): the full height of the row, flush with its left edge,
     8px in, a dot and the word. Off: white, half there. Under the pointer: the live blue at 70% on a 5% wash. On — the
     playhead is at now — the live blue on a 10% wash. */
  .tl .live { flex: none; align-self: stretch; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 8px; font-weight: 600; color: rgba(255, 255, 255, .55); }
  .tl .live[hidden] { display: none; }
  .tl .live[hidden] + .code { padding-left: 8px; }
  .tl .live i { width: 8px; height: 8px; border-radius: 50%; background: rgba(255, 255, 255, .5); }
  .tl .live:hover { color: rgba(129, 201, 250, .7); background: rgba(129, 201, 250, .05); }
  .tl .live:hover i { background: rgba(129, 201, 250, .7); }
  .tl .live.on, .tl .live.on:hover { color: #81c9fa; background: rgba(129, 201, 250, .1); }
  .tl .live.on i, .tl .live.on:hover i { background: #81c9fa; }
  .tl .cog { flex: none; align-self: stretch; width: ${CTL}px; margin-left: 4px; border-left: 1px solid #333945; color: #8d97a8; }
  .tl .cog:hover { color: #e8ecf2; background: rgba(255, 255, 255, .06); }
  .tl .cog + .cog { margin-left: -8px; }
  .tl .cog.len { width: auto; padding: 0 8px; } .tl .cog.len:disabled { pointer-events: none; } .tl .cog.len.zoomed { color: #81c9fa; }
  .tl .cog svg { width: 15px; height: 15px; fill: none; }
  .tl .track { flex: 1 1 0; min-height: 0; position: relative; cursor: ew-resize; touch-action: none; }
  /* how long the strip is, said in its corner when it has neither a title bar nor controls to say it in */
  .tl .long { position: absolute; top: 0; right: 0; display: flex; align-items: stretch; height: 18px; background: rgba(6, 8, 12, .82); color: #a9b2c1; font-size: 10px; line-height: 18px; white-space: nowrap; }
  .tl .long[hidden] { display: none; }
  .tl .long button { padding: 0 6px; color: inherit; } .tl .long button:hover { color: #fff; background: rgba(255, 255, 255, .1); }
  .tl .long .len { pointer-events: none; } .tl .long.zoomed .len { pointer-events: auto; color: #81c9fa; }
  .tl .long .set, .tl .long .back { display: none; } .tl .track:hover .long .set, .tl .track:hover .long .back { display: grid; place-content: center; } .tl .long svg { width: 12px; height: 12px; }
  .flat .tl .track canvas { cursor: inherit; } /* the strip says what is under the pointer; the shared page gives every chart's canvas a cursor of its own */
  .tl canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
</style>`)

/** the skip icon streaming players use: an arrow turning back (or forward) round the number of minutes it jumps */
const jump = (dir) => `<svg class=jump viewBox="0 0 24 24"><g${dir > 0 ? ' transform="translate(24 0) scale(-1 1)"' : ''}><path d="M4 13.5a8 8 0 1 0 8-8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.6 2v7L8 5.5z"/></g><text x="12" y="16.2" text-anchor="middle" font-size="7.5" font-weight="600">${SKIP}</text></svg>`
/** jump back or forward; forward past now lands on now */
const skip = (dir) => store.seek(Math.max(M0 * MIN, store.now() + dir * SKIP * MIN) >= store.live() - 1000 ? Infinity : Math.max(M0 * MIN, store.now() + dir * SKIP * MIN))
/** the step icon: a chevron with a dot on its outer side — to the task before, or the next one */
const step = (dir) => `<svg class=step viewBox="0 0 16 16"><g${dir > 0 ? ' transform="translate(16 0) scale(-1 1)"' : ''}><circle cx="3" cy="8" r="1.3"/><path d="M11.5 3.5L7 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`
// When each task of this project's fleet runs was first picked up, in order. A task's start is not on record: it is
// placed inside its run the way the Fleet run view places it (lib/forecast.js), so a step lands where its title appears.
const taskStarts = (d) => {
  const out = []
  for (const ses of d?.sessions ?? []) for (const f0 of ses.features) {
    const f = structuredClone(f0), seen = new Set(); place(f, 0, 1)
    for (const r of f.runs) for (const x of r.disp) if (x.k === 'implement' && x.t != null && !seen.has(x.t)) { seen.add(x.t); out.push(x.a) }
  }
  return out.sort((a, b) => a - b)
}
let TASKS = taskStarts(DATA)
let asking = false, missed = false
async function refresh() {
  if (asking || document.hidden) { missed = true; return } // out of sight, or being read already: once more afterwards
  asking = true; missed = false
  try { const [f, a, w] = await Promise.all([data.fleet(), data.activity(), data.work()]); if (f?.sessions.length && w) { take(f, a, w); TASKS = taskStarts(f) } } finally { asking = false }
  if (missed) refresh()
}
data.on('work', refresh) // any project's: the strip shows them all
document.addEventListener('visibilitychange', () => { if (!document.hidden && missed) refresh() })
/** to the start of the task before the playhead, or of the next one; past the last task, to now */
const toTask = (dir) => {
  const t = store.now(), to = dir < 0 ? TASKS.findLast((a) => a < t - 2000) : TASKS.find((a) => a > t + 1000)
  if (to != null && to < store.live() - 1000) store.seek(to); else if (dir > 0) store.seek(Infinity)
}
const last = () => (store.shared ? store.live() : Math.min(B, store.live())) // now, as far as the strips go: the grid's now, or on a page of its own the end of its run
// The agent runs, for the strip: oldest first, each in the first row that is free when it starts (up to `cap` rows;
// past that it shares the row that frees soonest) — packed once per cap, so a run keeps its row as the window moves.
function pack(cap) {
  if (packs.has(cap)) return packs.get(cap)
  const ends = [], row = new Uint16Array(UNITS.length)
  UNITS.forEach((u, i) => {
    let r = ends.findIndex((e) => e <= u.a)
    if (r < 0) { if (ends.length < cap) r = ends.length; else { r = 0; for (let j = 1; j < ends.length; j++) if (ends[j] < ends[r]) r = j } }
    ends[r] = Math.max(ends[r] ?? 0, u.b); row[i] = r
  })
  packs.set(cap, row); return row
}

/** how long a timeline is, as it is said at its right end — so two of them can be told apart; zoomed, a press on it puts it back */
const lengthOf = (t) => { const zoomed = t.span !== t.home, is = spanName(t.span), was = spanName(t.home); return { zoomed, text: zoomed ? `${is} · back to ${was}` : is, title: zoomed ? `show ${was} again` : `this timeline shows ${is}` } }
const unzoom = (id) => { const t = timeline(id); if (!SHOWN) store.zoomTimeline(id, { span: t.home, end: t.end }) }
/** one timeline in el, as tall as el is. id: which of the store's it is */
function mount(el, id = ME, { controls = CONTROLS, head = HEAD } = {}) {
  let pull = 0, wheeled = 0, settled = 0 // how far the strip is pulled past an end of the record (ms) — it is only drawn there: the window itself stops at the end · when the wheel last turned · the frame before
  const self = () => timeline(id), rest = () => Math.min(last(), self().end ?? Infinity), end = () => rest() + pull, start = () => end() - self().span
  const shown = () => shownOn(self(), store.timelines, HIDDEN)
  el.className = 'tl' + (controls === 'above' ? ' above' : '')
  el.innerHTML = `<div class=track><canvas></canvas>${BARRED || controls !== 'none' ? '' : `<div class=long><button class=len tabindex=-1></button><button class=back tabindex=-1 title="${RESETS}" aria-label="${RESETS}">${RESET}</button>${OPEN ? `<button class=set tabindex=-1 title="settings for this timeline" aria-label="settings for this timeline">${GEAR}</button>` : ''}</div>`}</div>
    ${controls === 'none' ? '' : `<div class=ctl>
      <div class=side><button class=live tabindex=-1 title="follow the clock: what is happening now"><i></i>Live</button><span class=code title="the moment on show"></span></div>
      <div class=mid>
        <button class=prev tabindex=-1 title="back ${SKIP} minutes (←)">${jump(-1)}</button>
        ${STEPS ? `<button class=ptask tabindex=-1 title="to the start of the task before (shift ←)">${step(-1)}</button>` : ''}
        <button class=play tabindex=-1 title="play or pause (space)"></button>
        ${STEPS ? `<button class=ntask tabindex=-1 title="to the start of the next task (shift →)">${step(1)}</button>` : ''}
        <button class=next tabindex=-1 title="forward ${SKIP} minutes (→)">${jump(1)}</button>
      </div>
      <div class="side right">${PACES ? `<div class=speeds title="replay speed">${SPEEDS.map((v) => `<button tabindex=-1 data-p=${v}>${v}×</button>`).join('')}</div>` : ''}<span class=nowis title="now"></span>${BARRED ? '' : `<button class="cog len" tabindex=-1></button><button class="cog back" tabindex=-1 title="${RESETS}" aria-label="${RESETS}">${RESET}</button>`}${OPEN ? `<button class="cog set" tabindex=-1 title="settings for this view" aria-label="settings for Master timeline">${GEAR}</button>` : ''}</div>
    </div>`}`
  const $ = (x) => el.querySelector(x), play = $('.play'), live = $('.live'), when = $('.code'), speeds = $('.speeds'), nowis = $('.nowis'), track = $('.track'), cv = $('canvas'), ctx = cv.getContext('2d'), long = $('.long'), len = $('.len')
  if (long && head === 'drag') long.style.right = '18px' // clear of the playhead's handle, which is at that end while it is live
  const press = (x, fn) => $(x)?.addEventListener('click', (e) => { fn(e); e.currentTarget.blur() })
  // a press on the controls is kept from the page's own chart handling, which would take the pointer — and the click with it
  $('.ctl')?.addEventListener('pointerdown', (e) => e.stopPropagation())
  long?.addEventListener('pointerdown', (e) => e.stopPropagation())
  press('.set', () => OPEN()); press('.len', () => unzoom(id)); press('.back', () => { if (!SHOWN) store.resetTimeline(id) })
  press('.prev', () => skip(-1)); press('.next', () => skip(1)); press('.ptask', () => toTask(-1)); press('.ntask', () => toTask(1))
  let W = 0, H = 0, hover = null, hoverX = 0, over = null, held = null, near = null, rowH = 0 // over: where the pointer is · held: what is being dragged · near: what is under the pointer · rowH: the rows' height on screen, eased so it does not jump as the window moves
  const fit = () => { const r = track.getBoundingClientRect(), d = devicePixelRatio || 1; W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0); if (long) long.hidden = H < 30 }
  new ResizeObserver(fit).observe(track); fit()

  press('.play', () => { if (store.playing) store.pause(); else { if (!store.shared && store.now() >= B) store.seek(start()); store.play() } })
  if (live) {
    live.hidden = !!(FRAME?.noLive || FRAME?.titlebar?.el.querySelector('.lv')) // the panel's title bar has a Live already, and one is enough; or the panel's settings hide it
    press('.live', () => { store.goLive() }) // back to now, and running — every timeline with it
  }
  // what is drawn as elements follows the store's state, whoever changed it
  speeds?.addEventListener('click', (e) => { if (e.target.dataset?.p) { store.setPace(+e.target.dataset.p); e.target.blur() } })
  if (speeds) whenever(() => { for (const b of speeds.children) b.classList.toggle('on', +b.dataset.p === store.pace) })
  if (play) whenever(() => { play.innerHTML = store.playing ? '<svg viewBox="0 0 12 12"><path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z"/></svg>' : '<svg viewBox="0 0 12 12"><path d="M2.5 1v10l8-5z"/></svg>' })
  whenever(() => {
    if (!len) return
    const l = lengthOf(self())
    len.textContent = l.text; len.title = l.title; len.disabled = !l.zoomed; (long ?? len).classList.toggle('zoomed', l.zoomed)
  })

  // ── the pointer: on the playhead, on another timeline's window or its edge, or on the strip itself ──
  let atEnd = false // the pointer is on the right edge: that is now, not a moment a little before it
  const px = (e) => e.clientX - track.getBoundingClientRect().left, X = (ms) => ((ms - start()) / self().span) * W, T = (x) => start() + (x / Math.max(1, W)) * self().span
  const msAt = (e) => { const f = Math.max(0, Math.min(1, px(e) / Math.max(1, W))); atEnd = f > 0.995 && self().end == null; return atEnd ? Infinity : start() + f * self().span }
  const box = (t) => { const b = Math.min(last(), t.end ?? Infinity), x1 = Math.min(W, X(b)), x0 = Math.max(0, X(b - t.span)), w = Math.max(3, x1 - x0); return { t, x0: Math.min(x0, W - w), w, a: b - t.span, b, off: x1 < 0 || X(b - t.span) > W } }
  /** the handle on top of a playhead that can be moved: wide enough to take hold of, and whole at either end of the strip, where it leans in */
  const cap = (at) => { const w = Math.min(14, H * 0.5), x = Math.max(0, Math.min(W - w, at - w / 2)); return { x, w, h: w * 0.7 } }
  function under(e) {
    const x = px(e), at = X(store.now()), c = cap(at), top = e.clientY - track.getBoundingClientRect().top <= c.h + 4
    if (head === 'drag' && at >= -2 && at <= W + 2 && (Math.abs(x - at) <= 6 || (top && x >= c.x - 3 && x <= c.x + c.w + 3))) return { what: 'head' }
    for (const w of shown().map(box).filter((w) => !w.off).reverse()) { // the shortest is on top
      const reach = w.w < 12 ? 4 : 0
      if (x < w.x0 - reach || x > w.x0 + w.w + reach) continue
      const edge = w.t.zoom && w.w >= 18 ? (x - w.x0 < 5 ? 'left' : w.x0 + w.w - x < 5 ? 'right' : null) : null
      return { what: edge ?? 'window', id: w.t.id, a: w.a, b: w.b }
    }
    return { what: 'strip' }
  }
  const says = (u) => (u.what === 'head' ? 'move' : u.id ? (!GRAB ? 'default' : u.what === 'window' ? (held ? 'grabbing' : 'grab') : 'col-resize') : head === 'drag' ? (ZOOM ? 'pointer' : 'ew-resize') : GRAB && shown().length ? 'pointer' : ZOOM ? 'grab' : 'default')
  // Its own window goes no further than now, nor back past the first work on record. Pulled past either, the strip
  // gives, less the further it is pulled, and let go it springs back — as the Agent timeline does (19).
  const GIVE = 0.35, ends = () => { const h = last(); return [Math.min(h, M0 * MIN + self().span), h] }
  /** the strip dragged to end here */
  const pan = (to) => { const [l, h] = ends(), at = Math.max(l, Math.min(h, to)); store.moveTimeline(id, at); pull = (to - at) * GIVE }
  /** the strip moved along by a turn of the wheel: past an end each turn moves it less */
  const nudge = (d) => {
    const [l, h] = ends(), at = rest()
    wheeled = performance.now()
    if (pull && Math.sign(d) !== Math.sign(pull)) { pull = Math.abs(d) >= Math.abs(pull) ? 0 : pull + d; return } // back the way it came
    const to = Math.max(l, Math.min(h, at + d)), over = at + d - to
    if (to !== at) store.moveTimeline(id, to)
    pull += over * GIVE * Math.max(0, 1 - Math.abs(pull) / (self().span * 0.12))
  }
  const spring = () => {
    const t = performance.now(), dt = Math.min(100, t - settled); settled = t
    if (!pull || held || t - wheeled < 140) return
    pull *= Math.pow(0.8, dt / 16.7); if (Math.abs(pull) < self().span * 0.0008) pull = 0
  }
  /** another timeline's window put to end here, kept on this strip; at its right edge, when that is now, it is at now again */
  const put = (tid, to) => { const t = store.timeline(tid); if (!t) return; const hi = end(), lo = start() + t.span; store.moveTimeline(tid, self().end == null && to >= hi - self().span / Math.max(1, W) ? null : Math.max(lo, Math.min(hi, to))) }
  // Things move only while the button is held. The press is kept from the page's own chart handling, which would
  // otherwise take the pointer and with it the release — leaving the playhead following a pointer that had let go.
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || SHOWN) return
    e.stopPropagation(); e.preventDefault(); focus() // the keys are this view's from here
    const u = under(e), t = T(px(e))
    if (u.id && GRAB) held = { ...u, grab: u.b - t }
    else if (u.what === 'head' || (head === 'drag' && !ZOOM)) { held = { what: 'head', resume: store.playing }; store.pause(); store.seek(msAt(e)) } else held = { what: 'strip', x: px(e), end: end(), moved: false } // a click or a drag: known once it moves, or is let go
    track.setPointerCapture(e.pointerId); track.style.cursor = says(held)
  })
  track.addEventListener('pointermove', (e) => {
    if (SHOWN) return
    if (held && !(e.buttons & 1)) drop() // no button down: it was let go somewhere we did not hear of
    hover = msAt(e); hoverX = px(e); over = { clientX: e.clientX, clientY: e.clientY }
    if (!held) { near = under(e); track.style.cursor = says(near); track.title = near.id && GRAB ? (near.what === 'window' ? 'drag to move this timeline to another time' : 'drag to show more or less time on this timeline') : near.what === 'head' ? 'drag to go to another moment' : near.what === 'strip' ? [head === 'drag' ? 'click to go to this moment' : GRAB && shown().length ? 'click to bring the window here' : '', ZOOM ? 'drag to move the strip along in time' : ''].filter(Boolean).join(' · ') : ''; return store.point(near.id ?? id) }
    const t = Math.max(start(), Math.min(end(), T(px(e))))
    if (held.what === 'head') store.seek(hover)
    else if (held.what === 'strip') { // dragged, the strip itself goes along under the pointer; the windows on it stay at their times
      if (!held.moved && Math.abs(px(e) - held.x) < 4) return
      held.moved = true
      if (ZOOM) { track.style.cursor = 'grabbing'; pan(held.end - ((px(e) - held.x) / Math.max(1, W)) * self().span) }
    } else if (held.what === 'window') put(held.id, T(px(e)) + held.grab)
    else { // by an edge: the other edge stays where it is
      const most = self().span * 0.95, span = Math.max(10 * MIN, Math.min(most, held.what === 'left' ? held.b - t : t - held.a))
      store.zoomTimeline(held.id, { span, end: held.what === 'left' ? store.timeline(held.id).end : held.a + span })
    }
  })
  const drop = (e) => {
    if (!held) return
    const h = held; held = null
    const click = h.what === 'strip' && !h.moved && e?.type === 'pointerup'
    if (click && head === 'drag') { const to = msAt(e); store.seek(to); near = under(e); if (to === Infinity) store.play() } // a click: the playhead comes to it
    else if (click && GRAB) { const first = shown()[0]; if (first) { put(first.id, T(h.x) + first.span / 2); near = under(e); store.point(near.id ?? id) } } // or, with no playhead to move, the longest window does
    if (h.what !== 'head') return
    if (atEnd) store.seek(Infinity); if (h.resume || atEnd) store.play() // let go on the right edge: back to now, and running
  }
  for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(up, drop)
  addEventListener('pointerup', drop, true); addEventListener('blur', drop)
  const left = () => { hover = null; near = over = null; if (!SHOWN && !held) store.point(null) }
  track.addEventListener('pointerleave', left); addEventListener('pagehide', () => { if (!SHOWN) store.point(null) })
  track.addEventListener('wheel', (e) => {
    if (!ZOOM || SHOWN || held) return
    e.preventDefault(); e.stopPropagation()
    const t = self(), line = e.deltaMode === 1 ? 16 : 1, dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * line, dy = e.shiftKey ? 0 : e.deltaY * line
    if (Math.abs(dx) > Math.abs(dy)) nudge((dx / Math.max(1, W)) * t.span)
    else if (dy) { const f = Math.max(0, Math.min(1, px(e) / Math.max(1, W))); store.zoomTimeline(id, zoomed(t, t.span * Math.exp(Math.max(-60, Math.min(60, dy)) * 0.004), start() + f * t.span, f, last())) }
  }, { passive: false })

  let was = null // the window and whether the playhead was in it, a frame ago
  return () => {
    spring()
    if (over && !held && !SHOWN) { near = under(over); const c = says(near); if (track.style.cursor !== c) track.style.cursor = c } // a click brings the playhead under a pointer that is still, and it runs on from there: the cursor says what is under it now
    const me = self(), at = store.now(), key = `${me.span}|${me.end}`
    if (FOLLOW && !SHOWN && store.shared) { // the playhead has left by itself, not the strip from under it: the strip goes after it
      const b = rest(), a = b - me.span, inside = at >= a - 1000 && at <= b + 1500
      if (!inside && was?.in && was.key === key && !held) store.moveTimeline(id, at < a ? at + me.span * 0.9 : at + me.span * 0.1)
      was = { in: inside, key: `${me.span}|${me.end}` }
    }
    const t1 = end(), t0 = t1 - me.span, x = (ms) => ((ms - t0) / me.span) * W, tall = H >= 30, atNow = store.live() - at < 1500
    if (when) {
      const lag = Math.round((store.live() - at) / MIN) // left: the playhead's moment, and how far behind now it is; right: now
      when.innerHTML = `<b>${day(at)} ${clock(at)}</b>${lag >= 1 ? ` <span>−${lag >= 60 ? Math.floor(lag / 60) + ' h ' + String(lag % 60).padStart(2, '0') + ' m' : lag + ' min'}</span>` : ''}`
      nowis.textContent = `now ${day(last())} ${clock(last())}`
      live.classList.toggle('on', atNow) // lit while the playhead is at now
      speeds?.classList.toggle('off', atNow) // speeds are for replaying what is behind now; at now there is only real time
    }
    if (!SHOWN && atNow && store.pace !== 1) store.setPace(1) // a fast replay that catches up with now carries on at real time
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(0, 0, W, H)
    // Everything up to now. With room, every agent run is a rectangle in its project's colour, in rows that only keep
    // apart what ran at the same time and share the height there is — the Agent timeline's drawing (19), set to agents.
    // Without room (a single line), or asked for (?draw=busy), it is how many were working, a column a pixel.
    if (tall && DRAW === 'runs' && UNITS.length) {
      const room = H - 13, cap = Math.max(1, Math.floor(room / 3)), row = pack(cap)
      let used = 0
      for (let i = 0; i < UNITS.length && UNITS[i].a < t1; i++) if (UNITS[i].b > t0) used = Math.max(used, row[i] + 1)
      const want = Math.min(14, room / Math.max(1, used))
      rowH = rowH ? rowH + (want - rowH) * 0.25 : want
      const gap = rowH >= 5 ? 1 : 0
      ctx.globalAlpha = used >= cap ? 0.6 : 0.85
      for (let i = 0; i < UNITS.length && UNITS[i].a < t1; i++) {
        const u = UNITS[i]
        if (u.b <= t0) continue
        const xa = Math.max(-2, x(u.a)), xb = Math.min(W + 2, x(Math.min(u.b, t1))), y = H - (row[i] + 1) * rowH
        if (y < 11) continue
        ctx.fillStyle = PCOL[u.p]; ctx.fillRect(xa, y, Math.max(1, xb - xa), Math.max(1, rowH - gap))
      }
      ctx.globalAlpha = 1
    } else {
      const col = new Float32Array(Math.ceil(W)), b0 = t0 / MIN - M0, per = me.span / MIN / W, stop = Math.min(BINS, t1 / MIN - M0) // b0: the bin at the left edge · per: bins a pixel
      let peak = 1
      for (let i = 0; i < W; i++) {
        let n = 0
        for (let k = Math.max(0, Math.floor(b0 + i * per)), e = Math.max(k + 1, Math.floor(b0 + (i + 1) * per)); k < e && k < stop; k++) n = Math.max(n, BUSY[k])
        col[i] = n; if (n > peak) peak = n
      }
      for (let i = 0; i < W; i++) {
        const n = col[i]; if (!n) continue
        const s = me.span > 2 * DAY ? Math.sqrt(n / peak) : n / peak // against the busiest minute on show; a month has a few very busy hours: the root keeps the ordinary ones visible
        if (tall) { ctx.fillStyle = 'rgba(106,171,241,.75)'; const h = Math.max(1.5, s * (H - 12)); ctx.fillRect(i, H - h, 1, h) } // room to spare: a chart
        else { ctx.fillStyle = `rgba(106,171,241,${(0.22 + 0.7 * s).toFixed(3)})`; ctx.fillRect(i, 0, 1, H) } // a single line: shades
      }
    }
    // the hours and the days, all the way across; named when there is room
    const free = tall && long ? long.offsetLeft : W // where the names stop: the strip's own length is said there
    ctx.font = '9px ui-sans-serif, system-ui, sans-serif'; ctx.textBaseline = 'top'
    for (const k of ticks(t0, t1, W)) {
      const p = Math.round(x(k.t)) + 0.5, text = k.day ? day(k.t) : hm(k.t)
      ctx.strokeStyle = `rgba(232,236,242,${k.named ? 0.28 : 0.1})`; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(p, tall && k.named ? 0 : H - 4); ctx.lineTo(p, H); ctx.stroke()
      if (tall && k.named && p + 4 + ctx.measureText(text).width < free) { ctx.fillStyle = k.day ? '#c3cad6' : 'rgb(141,151,168)'; ctx.fillText(text, p + 3, 2) }
    }
    if (TICKS) { ctx.fillStyle = C.st.done; for (const m of MERGES) if (m <= t1 && m >= t0) ctx.fillRect(Math.round(x(m)) - 1, 0, me.span > 2 * DAY ? 1 : 2, H) }
    // the windows of the shorter timelines: what is outside the longest is set back, and each is outlined and named
    const wins = shown().map(box).filter((w) => !w.off)
    if (wins.length) { const w = wins[0]; ctx.fillStyle = 'rgba(6,8,12,.45)'; ctx.fillRect(0, 0, w.x0, H); ctx.fillRect(w.x0 + w.w, 0, W - w.x0 - w.w, H) }
    wins.forEach((w, i) => {
      const lit = store.pointed === w.t.id
      ctx.fillStyle = lit ? 'rgba(129,201,250,.18)' : 'rgba(232,236,242,.10)'; ctx.fillRect(w.x0, 0, w.w, H)
      ctx.strokeStyle = lit ? '#81c9fa' : '#e8ecf2'; ctx.lineWidth = 1; ctx.strokeRect(w.x0 + 0.5, 0.5, Math.max(1, w.w - 1), H - 1)
      if (!tall) return
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif'; ctx.textBaseline = 'middle'
      const text = nameOf(w.t), tw = ctx.measureText(text).width + 8, y = H - 9 - i * 16, inside = w.w > tw + 8, tx = inside ? w.x0 + 4 : w.x0 - tw - 3 >= 0 ? w.x0 - tw - 3 : w.x0 + w.w + 3
      if (y < 20) return
      ctx.fillStyle = 'rgba(6,8,12,.85)'; ctx.fillRect(tx, y - 7, tw, 14); ctx.fillStyle = lit ? '#81c9fa' : '#e8ecf2'; ctx.fillText(text, tx + 4, y + 0.5)
    })
    if (hover != null && !held && !near?.id && head !== 'hide') { // where the pointer is, and what moment that would be
      const hv = atEnd ? t1 : Math.min(t1, T(hoverX)), hx = Math.round(x(hv)), text = atEnd ? 'now' : me.span > 2 * DAY ? `${day(hv)} ${hm(hv)}` : hm(hv)
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'; const w = ctx.measureText(text).width
      ctx.fillStyle = 'rgba(232,236,242,.5)'; ctx.fillRect(hx, 0, 1, H)
      ctx.fillStyle = '#e8ecf2'; ctx.textBaseline = 'middle'; ctx.fillText(text, hx + 5 + w > W ? hx - 5 - w : hx + 5, H / 2 + 0.5)
    }
    if (head !== 'hide' && at >= t0 && at <= t1 + 1500) { // the moment on show — if it is in this window
      const w = head === 'drag' ? 2 : 1, hx = Math.max(0, Math.min(W - w, Math.round(x(Math.min(at, t1))) - (w >> 1)))
      ctx.fillStyle = '#e8ecf2'; ctx.fillRect(hx, 0, w, H)
      if (head === 'drag') { const c = cap(hx + w / 2); ctx.beginPath(); ctx.moveTo(c.x, 0); ctx.lineTo(c.x + c.w, 0); ctx.lineTo(hx + w, c.h); ctx.lineTo(hx, c.h); ctx.fill() }
    }
    if (store.pointed === id && !near && store.timelines.length > 1) { ctx.strokeStyle = '#81c9fa'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1) } // its window is under the pointer, on a longer one
    if (!store.shared && store.playing && store.now() >= B) store.pause() // on a page of its own, the run is over; a grid's clock runs on, live
  }
}

const draws = []
// under a title bar both are up there, left of the settings button
whenever(() => { const l = lengthOf(timeline(ME)); pg.tools([{ text: l.text, title: l.title, lit: l.zoomed, off: !l.zoomed, run: () => unzoom(ME) }, { icon: RESET, title: RESETS, run: () => { if (!SHOWN) store.resetTimeline(ME) } }]) })
if (q.has('widget')) { const el = document.createElement('div'); pg.chart.append(el); draws.push(mount(el)) }
else for (const [h, name] of [[16, 'strip 16 px — the default: shades'], [40, 'strip 40 px — a small chart'], [72, 'strip 72 px']]) {
  const box = document.createElement('div'), el = document.createElement('div')
  box.innerHTML = `<p class=tl-cap>${name} · controls ${CONTROLS}</p>`; el.style.height = h + (CONTROLS === 'none' ? 0 : CTL) + 'px'
  box.append(el); pg.chart.append(box); draws.push(mount(el))
}
if (!q.has('widget')) { // and a long one that goes under it
  const box = document.createElement('div'), el = document.createElement('div')
  box.innerHTML = '<p class=tl-cap>a longer one · 40 px — the last 30 days, with the window of the timeline above: drag it, or its edge</p>'; el.style.height = '40px'
  box.append(el); pg.chart.append(box); draws.push(mount(el, LONG, { controls: 'none', head: 'show' }))
}
addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); (e.shiftKey ? toTask : skip)(e.key === 'ArrowLeft' ? -1 : 1) } else if (e.key === ' ' && e.target.tagName !== 'INPUT') { e.preventDefault(); e.stopImmediatePropagation(); store.playing ? store.pause() : store.play() } }, true)
pg.onFrame(() => {
  for (const d of draws) d()
  const now = store.now(), busy = busyAt(now)
  pg.stats([['the moment on show', `${day(now)} · ${clock(now)}`], ['behind now', store.live() - now < 1500 ? 'live' : `${Math.round((store.live() - now) / MIN)} min`], ['into the run', `${Math.max(0, Math.floor((now - SES.a) / 3600000))} h ${String(Math.max(0, Math.floor(((now - SES.a) % 3600000) / MIN))).padStart(2, '0')} m`], ['agents working', String(busy)], ['merged so far', `${MERGES.filter((m) => m <= now).length} of ${SES.features.length}`]])
})
