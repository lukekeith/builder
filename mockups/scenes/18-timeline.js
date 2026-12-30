// The master timeline: one thin strip that says what moment every view on the grid is showing, and moves it.
//
// Every view on a grid reads one clock (lib/store.js). This is that clock's face and its handle:
//   · the strip is the last 12 hours (?span=12h), ending at now. Its right edge is now — there is nothing to the right
//     of now to show — and the playhead rests there unless it is dragged back
//   · all of it is drawn in: how many agents were working, minute by minute (brighter = more at once), and a green
//     tick wherever a feature merged. Dragging back moves the playhead over it; it takes nothing away
//   · play or pause, drag, or press live to come back to now anywhere on the strip to go to that moment;
//     every view on the grid follows, because they all read the same clock
//
// It is made to be small. The strip runs the full width; the controls sit in a row of their own, below it or above
// (?controls=above), as on a film player: back 30 min, play/pause, forward 30 min (?skip=), the playhead's time /
// now, and live. The strip's default height is 16 px.
// Given more height it stays one line of controls, and the strip turns from shades into a small chart of how many
// agents were working, with the hours named. As a grid cell it fills the cell (?widget&bare); on its own page it is
// shown at three heights at once, all three on the same clock.
import { C } from '../lib/kit.js'
import { page } from '../lib/flat.js'
import { store } from '../lib/store.js'
import { data } from '../lib/api.js'
import { projectColors } from '../lib/projects.js'
import { place } from '../lib/forecast.js'
import { GEAR } from '../lib/titlebar.js'

