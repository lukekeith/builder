// A timeline: a strip of time that says what moment every view on the dashboard is showing, and moves it.
//
// Every view on a dashboard reads one clock (stores/session/clock.js). This is that clock's face and its handle:
//   · the strip is a window of time (?span=12h) that ends at now, unless it is moved back (?zoom=on: the wheel zooms
//     it round the pointer; sideways, or with shift, moves it — and so does a drag)
//   · in it, every agent run in its project's colour, and a green line wherever a feature merged
//   · the playhead is the moment on show. Drag it, or click the strip, to go to another (?head=drag|show|hide);
//     ?follow=on: when it
//     runs off the strip, the strip goes with it
//
// Several timelines work together. Each one's window is in the store (lib/timelines.js), so a longer
// one draws the windows of the shorter ones (?hide=<ids> leaves some out), and a window dragged there, or taken by its
// edge, moves or zooms that timeline (?grab=on); a click beside it brings it there. The one under the pointer is lit
// wherever it is drawn.
//
// The controls sit in a row of their own, as on a film player (?controls=below|above|none): back 30 min, play/pause,
// forward 30 min (?skip=), from task to task (?steps=), replay speeds (?speeds=), the playhead's time, now, and live.
// As a panel it fills the panel; on its own page it is shown at three heights at once, with a long one under them, all
// on one clock.
import { C, INK } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors } from '../../lib/projects.js'
import { place } from '../../lib/forecast.js'
import { RESET } from '../../ui/icons.js'
import { timelineOf, spanName } from '../../lib/timelines.js'
import { clock as hhmm, clockSeconds, monthDay } from '../../lib/text.js'
import { MINUTE as MIN } from '../../schema/units.js'
import { strips } from './strip.js'