const [DATA, ACT, WORK] = await Promise.all([data.fleet(), data.activity(), data.work()])
if (!DATA?.sessions.length) throw new Error('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
const q = new URLSearchParams(location.search), SI = DATA.sessions[DATA.default] ? DATA.default : DATA.sessions.length - 1
const SES = DATA.sessions[SI], AGENTS = ACT?.sessions?.[SI] ?? [], MIN = 60000
const PAD = (SES.b - SES.a) * 0.02, A = SES.a - PAD, B = SES.b + PAD, SPAN = B - A // a little room either side of the run

// how many agents were working in each minute of the run
// How many agents were working in each minute — every agent on the machine (work.json), so this strip and the
// overview under it count the same thing; the fleet session's own agents alone if that file is not there.
// ?span=12h: how much time the strip shows, ending at now. In days (?span=30d) it is the long view instead — the same as ?overview=30d
const SPAN_D = /^(\d+)d$/.exec(q.get('span') ?? '')?.[1]
const WIN = (+/^(\d+(?:\.\d+)?)h$/.exec(q.get('span') ?? '')?.[1] || 12) * 3600000
if (!q.has('overview') && !SPAN_D) store.viewSpan = WIN // told to the store, so another view can mark this window on an axis of its own (19-agent-timeline)
const RUNS = (WORK?.units ?? []).filter((u) => u.n > 0 || u.b - u.a >= 120000), WHO = RUNS.length ? RUNS : AGENTS
const M0 = Math.floor(Math.min(A, ...WHO.map((u) => u.a)) / MIN), BINS = Math.ceil(Math.max(B, ...WHO.map((u) => u.b)) / MIN) - M0 + 1, BUSY = new Float32Array(BINS)
for (const g of WHO) for (let i = Math.floor(g.a / MIN) - M0, e = Math.floor(g.b / MIN) - M0; i <= e; i++) BUSY[i]++
const busyAt = (ms) => BUSY[Math.floor(ms / MIN) - M0] ?? 0
const MERGES = DATA.sessions.flatMap((x) => x.features.filter((f) => !f.open).map((f) => f.b)) // a feature still in flight has not merged

// on its own page nothing has set the clock yet: it opens part-way into the run, at real-time pace, as the grid does
if (!store.shared) store.setTime(Math.round(SES.a + (SES.b - SES.a) * 0.45), 1)

const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const hm = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// On a dashboard, a timeline with no title bar over it has its row of controls for one: the settings button of the
// panel sits at the far right of that row (the cell hands it over: frame.settings — lib/gridview.js).
const OPEN = (() => { try { return window.frameElement?.settings ?? null } catch { return null } })()
const CTL = 32 // px: the controls' row, as tall as a panel's title bar (lib/titlebar.js); the strip takes the rest of the height
const ABOVE = q.get('controls') === 'above' // ?controls=above|below: which side of the strip the controls sit on
const SPEEDS = [1, 10, 60, 300] // replay speeds, × real time: offered only while the playhead is behind now
const SKIP = Math.max(1, +q.get('skip') || 30) // ?skip=30: minutes the skip buttons jump
const pg = page({
  n: '18', title: 'Master timeline', question: 'What moment is every view showing — and where in the run is that?',
  source: 'lib/store.js (the shared clock) · .builder/fleet/archive.json · agent transcripts', real: 'real records',
  encoding: 'the strip is the last 12 hours and ends at now, its right edge: every agent run a rectangle in its project’s colour, in rows that keep apart what ran together · green tick = a merge · the playhead rests at now · drag to move every view',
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
  .tl .ctl { flex: none; height: ${CTL}px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; padding: 0 ${OPEN ? 0 : 12}px 0 0; box-sizing: border-box; font-size: 12px; line-height: 16px; }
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
  .tl .cog svg { width: 15px; height: 15px; fill: none; }
  .tl .track { flex: 1 1 0; min-height: 0; position: relative; cursor: ew-resize; touch-action: none; }
  .tl.over .track { cursor: grab; }
  .tl.over .track.held { cursor: grabbing; }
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
data.on('project', async () => { const d = await data.fleet(); if (d) TASKS = taskStarts(d) })
/** to the start of the task before the playhead, or of the next one; past the last task, to now */
const toTask = (dir) => {
  const t = store.now(), to = dir < 0 ? TASKS.findLast((a) => a < t - 2000) : TASKS.find((a) => a > t + 1000)
  if (to != null && to < store.live() - 1000) store.seek(to); else if (dir > 0) store.seek(Infinity)
}
const last = () => (store.shared ? store.live() : Math.min(B, store.live())) // now, as far as the strips go: the grid's now, or on a page of its own the end of its run
const edge = () => Math.min(last(), store.viewEnd ?? Infinity) // the strip's right edge: now, unless its window has been dragged back on the overview
const from = () => edge() - (SPAN_D || q.has('overview') ? store.viewSpan ?? WIN : WIN) // and its left edge: that long before — on the long view, as long as the strip it marks says it is

// The agent runs, for the strip: oldest first, each in the first row that is free when it starts (up to `cap` rows;
// past that it shares the row that frees soonest) — packed once per cap, so a run keeps its row as the window moves.
const UNITS = RUNS.map((u) => ({ a: u.a, b: Math.max(u.b, u.a + 30000), p: u.p })).sort((p, n) => p.a - n.a), PCOL = projectColors(WORK).color
const packs = new Map()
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
let rowH = 0, rowHO = 0 // the rows' height on screen — the strip's, the overview's — eased so it does not jump as the window moves

/** one scrubber in el, as tall as el is */
function mount(el) {
  el.className = 'tl' + (ABOVE ? ' above' : '')
  el.innerHTML = `<div class=track title="drag to move every view to that moment"><canvas></canvas></div>
    <div class=ctl>
      <div class=side><button class=live tabindex=-1 title="follow the clock: what is happening now"><i></i>Live</button><span class=code title="the moment on show"></span></div>
      <div class=mid>
        <button class=prev tabindex=-1 title="back ${SKIP} minutes (←)">${jump(-1)}</button>
        <button class=ptask tabindex=-1 title="to the start of the task before (shift ←)">${step(-1)}</button>
        <button class=play tabindex=-1 title="play or pause (space)"></button>
        <button class=ntask tabindex=-1 title="to the start of the next task (shift →)">${step(1)}</button>
        <button class=next tabindex=-1 title="forward ${SKIP} minutes (→)">${jump(1)}</button>
      </div>
      <div class="side right"><div class=speeds title="replay speed">${SPEEDS.map((v) => `<button tabindex=-1 data-p=${v}>${v}×</button>`).join('')}</div><span class=nowis title="now"></span>${OPEN ? `<button class=cog tabindex=-1 title="settings for this view" aria-label="settings for Master timeline">${GEAR}</button>` : ''}</div>
    </div>`
  const play = el.querySelector('.play'), live = el.querySelector('.live'), when = el.querySelector('.code'), speeds = el.querySelector('.speeds'), nowis = el.querySelector('.nowis'), track = el.querySelector('.track'), cv = el.querySelector('canvas'), ctx = cv.getContext('2d')
  // a press on the controls is kept from the page's own chart handling, which would take the pointer — and the click with it
  el.querySelector('.ctl').addEventListener('pointerdown', (e) => e.stopPropagation())
  el.querySelector('.cog')?.addEventListener('click', (e) => { OPEN(); e.currentTarget.blur() })
  el.querySelector('.prev').addEventListener('click', (e) => { skip(-1); e.currentTarget.blur() })
  el.querySelector('.next').addEventListener('click', (e) => { skip(1); e.currentTarget.blur() })
  el.querySelector('.ptask').addEventListener('click', (e) => { toTask(-1); e.currentTarget.blur() })
  el.querySelector('.ntask').addEventListener('click', (e) => { toTask(1); e.currentTarget.blur() })
  let W = 0, H = 0, hover = null, drag = false, resume = false
  const fit = () => { const r = track.getBoundingClientRect(), d = devicePixelRatio || 1; W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0) }
  new ResizeObserver(fit).observe(track); fit()

  play.addEventListener('click', () => { if (store.playing) store.pause(); else { if (!store.shared && store.now() >= B) store.seek(from()); store.play() } play.blur() })
  try { live.hidden = !!(window.frameElement?.noLive || window.frameElement?.titlebar?.el.querySelector('.lv')) } catch { /* no bar over it */ } // the panel's title bar has a Live already, and one is enough; or the panel's settings hide it
  live.addEventListener('click', () => { store.viewEnd = null; store.seek(Infinity); store.play(); live.blur() }) // back to now, and running — the window too
  // the buttons follow the clock's state, whoever changed it
  speeds.addEventListener('click', (e) => { if (e.target.dataset?.p) { store.setPace(+e.target.dataset.p); e.target.blur() } })
  store.mobx.autorun(() => { for (const b of speeds.children) b.classList.toggle('on', +b.dataset.p === store.pace) })
  store.mobx.autorun(() => { play.innerHTML = store.playing ? '<svg viewBox="0 0 12 12"><path d="M2.5 1.5h2.4v9H2.5zM7.1 1.5h2.4v9H7.1z"/></svg>' : '<svg viewBox="0 0 12 12"><path d="M2.5 1v10l8-5z"/></svg>' })

  let atEnd = false // the pointer is on the right edge: that is now, not a moment a little before it
  const msAt = (e) => { const r = track.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); atEnd = f > 0.995 && store.viewEnd == null; return atEnd ? Infinity : from() + f * WIN }
  // The playhead moves only while the button is held. The press is kept from the page's own chart handling, which
  // would otherwise take the pointer and with it the release — leaving the playhead following a pointer that had let go.
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.stopPropagation(); e.preventDefault()
    drag = true; resume = store.playing; track.setPointerCapture(e.pointerId); store.pause(); store.seek(msAt(e))
  })
  track.addEventListener('pointermove', (e) => { hover = msAt(e); if (drag && !(e.buttons & 1)) drop(); if (drag) store.seek(hover) }) // no button down: it was let go somewhere we did not hear of
  const drop = () => { if (!drag) return; drag = false; if (atEnd) store.seek(Infinity); if (resume || atEnd) store.play() } // let go on the right edge: back to now, and running
  for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(up, drop)
  addEventListener('pointerup', drop, true); addEventListener('blur', drop)
  track.addEventListener('pointerleave', () => { if (!drag) hover = null })

  return () => {
    const end = edge(), t0 = end - WIN, at = store.now(), now = Math.max(t0, Math.min(end, at)), x = (ms) => ((ms - t0) / WIN) * W, xn = x(now), tall = H >= 30
    const lag = Math.round((store.live() - store.now()) / MIN) // left: the playhead's moment, and how far behind now it is; right: now
    when.innerHTML = `<b>${day(at)} ${clock(at)}</b>${lag >= 1 ? ` <span>−${lag >= 60 ? Math.floor(lag / 60) + ' h ' + String(lag % 60).padStart(2, '0') + ' m' : lag + ' min'}</span>` : ''}`
    nowis.textContent = `now ${day(last())} ${clock(last())}`
    const atNow = store.live() - store.now() < 1500
    live.classList.toggle('on', atNow) // lit while the playhead is at now
    speeds.classList.toggle('off', atNow) // speeds are for replaying what is behind now; at now there is only real time
    if (atNow && store.pace !== 1) store.setPace(1) // a fast replay that catches up with now carries on at real time
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(0, 0, W, H)
    // Everything up to now. With room, every agent run is a rectangle in its project's colour, in rows that only keep
    // apart what ran at the same time and share the height there is — the Agent timeline's drawing (19), set to agents.
    // Without room (a single line) it is shades: agents working, a column a pixel. Going back moves the playhead, not this.
    if (tall && UNITS.length) {
      const room = H - 13, cap = Math.max(1, Math.floor(room / 3)), row = pack(cap)
      let used = 0
      for (let i = 0; i < UNITS.length && UNITS[i].a < end; i++) if (UNITS[i].b > t0) used = Math.max(used, row[i] + 1)
      const want = Math.min(14, room / Math.max(1, used))
      rowH = rowH ? rowH + (want - rowH) * 0.25 : want
      const gap = rowH >= 5 ? 1 : 0
      ctx.globalAlpha = used >= cap ? 0.6 : 0.85
      for (let i = 0; i < UNITS.length && UNITS[i].a < end; i++) {
        const u = UNITS[i]
        if (u.b <= t0) continue
        const xa = Math.max(-2, x(u.a)), xb = Math.min(W + 2, x(Math.min(u.b, end))), y = H - (row[i] + 1) * rowH
        if (y < 11) continue
        ctx.fillStyle = PCOL[u.p]; ctx.fillRect(xa, y, Math.max(1, xb - xa), Math.max(1, rowH - gap))
      }
      ctx.globalAlpha = 1
    } else {
      const col = new Float32Array(Math.ceil(W)), b0 = t0 / MIN - M0, per = WIN / MIN / W // b0: the bin at the left edge · per: bins a pixel
      let peak = 1
      for (let px = 0; px < W; px++) {
        let n = 0
        for (let i = Math.max(0, Math.floor(b0 + px * per)), e = Math.max(i + 1, Math.floor(b0 + (px + 1) * per)); i < e && i < BINS; i++) n = Math.max(n, BUSY[i])
        col[px] = n; if (n > peak) peak = n
      }
      for (let px = 0; px < W; px++) {
        const n = col[px]; if (!n) continue
        const s = n / peak // against the busiest minute on show
        if (tall) { ctx.fillStyle = 'rgba(106,171,241,.75)'; const h = Math.max(1.5, s * (H - 12)); ctx.fillRect(px, H - h, 1, h) } // room to spare: a chart
        else { ctx.fillStyle = `rgba(106,171,241,${(0.22 + 0.7 * s).toFixed(3)})`; ctx.fillRect(px, 0, 1, H) } // a single line: shades
      }
    }
    // the hours, all the way across; named when there is room
    ctx.font = '9px ui-sans-serif, system-ui, sans-serif'; ctx.textBaseline = 'top'
    const first = new Date(t0); first.setMinutes(0, 0, 0)
    for (let t = +first + 3600000; t < end; t += 3600000) {
      const px = Math.round(x(t)) + 0.5
      ctx.strokeStyle = `rgba(232,236,242,.28)`; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(px, tall ? 0 : H - 4); ctx.lineTo(px, H); ctx.stroke()
      if (tall && W / (WIN / 3600000) > 34 && px + 30 < W) { ctx.fillStyle = 'rgb(141,151,168)'; ctx.fillText(hm(t), px + 3, 2) }
    }
    ctx.fillStyle = C.st.done
    for (const m of MERGES) if (m <= end && m >= t0) ctx.fillRect(Math.round(x(m)) - 1, 0, 2, H)
    if (hover != null && !drag) { // where the pointer is, and what moment that would be
      const hv = Math.min(hover, end), hx = Math.round(x(hv)), label = atEnd ? 'now' : hm(hv), w = ctx.measureText(label).width
      ctx.fillStyle = 'rgba(232,236,242,.5)'; ctx.fillRect(hx, 0, 1, H)
      ctx.fillStyle = '#e8ecf2'; ctx.textBaseline = 'middle'; ctx.fillText(label, hx + 5 + w > W ? hx - 5 - w : hx + 5, H / 2 + 0.5)
    }
    if (at >= t0 && at <= end + 1500) { ctx.fillStyle = '#e8ecf2'; ctx.fillRect(Math.min(W - 2, Math.round(xn) - 1), 0, 2, H) } // the moment on show — if it is in this window
    if (!store.shared && store.playing && store.now() >= B) store.pause() // on a page of its own, the run is over; a grid's clock runs on, live
  }
}

// ── the overview ────────────────────────────────────────────────────────────────────────────────────────────────
// A second strip for the long view (?overview=30d): the last 30 days, ending at now, with every agent on the machine
// added up. It is not a scrubber and has no controls. What it adds is a window: the stretch of those 30 days that the
// master timeline shows, start to end — so the small strip can be placed in the month around it.
const OVER = /^(\d+)d$/.exec(q.get('overview') ?? '')?.[1] ?? SPAN_D, DAY = 86400000
const OBIN = 15 * MIN, OUNITS = (WORK?.units ?? []).filter((u) => u.n > 0 || u.b - u.a >= 120000)
const O0 = Math.floor(Math.min(...OUNITS.map((u) => u.a), A) / OBIN), OBUSY = new Float32Array(Math.max(1, Math.ceil(Math.max(...OUNITS.map((u) => u.b), B) / OBIN) - O0 + 1))
for (const u of OUNITS) for (let i = Math.floor(u.a / OBIN) - O0, e = Math.floor(u.b / OBIN) - O0; i <= e; i++) OBUSY[i]++
function overview(el, days) {
  el.className = 'tl over'
  el.innerHTML = '<div class=track title="drag the window to move the stretch the timeline shows"><canvas></canvas></div>'
  const track = el.querySelector('.track'), cv = el.querySelector('canvas'), ctx = cv.getContext('2d')
  let W = 0, H = 0, grab = null
  // The window drags. Pressed outside it, it comes to the pointer first. Taken back to the right edge it ends at now
  // again, and follows now. (The press is kept from the page's own chart handling, as on the scrubber.)
  const tAt = (e) => { const r = track.getBoundingClientRect(), end = last(); return end - days * DAY + ((e.clientX - r.left) / r.width) * days * DAY }
  const put = (end) => { const hi = last(), lo = hi - days * DAY + (store.viewSpan ?? WIN); store.viewEnd = end >= hi - (days * DAY) / Math.max(1, W) ? null : Math.max(lo, end) }
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.stopPropagation(); e.preventDefault(); track.setPointerCapture(e.pointerId)
    const t = tAt(e)
    if (t < from() || t > edge()) put(t + (store.viewSpan ?? WIN) / 2)
    grab = edge() - t; track.classList.add('held')
  })
  track.addEventListener('pointermove', (e) => { if (grab == null) return; if (!(e.buttons & 1)) return drop(); put(tAt(e) + grab) })
  const drop = () => { grab = null; track.classList.remove('held') }
  for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(up, drop)
  const fit = () => { const r = track.getBoundingClientRect(), d = devicePixelRatio || 1; W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0) }
  new ResizeObserver(fit).observe(track); fit()
  return () => {
    const end = last(), t0 = end - days * DAY, x = (ms) => ((ms - t0) / (end - t0)) * W, tall = H >= 30
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(0, 0, W, H)
    // with room, the agent runs in their projects' colours, as on the strip above; on a single line, shades
    if (tall && UNITS.length) {
      const room = H - 13, cap = Math.max(1, Math.floor(room / 3)), row = pack(cap)
      let used = 0
      for (let i = 0; i < UNITS.length && UNITS[i].a < end; i++) if (UNITS[i].b > t0) used = Math.max(used, row[i] + 1)
      const want = Math.min(14, room / Math.max(1, used))
      rowHO = rowHO ? rowHO + (want - rowHO) * 0.25 : want
      ctx.globalAlpha = used >= cap ? 0.6 : 0.85
      for (let i = 0; i < UNITS.length && UNITS[i].a < end; i++) {
        const u = UNITS[i]
        if (u.b <= t0) continue
        const xa = Math.max(-2, x(u.a)), xb = Math.min(W + 2, x(Math.min(u.b, end))), y = H - (row[i] + 1) * rowHO
        if (y < 11) continue
        ctx.fillStyle = PCOL[u.p]; ctx.fillRect(xa, y, Math.max(1, xb - xa), Math.max(1, rowHO - (rowHO >= 5 ? 1 : 0)))
      }
      ctx.globalAlpha = 1
    } else {
      let peak = 1
      const col = new Float32Array(Math.ceil(W))
      for (let px = 0; px < W; px++) {
        const i0 = Math.floor((t0 + (px / W) * (end - t0)) / OBIN) - O0, i1 = Math.max(i0 + 1, Math.floor((t0 + ((px + 1) / W) * (end - t0)) / OBIN) - O0)
        let n = 0
        for (let i = Math.max(0, i0); i < i1 && i < OBUSY.length; i++) if (O0 + i < end / OBIN) n = Math.max(n, OBUSY[i]) // nothing after now
        col[px] = n; if (n > peak) peak = n
      }
      for (let px = 0; px < W; px++) {
        const n = col[px]; if (!n) continue
        const k = Math.sqrt(n / peak) // a month has a few very busy hours: the root keeps the ordinary ones visible
        if (tall) { ctx.fillStyle = 'rgba(106,171,241,.75)'; const h = Math.max(1.5, k * (H - 12)); ctx.fillRect(px, H - h, 1, h) }
        else { ctx.fillStyle = `rgba(106,171,241,${(0.22 + 0.7 * k).toFixed(3)})`; ctx.fillRect(px, 0, 1, H) }
      }
    }
    // the days; named as often as there is room
    ctx.font = '9px ui-sans-serif, system-ui, sans-serif'; ctx.textBaseline = 'top'
    const d = new Date(t0); d.setHours(24, 0, 0, 0)
    const every = Math.max(1, Math.ceil(54 / (W / days)))
    for (let i = 0; +d < end; d.setDate(d.getDate() + 1), i++) {
      const px = Math.round(x(+d)) + 0.5, named = i % every === 0
      ctx.strokeStyle = `rgba(232,236,242,${named ? 0.26 : 0.1})`; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(px, tall && named ? 0 : H - 4); ctx.lineTo(px, H); ctx.stroke()
      if (tall && named && px + 40 < W) { ctx.fillStyle = 'rgb(141,151,168)'; ctx.fillText(day(+d), px + 3, 2) }
    }
    // the window: what the master timeline shows, from its start to its end
    const wa = Math.max(0, x(from())), wb = Math.min(W, x(edge())), ww = Math.max(3, wb - wa), wx = Math.min(wa, W - ww)
    ctx.fillStyle = 'rgba(6,8,12,.45)'; ctx.fillRect(0, 0, wx, H); ctx.fillRect(wx + ww, 0, W - wx - ww, H) // outside it, set back
    ctx.fillStyle = 'rgba(232,236,242,.10)'; ctx.fillRect(wx, 0, ww, H)
    ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 1; ctx.strokeRect(wx + 0.5, 0.5, ww - 1, H - 1)
    const px = x(store.now()); if (px >= 0 && px <= W) { ctx.fillStyle = '#e8ecf2'; ctx.fillRect(Math.min(W - 1, Math.round(px)), 0, 1, H) } // the moment on show
  }
}