export async function mount(panel) {
  const S = {} // what changes while it is on show, and more than one of its files reads
  let set = panel.options // its settings: they may become others while it is up
  const SHOWN = panel.preview // a preview reads the page's state and changes none of it
  const [DATA, ACT, WORK] = await Promise.all([panel.data.fleet(), panel.data.activity(), panel.data.work()])
  if (!DATA?.sessions.length)
    throw new Nothing('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
  const runOf = (d) => (d.sessions[d.default] ? d.default : d.sessions.length - 1)
  let SES = DATA.sessions[runOf(DATA)] // the fleet run the records say is the one to look at
  const PAD = (SES.b - SES.a) * 0.02,
    A = SES.a - PAD,
    B = SES.b + PAD,
    SPAN = B - A // a little room either side of the run

  // how many agents were working in each minute of the run
  // How many agents were working in each minute — every agent on the machine (work.json); the fleet session's own
  // agents alone if that file is not there.
  // All of it is worked out again as the records change: a dashboard is left open for days.
  let RUNS
  S.M0 = undefined
  S.BINS = undefined
  S.BUSY = undefined
  S.MERGES = undefined
  S.UNITS = undefined
  S.PCOL = undefined
  const packs = new Map()
  function take(fleet, act, work) {
    SES = fleet.sessions[runOf(fleet)]
    RUNS = (work?.units ?? []).filter((u) => u.n > 0 || u.b - u.a >= 120000)
    const who = RUNS.length ? RUNS : (act?.sessions?.[runOf(fleet)] ?? [])
    let a = A,
      b = B
    for (const u of who) {
      a = Math.min(a, u.a)
      b = Math.max(b, u.b)
    }
    S.M0 = Math.floor(a / MIN)
    S.BINS = Math.ceil(b / MIN) - S.M0 + 1
    S.BUSY = new Float32Array(S.BINS)
    for (const g of who)
      for (let i = Math.floor(g.a / MIN) - S.M0, e = Math.floor(g.b / MIN) - S.M0; i <= e; i++) S.BUSY[i]++
    // a feature still in flight has not merged
    S.MERGES = fleet.sessions.flatMap((x) => x.features.filter((f) => !f.open).map((f) => f.b))
    S.UNITS = RUNS.map((u) => ({ a: u.a, b: Math.max(u.b, u.a + 30000), p: u.p })).sort((p, n) => p.a - n.a)
    S.PCOL = projectColors(work).color
    packs.clear()
    S.TAKEN = (S.TAKEN ?? 0) + 1 // the strips are to be drawn anew
  }
  take(DATA, ACT, WORK)
  const busyAt = (ms) => S.BUSY[Math.floor(ms / MIN) - S.M0] ?? 0

  // on its own page nothing has set the clock yet: it opens part-way into the run, at real-time pace, as the grid does
  if (!panel.clock.shared) panel.clock.setTime(Math.round(SES.a + (SES.b - SES.a) * 0.45), 1)

  // On a dashboard, a timeline with no title bar over it has its row of controls for one: the settings button of the
  // panel sits at the far right of that row.
  const BARRED = panel.bar.present,
    // under a title bar the reset button is up there, left of the settings button
    RESETS = 'reset this timeline: live, at the zoom it is set to'
  panel.el.style.setProperty('--right', BARRED ? '12px' : '0px')
  // px: the controls' row, as tall as a panel's title bar (ui/layout/titlebar); the strip takes the rest of the height
  const CTL = 32
  let CONTROLS = set.controls
  // which of the page's timelines this is. The page that lays the panels out has told the store of them all; a preview
  // is one of its own
  const ME = panel.id ?? 'timeline',
    paramsOf = () => ({ span: set.span, zoom: set.zoom ? 'on' : 'off' }),
    LONG = 'timeline-long'
  const copied = () => (SHOWN || !panel.id ? timelineOf(ME, { title: panel.title, params: paramsOf() }) : null)
  let PARAMS = paramsOf(),
    COPY = copied()
  const OURS = !SHOWN && !panel.timelines.get(ME) // on a page of its own there is nobody else to tell the store of it
  if (OURS)
    panel.timelines.set([
      ...panel.timelines.list,
      timelineOf(ME, { params: PARAMS }),
      ...(panel.form === 'widget' ? [] : [timelineOf(LONG, { params: { span: '30d' } })]),
    ])
  const timeline = (id) => (SHOWN ? COPY : (panel.timelines.get(id) ?? COPY ?? timelineOf(id, { params: PARAMS })))
  /** something of the page to do when the store's state moves, for as long as this view is there */
  const whenever = (fn) => panel.react(fn)
  const SPEEDS = [1, 10, 60, 300] // replay speeds, × real time: offered only while the playhead is behind now
  let SKIP = set.skip // skip=30: minutes the skip buttons jump
  const pg = page(panel, {
    source: 'lib/store.js (the shared clock) · .builder/fleet/archive.json · agent transcripts',
    real: 'real records',
    encoding:
      'a strip of time that ends at now, its right edge: every agent run a rectangle in its project’s colour, in rows that keep apart what ran together · green line = a merge · the playhead rests at now: drag it to move every view · a long strip shows the windows of the shorter ones: drag one to move it',
    time: {
      end: SPAN / MIN,
      rate: 1 / 60,
      ms: (ms) => (ms - A) / MIN,
      label: (m) => `${monthDay(A + m * MIN)} · ${hhmm(A + m * MIN)}`,
    },
    legend: [
      { c: INK.blueSoft, label: 'an agent run, in its project’s colour', shape: 'bar' },
      { c: C.st.done, label: 'merged', shape: 'bar' },
      { c: INK.text, label: 'the moment on show', shape: 'bar' },
    ],
  })

  /** the skip icon streaming players use: an arrow turning back (or forward) round the number of minutes it jumps */
  const jump = (dir) =>
    `<svg class=jump viewBox="0 0 24 24"><g${dir > 0 ? ' transform="translate(24 0) scale(-1 1)"' : ''}><path d="M4 13.5a8 8 0 1 0 8-8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.6 2v7L8 5.5z"/></g><text x="12" y="16.2" text-anchor="middle" font-size="7.5" font-weight="600">${SKIP}</text></svg>`
  /** jump back or forward; forward past now lands on now */
  const skip = (dir) =>
    panel.clock.seek(
      Math.max(S.M0 * MIN, panel.clock.now() + dir * SKIP * MIN) >= panel.clock.live() - 1000
        ? Infinity
        : Math.max(S.M0 * MIN, panel.clock.now() + dir * SKIP * MIN),
    )
  /** the step icon: a chevron with a dot on its outer side — to the task before, or the next one */
  const step = (dir) =>
    `<svg class=step viewBox="0 0 16 16"><g${dir > 0 ? ' transform="translate(16 0) scale(-1 1)"' : ''}><circle cx="3" cy="8" r="1.3"/><path d="M11.5 3.5L7 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`
  // When each task of this project's fleet runs was first picked up, in order. A task's start is not on record: it is
  // placed inside its run the way the Fleet run view places it (lib/forecast.js), so a step lands where its title
  // appears.
  const taskStarts = (d) => {
    const out = []
    for (const ses of d?.sessions ?? [])
      for (const f0 of ses.features) {
        const f = structuredClone(f0),
          seen = new Set()
        place(f, 0, 1)
        for (const r of f.runs)
          for (const x of r.disp)
            if (x.k === 'implement' && x.t != null && !seen.has(x.t)) {
              seen.add(x.t)
              out.push(x.a)
            }
      }
    return out.sort((a, b) => a - b)
  }
  let TASKS = taskStarts(DATA)
  let asking = false,
    missed = false
  async function refresh() {
    if (asking || document.hidden) {
      missed = true
      return
    } // out of sight, or being read already: once more afterwards
    asking = true
    missed = false
    try {
      const [f, a, w] = await Promise.all([panel.data.fleet(), panel.data.activity(), panel.data.work()])
      if (f?.sessions.length && w) {
        take(f, a, w)
        TASKS = taskStarts(f)
      }
    } finally {
      asking = false
    }
    if (missed) refresh()
  }
  panel.data.on('work', refresh) // any project's: the strip shows them all
  panel.on(document, 'visibilitychange', () => {
    if (!document.hidden && missed) refresh()
  })
  /** to the start of the task before the playhead, or of the next one; past the last task, to now */
  const toTask = (dir) => {
    const t = panel.clock.now(),
      to = dir < 0 ? TASKS.findLast((a) => a < t - 2000) : TASKS.find((a) => a > t + 1000)
    if (to != null && to < panel.clock.live() - 1000) panel.clock.seek(to)
    else if (dir > 0) panel.clock.seek(Infinity)
  }
  // now, as far as the strips go: the grid's now, or on a page of its own the end of its run
  const last = () => (panel.clock.shared ? panel.clock.live() : Math.min(B, panel.clock.live()))
  // The agent runs, for the strip: oldest first, each in the first row that is free when it starts (up to `cap` rows;
  // past that it shares the row that frees soonest) — packed once per cap, so a run keeps its row as the window moves.
  function pack(cap) {
    if (packs.has(cap)) return packs.get(cap)
    const ends = [],
      row = new Uint16Array(S.UNITS.length)
    S.UNITS.forEach((u, i) => {
      let r = ends.findIndex((e) => e <= u.a)
      if (r < 0) {
        if (ends.length < cap) r = ends.length
        else {
          r = 0
          for (let j = 1; j < ends.length; j++) if (ends[j] < ends[r]) r = j
        }
      }
      ends[r] = Math.max(ends[r] ?? 0, u.b)
      row[i] = r
    })
    packs.set(cap, row)
    return row
  }

  /**
   * how long a timeline is, as it is said at its right end — so two of them can be told apart; zoomed, a press on it
   * puts it back
   */
  const lengthOf = (t) => {
    const zoomed = t.span !== t.home,
      is = spanName(t.span),
      was = spanName(t.home)
    return {
      zoomed,
      text: zoomed ? `${is} · back to ${was}` : is,
      title: zoomed ? `show ${was} again` : `this timeline shows ${is}`,
    }
  }
  const unzoom = (id) => {
    const t = timeline(id)
    if (!SHOWN) panel.timelines.zoom(id, { span: t.home, end: t.end })
  }
  const stripsOf = (panel) =>
    strips(S, {
      panel,
      SHOWN,
      B,
      BARRED,
      RESETS,
      CONTROLS,
      HEAD: set.head,
      ZOOM: set.zoom,
      FOLLOW: set.follow,
      GRAB: set.grab,
      STEPS: set.steps,
      PACES: set.speeds,
      DRAW: set.draw,
      TICKS: set.merges,
      HIDDEN: set.hide,
      ME,
      timeline,
      whenever: (fn) => panel.react(fn),
      SPEEDS,
      SKIP,
      jump,
      skip,
      step,
      toTask,
      last,
      pack,
      lengthOf,
      unzoom,
    })

  let draws = [],
    ends = [] // what the strips that are up have asked of the panel: it ends with them, when others take their place
  // under a title bar both are up there, left of the settings button
  whenever(() => {
    const l = lengthOf(timeline(ME))
    pg.tools([
      { text: l.text, title: l.title, lit: l.zoomed, off: !l.zoomed, run: () => unzoom(ME) },
      {
        icon: RESET,
        title: RESETS,
        run: () => {
          if (!SHOWN) panel.timelines.reset(ME)
        },
      },
    ])
  })
  function build() {
    for (const end of ends) end()
    ends = []
    draws = []
    pg.chart.replaceChildren()
    const kept = (name) => ({
        value: (...a) => {
          const end = panel[name](...a)
          ends.push(end)
          return end
        },
      }),
      { strip } = stripsOf(
        Object.create(panel, Object.fromEntries(['on', 'react', 'observe', 'cleanup'].map((k) => [k, kept(k)]))),
      )
    if (panel.form === 'widget') {
      const el = document.createElement('div')
      pg.chart.append(el)
      draws.push(strip(el))
    } else
      for (const [h, name] of /** @type {[number, string][]} */ ([
        [16, 'strip 16 px — the default: shades'],
        [40, 'strip 40 px — a small chart'],
        [72, 'strip 72 px'],
      ])) {
        const box = document.createElement('div'),
          el = document.createElement('div')
        box.innerHTML = `<p class=tl-cap>${name} · controls ${CONTROLS}</p>`
        el.style.height = h + (CONTROLS === 'none' ? 0 : CTL) + 'px'
        box.append(el)
        pg.chart.append(box)
        draws.push(strip(el))
      }
    if (panel.form !== 'widget') {
      // and a long one that goes under it
      const box = document.createElement('div'),
        el = document.createElement('div')
      box.innerHTML =
        '<p class=tl-cap>a longer one · 40 px — the last 30 days, with the window of the timeline above: drag it, or its edge</p>'
      el.style.height = '40px'
      box.append(el)
      pg.chart.append(box)
      draws.push(strip(el, LONG, { controls: 'none', head: 'show' }))
    }
  }
  build()
  panel.changes((to) => {
    set = to
    CONTROLS = set.controls
    SKIP = set.skip
    PARAMS = paramsOf()
    COPY = copied()
    if (OURS)
      panel.timelines.set(panel.timelines.list.map((t) => (t.id === ME ? timelineOf(ME, { params: PARAMS }) : t)))
    build()
    for (const d of draws) d() // in the same frame: nothing is seen to go
  })
  panel.keys(
    (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopImmediatePropagation()
        ;(e.shiftKey ? toTask : skip)(e.key === 'ArrowLeft' ? -1 : 1)
      } else if (e.key === ' ' && e.target.tagName !== 'INPUT') {
        e.preventDefault()
        e.stopImmediatePropagation()
        panel.clock.playing ? panel.clock.pause() : panel.clock.play()
      }
    },
    { first: true },
  )
  pg.onFrame(() => {
    for (const d of draws) d()
    const now = panel.clock.now(),
      busy = busyAt(now)
    pg.stats([
      ['the moment on show', `${monthDay(now)} · ${clockSeconds(now)}`],
      ['behind now', panel.clock.live() - now < 1500 ? 'live' : `${Math.round((panel.clock.live() - now) / MIN)} min`],
      [
        'into the run',
        `${Math.max(0, Math.floor((now - SES.a) / 3600000))} h ${String(Math.max(0, Math.floor(((now - SES.a) % 3600000) / MIN))).padStart(2, '0')} m`,
      ],
      ['agents working', String(busy)],
      // of this run's own: the strip has every run's merges on it
      ['merged so far', `${SES.features.filter((f) => !f.open && f.b <= now).length} of ${SES.features.length}`],
    ])
  })
}