const draws = []
if (q.has('widget')) { const el = document.createElement('div'); pg.chart.append(el); draws.push(OVER ? overview(el, +OVER) : mount(el)) }
else for (const [h, name] of [[16, 'strip 16 px — the default: shades'], [40, 'strip 40 px — a small chart'], [72, 'strip 72 px']]) {
  const box = document.createElement('div'), el = document.createElement('div')
  box.innerHTML = `<p class=tl-cap>${name} · controls ${ABOVE ? 'above' : 'below'}</p>`; el.style.height = h + CTL + 'px'
  box.append(el); pg.chart.append(box); draws.push(mount(el))
}
if (!q.has('widget')) { // and the overview that goes under it
  const box = document.createElement('div'), el = document.createElement('div')
  box.innerHTML = '<p class=tl-cap>overview · 40 px — the last 30 days, with a window on the stretch the timeline above shows (?overview=30d)</p>'; el.style.height = '40px'
  box.append(el); pg.chart.append(box); draws.push(overview(el, +OVER || 30))
}
addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); (e.shiftKey ? toTask : skip)(e.key === 'ArrowLeft' ? -1 : 1) } else if (e.key === ' ' && e.target.tagName !== 'INPUT') { e.preventDefault(); e.stopImmediatePropagation(); store.playing ? store.pause() : store.play() } }, true)
pg.onFrame(() => {
  for (const d of draws) d()
  const now = store.now(), busy = busyAt(now)
  pg.stats([['the moment on show', `${day(now)} · ${clock(now)}`], ['behind now', store.live() - now < 1500 ? 'live' : `${Math.round((store.live() - now) / MIN)} min`], ['into the run', `${Math.max(0, Math.floor((now - SES.a) / 3600000))} h ${String(Math.max(0, Math.floor(((now - SES.a) % 3600000) / MIN))).padStart(2, '0')} m`], ['agents working', String(busy)], ['merged so far', `${MERGES.filter((m) => m <= now).length} of ${SES.features.length}`]])
})
