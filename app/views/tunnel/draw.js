// Looking down time. This began as the Session helix (07, since removed) seen from straight above and made flat: time
// is wound into one unbroken coil, a turn per hour (or per day, or per week), read clockwise from the top like a clock
// face — a coil and not separate rings, so that the hand at now and the arcs being drawn go round smoothly, with no
// step at the top. The centre is the latest moment on screen and the outer edge the earliest, so as time passes the
// coil leaves the centre and travels outward past the viewer — flying down a tunnel that is being built at its far end.
//
// What is drawn is all the agent work on this machine (from the monitor, lib/api.js: every Claude transcript
// under ~/.claude/projects — monitor/collect/work.mjs): the sessions you ran yourself, headless builder runs, and every
// agent either of them sent out, in every project. Every unit of work is an arc of its own, as long as it ran, in a
// band of its own across the coil's thickness — so there is one band while one agent is working and ten while ten are,
// and the arcs sit apart like the sessions on that helix instead of end to end like a bar. A band is a chart of its
// own: its thickness follows the tool calls a minute that unit was making, so a run that is only waiting on its agents
// is a thread and an agent hard at work is a full band. Only times and counts are read, never any text.
//
// That is the "line" drawing. The other, "fill" (the buttons at the top, or ?mode=fill), does not draw units apart:
// wherever anything was working, the coil is filled across its whole thickness, shared out between the colours by
// how many units of each were out at that moment — three implementers and one review are three quarters green and
// a quarter pink. Where nothing was working the coil stays empty.
//
// It is watched live or after the fact:
//   · live — the hand is the clock on the wall; the server re-reads the transcripts that have grown and the view
//     takes them in as the monitor reads them. The view opens live.
//   · replay — press replay to watch the stretch on screen from its start to now: a month in half a minute. The
//     tunnel is held still at the present while the hand plays through it, so the stretch builds from the outer edge
//     in to the centre; a replay that catches up with the clock goes back to live. Dragging the scrubber instead
//     flies: the view travels with the hand.
//
// The view always follows now and looks back over some length of time — its range: anything from a few hours to
// ten weeks. The wheel zooms the range smoothly; today / this week / this month / this fleet / all are shortcuts
// that set it to reach back exactly that far (?p=week, or a length: ?p=25h). The coil widens toward the viewer, as
// in a tunnel. How long one lap is follows the range unless one is picked (?lap=3h): an hour a lap up to two days
// on screen, a day a lap beyond that.
//
// Past now only what a running fleet could have known is drawn, in grey and thinner (lib/forecast.js): the stages
// a feature has left, the build cut into one piece per task once the plan is written, and a ring where the merge is
// expected. That part comes from one project's fleet records (the one the dashboard is looking at), which are only
// as fresh as their last export.
// Flat canvas that always exactly fills its container: the outer edge of the tunnel is at the container's corners,
// so the coil runs off its sides and the clock face sits along its edge.
import { plate } from '../../ui/chart/tag.js'
import { C, INK, fade } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { select } from '../../ui/primitive/select/select.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import { label, estimates, place, predict } from '../../lib/forecast.js'
import { TAU, bands } from '../../lib/tunnel.js'
import { clock as hhmm, duration, monthDay } from '../../lib/text.js'
import { HOUR } from '../../schema/units.js'
import { tips } from './tip.js'
import { painter } from './paint.js'
import { spiral } from './spiral.js'

export async function mount(panel) {
  const S = {} // what changes while it is on show, and more than one of its files reads
  const set = panel.options,
    GREY = INK.grey76,
    BG = C.bg
  const [FLEET, WORK] = await Promise.all([panel.data.fleet({ besides: true }), panel.data.work()])
  if (!WORK) throw new Nothing('The monitor has no work on record yet.\nIs it running? npm run dev:all')

  // Time is hours from a local midnight, counted back from the coming midnight, so today sits exactly on the clock face
  // (a clock change earlier in the record shifts those days by an hour). The axis ends at that midnight.
  const dayN = new Date()
  dayN.setHours(24, 0, 0, 0)
  const N = (WORK.days + 1) * 24,
    A = +dayN - N * HOUR
  const wall = () => (Date.now() - A) / HOUR
  const at = (h) => new Date(A + h * HOUR)
  const date = (h) => monthDay(at(h))
  const clock = (h) => hhmm(at(h))
  const ampm = (h, min = true) => {
    const d = at(h),
      hr = d.getHours()
    return `${hr % 12 || 12}${min ? ':' + String(d.getMinutes()).padStart(2, '0') : ''}${hr < 12 ? 'a' : 'p'}${min ? 'm' : ''}`
  }
  const dur = (h) => duration(h * 60)

  // The fleet's own records, for what is still expected of a running fleet and for merges. Estimates are made per
  // session, from the features that had landed before it began (as in 16), while times are still in ms.
  const FEATS = (FLEET?.sessions ?? []).flatMap((s) => s.features)
  FEATS.forEach(label)
  const SESS = (FLEET?.sessions ?? []).map((s) => {
    const before = FEATS.filter((f) => f.b <= s.a),
      others = FEATS.filter((f) => !s.features.includes(f))
    return {
      a: (s.a - A) / HOUR,
      b: (s.b - A) / HOUR,
      feats: s.features,
      est: estimates(before.length >= 5 ? before : others, HOUR),
    }
  })
  for (const f of FEATS) place(f, A, HOUR)

  // Every unit of work is one arc: a stretch of a session you ran, of a headless run, or of an agent either sent out.
  const BIN = WORK.bin / HOUR,
    REST = 3 / 60 // BIN: tool calls are counted per half minute · REST: how long a band stays free before it is reused
  const KINDS = [
    { id: 'session', name: 'your session', c: INK.grey77 },
    { id: 'run', name: 'headless run', c: LANE.build },
    { id: 'audit', name: 'audit', c: KIND.audit },
    { id: 'implement', name: 'implement', c: KIND.implement },
    { id: 'review', name: 'review', c: KIND['task-review'] },
    { id: 'fix', name: 'fix round', c: KIND.fix },
    { id: 'walk', name: 'walk', c: KIND.walk },
    { id: 'other', name: 'other agent', c: INK.grey54 },
  ]
  const kindOf = (u) => (u.k === 'agent' ? (KINDS.some((k) => k.id === u.role) ? u.role : 'other') : u.k)
  S.UNITS = []

  S.PROJECTS = []

  let PCOLOR = []

  S.PEAK = 1

  let exported = ''
  /** tool calls a minute a unit was making around hour t, over a stretch `win` hours long */
  const rate = (u, t, win) => {
    const n = u.cum.length - 1,
      lo = Math.max(0, Math.min(n, Math.round((t - win / 2 - u.a) / BIN))),
      hi = Math.max(lo + 1, Math.min(n, Math.round((t + win / 2 - u.a) / BIN)))
    return hi > n ? 0 : (u.cum[hi] - u.cum[lo]) / ((hi - lo) * BIN * 60)
  }
  function take(work) {
    exported = work.exported
    S.PROJECTS = work.projects
    const at0 = Date.parse(work.exported)
    S.UNITS = work.units
      .filter((u) => u.n > 0 || u.b - u.a >= 120000)
      .map((u) => {
        // a transcript opened and left is not work
        const a = (u.a - A) / HOUR,
          b = Math.max((u.b - A) / HOUR, a + 30 / 3600),
          cum = new Uint32Array(Math.ceil((b - a) / BIN) + 2)
        for (let i = 0; i < u.bins.length; i += 2) cum[Math.min(cum.length - 1, u.bins[i] + 1)] += u.bins[i + 1]
        for (let i = 1; i < cum.length; i++) cum[i] += cum[i - 1]
        // open: its transcript was still being written when this was read
        return { ...u, a, b, cum, kind: kindOf(u), open: at0 - u.b < 180000 }
      })
    // Each unit gets a band of its own for as long as it runs. Work that overlaps, or follows within a few minutes,
    // shares one set of bands — however many it took at its busiest — so units never sit end to end.
    for (let i = 0; i < S.UNITS.length;) {
      let j = i + 1,
        end = S.UNITS[i].b
      while (j < S.UNITS.length && S.UNITS[j].a < end + REST) end = Math.max(end, S.UNITS[j++].b)
      const set = S.UNITS.slice(i, j),
        nb = bands(set, REST)
      for (const u of set) u.nb = nb
      i = j
    }
    // the busiest a unit gets, give or take: a full-thickness band is this many calls a minute or more
    const v = []
    for (const u of S.UNITS)
      for (let t = u.a; t < u.b; t += 2 / 60) {
        const x = rate(u, t, 2 / 60)
        if (x > 0) v.push(x)
      }
    v.sort((p, n) => p - n)
    S.PEAK = v[Math.floor(v.length * 0.95)] || 1
    // projects by how much was done in them: the busiest eight get a colour of their own
    const calls = S.PROJECTS.map(() => 0)
    for (const u of S.UNITS) calls[u.p] += u.n
    const rank = calls.map((n, i) => i).sort((p, n) => calls[n] - calls[p])
    PCOLOR = S.PROJECTS.map((_, i) => C.cat[rank.indexOf(i)] ?? INK.grey54)
    PRANK = rank.filter((i) => calls[i] > 0)
    tally()
    // the stretches in which anything at all was working, joined up — what lies between two of them is a gap
    BUSY = []
    for (const u of S.UNITS) {
      // in order of when they began
      const b = u.open ? Infinity : u.b,
        last = BUSY.at(-1) // work still going when last read is taken to be going still
      if (last && u.a <= last[1]) last[1] = Math.max(last[1], b)
      else BUSY.push([u.a, b])
    }
  }
  let BUSY = []
  /**
   * the gap that hour t falls in — nothing working from a to b (either may be unknown: null) — or null if something was
   * working then
   */
  function gapAt(t) {
    let lo = 0,
      hi = BUSY.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (BUSY[m][0] <= t) lo = m + 1
      else hi = m
    } // lo: the first stretch that begins after t
    if (lo && BUSY[lo - 1][1] > t) return null
    return { a: lo ? BUSY[lo - 1][1] : null, b: lo < BUSY.length ? BUSY[lo][0] : null }
  }
  /** the hover card for a gap: how long nothing was working, and between when */
  function gapCard(t) {
    const g = gapAt(t)
    if (!g) return null
    const open = g.b == null || g.b > S.NOW,
      b = open ? S.NOW : g.b,
      when = (h) => `${date(h)} · ${clock(h)}`
    if (g.a == null) return card('Nothing working', 'before the first work on record', [['until', open ? '' : when(b)]])
    return card('Nothing working', open ? 'a gap that is still open' : 'a gap between two stretches of work', [
      ['gap', dur(b - g.a) + (open ? ' so far' : '')],
      ['from', when(g.a)],
      ['until', open ? (LIVE ? 'now' : 'this moment') : when(b)],
    ])
  }
  let PRANK = [],
    COLOR = set.c
  const colorOf = (u) => (COLOR === 'project' ? PCOLOR[u.p] : KINDS.find((k) => k.id === u.kind).c)
  // How the work is drawn: "line" — every unit an arc of its own — or "fill" — the coil filled with the colours of
  // what was working, each by its share. The fill reads a tally: for every colour, how many units of it were out,
  // summed along time in steps of BIN, so that the share of any stretch is two look-ups.
  S.MODE = set.mode

  S.SHADES = []

  let CUM = new Float64Array(0)
  const OTHERS = INK.grey54
  function tally() {
    const proj = COLOR === 'project',
      top = PRANK.slice(0, 8)
    S.SHADES = proj
      ? top
          .map((i) => ({ c: PCOLOR[i], name: S.PROJECTS[i] }))
          .concat(S.PROJECTS.length > top.length ? [{ c: OTHERS, name: 'other projects' }] : [])
      : KINDS.map((k) => ({ c: k.c, name: k.name }))
    for (const k of S.SHADES) k.rgb = [1, 3, 5].map((i) => parseInt(k.c.slice(i, i + 2), 16))
    const K = S.SHADES.length,
      nb = Math.ceil(N / BIN),
      sum = new Float64Array((nb + 1) * K)
    for (const u of S.UNITS) {
      // a project outside the busiest eight is one of the others, the last shade
      const k = proj ? (top.indexOf(u.p) + K) % K : KINDS.findIndex((x) => x.id === u.kind)
      const a = Math.max(0, u.a),
        b = Math.min(N, u.open ? N : u.b) // work still going when last read is taken to be going still
      for (let i = Math.floor(a / BIN), e = Math.min(nb - 1, Math.floor(b / BIN)); i <= e; i++)
        sum[(i + 1) * K + k] += Math.max(0, Math.min(b, (i + 1) * BIN) - Math.max(a, i * BIN))
    }
    for (let i = K; i < sum.length; i++) sum[i] += sum[i - K]
    CUM = sum
  }
  /** into out: for each colour, how many units of it were out on average between hours a and b; returns their sum */
  function shares(a, b, out) {
    const K = S.SHADES.length,
      nb = CUM.length / K - 1,
      xa = Math.max(0, Math.min(nb, a / BIN)),
      xb = Math.max(0, Math.min(nb, b / BIN))
    const ia = Math.min(nb - 1, Math.floor(xa)),
      ib = Math.min(nb - 1, Math.floor(xb)),
      fa = xa - ia,
      fb = xb - ib,
      len = Math.max(b - a, 1e-9)
    let all = 0
    for (let k = 0; k < K; k++) {
      const pa = CUM[ia * K + k],
        pb = CUM[ib * K + k]
      all += out[k] = Math.max(0, pb + (CUM[(ib + 1) * K + k] - pb) * fb - pa - (CUM[(ia + 1) * K + k] - pa) * fa) / len
    }
    return all
  }
  take(WORK)

  /**
   * What could be said at hour T about the fleet session that is running: per unfinished feature the stages left, and
   * when it should all be done.
   */
  function ahead(T) {
    const s = SESS.find((s) => T >= s.a && T < s.b)
    if (!s) return null
    const list = []
    let free = T,
      end = T
    for (const f of s.feats) {
      if (T >= f.b) continue
      const p = predict(f, T, s.est, T < f.a ? free : T) // a queued feature starts when the build lane frees up
      free = Math.max(free, p.segs.findLast((g) => g.label === 'build')?.b ?? T)
      list.push({ f, p })
      end = Math.max(end, p.end)
    }
    return { s, list, end }
  }
  /**
   * where expected work is drawn: in the bands just inside the ones in use at T, one per feature — { j: the first, nl:
   * bands across the coil }
   */
  function aheadLanes(T, n) {
    let top = -1,
      nb = 1
    for (const u of S.UNITS) {
      if (u.a > T) break
      if (u.b > T) {
        top = Math.max(top, u.band)
        nb = u.nb
      }
    }
    return { j: top + 1, nl: Math.max(nb, top + 1 + n) }
  }

  // The range: how far back the view looks, in hours — it always ends at now. SPAN is where it has been sent and
  // SPANNOW where it is on screen, gliding there. The wheel sets any length; a shortcut (PRESET) is a range that keeps
  // reaching back to the same moment as time goes on: the start of today, of this week (Monday), of this month, of the
  // fleet session that is running (or the last that ran), or of the record.
  const lengthName = (h) => (h < 47.5 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`)
  const ZOOM = [3, 1680],
    zoomed = (h) => Math.max(ZOOM[0], Math.min(ZOOM[1], h)) // hours: how far the wheel goes
  const PRESETS = [
    { id: 'day', name: 'today' },
    { id: 'week', name: 'this week' },
    { id: 'month', name: 'this month' },
    { id: 'fleet', name: 'this fleet' },
    { id: 'all', name: 'all' },
  ]
  /** the hour a shortcut reaches back to, as things are at hour T */
  function startOf(id, T) {
    if (id === 'all') return 0
    if (id === 'fleet') {
      const s = SESS.find((s) => T >= s.a && T < s.b) ?? SESS.findLast((s) => s.a <= T)
      if (s) return s.a
    } // no fleet on record: today
    const d = at(Math.min(T, N - 1e-6)),
      day = new Date(
        d.getFullYear(),
        d.getMonth(),
        id === 'week' ? d.getDate() - ((d.getDay() + 6) % 7) : id === 'month' ? 1 : d.getDate(),
      )
    return (+day - A) / HOUR
  }
  const spanOf = (id, T) => zoomed(T - startOf(id, T))
  const gearFor = (h) => (h <= 8 ? 2 : h <= 48 ? 3 : h <= 400 ? 4 : 5) // the playback speed that suits a range
  let PRESET = typeof set.p === 'string' ? set.p : null // a shortcut, or a length in hours
  let SPAN = PRESET ? spanOf(PRESET, wall()) : zoomed(set.p),
    SPANNOW = SPAN
  // One lap of the coil: as long as the range calls for (auto) — an hour up to two days on screen, a day beyond, with
  // some slack either side of that so it does not flip back and forth — or the length that was picked (?lap=3h).
  const LAPS = [
    { id: '1', name: '1 h' },
    { id: '3', name: '3 h' },
    { id: '6', name: '6 h' },
    { id: '12', name: '12 h' },
    { id: '24', name: '1 d' },
    { id: '168', name: '1 w' },
  ]
  const autoLap = (h, was) => (was === 24 ? (h < 42 ? 1 : 24) : was === 1 ? (h > 54 ? 24 : 1) : h <= 48 ? 1 : 24)
  let LAPSEL = set.lap // what was picked
  S.LAP = LAPSEL === 'auto' ? autoLap(SPAN) : LAPSEL

  let LAPFROM = S.LAP

  let lapFade = 1 // LAP: the lap in use · a change of lap fades from the old picture to the new (draw)
  // a week ring begins on a Monday: how far into its week the first midnight is
  const WOFF = ((at(0).getDay() + 6) % 7) * 24,
    WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  S.OFF = 0

  const pg = page(panel, {
    source:
      'every Claude transcript under ~/.claude/projects (times and tool-call counts only) · .builder/fleet/archive.jsonl for what a fleet has left',
    real: `real records · this machine, the last ${WORK.days} days`,
    encoding:
      'the centre is the latest moment, the outer edge the earliest · one turn = an hour, a day or a week, clockwise from the top · every arc is one unit of work — a session of yours, a headless run, or an agent sent out — in a band of its own, as long as it ran · more bands = more agents out at once · thickness = how hard it was working: tool calls a minute · grey past now = expected of a running fleet · scroll zooms time, from hours to months · live follows the clock; replay plays the stretch on screen from its start',
    time: {
      end: N,
      rate: 1 / 3600,
      speeds: [1, 60, 600, 3600, 21600, 86400],
      speedNames: ['real time', '1 min/s', '10 min/s', '1 h/s', '6 h/s', '1 day/s'],
      speed: gearFor(SPAN),
      speedMenu: true,
      start: Math.min(N, wall()),
      ms: (ms) => (ms - A) / HOUR,
      label: (h) => `${date(Math.min(h, N - 1e-6))} · ${clock(h)}${LIVE ? ' · live' : ''}`,
    },
    legend: [],
  })
  // every choice is a Select (ui/primitive/select): a row of buttons here, a dropdown in a grid cell's title bar
  const group = (title, items, on, label = '') =>
    select(null, { title, label, options: items.map((v) => ({ id: v.id, name: v.name })), onPick: on })
  // The range: the shortcuts, and — when the range is one the wheel set — its length, so it always says what is on
  // screen.
  const range = group('range: how far back the view looks, up to now — scroll on the chart to zoom it', PRESETS, (id) =>
    pickRange(id),
  )
  let ranged = null
  const mark = () => {
    const name = PRESET ?? 'last ' + lengthName(SPAN)
    if (name === ranged) return
    ranged = name
    range.set({ options: PRESET ? PRESETS : [{ id: 'zoom', name }, ...PRESETS], value: PRESET ?? 'zoom' })
  }
  /** a shortcut was picked: the range reaches back to its start, and keeps doing so */
  function pickRange(id) {
    if (!PRESETS.some((x) => x.id === id)) return
    reach(id)
  }
  /** a shortcut, or a length in hours */
  function reach(p) {
    PRESET = typeof p === 'string' ? p : null
    SPAN = PRESET ? spanOf(PRESET, S.HELD ?? S.NOW) : zoomed(p)
    mark()
    press(flat.querySelector(`.spds button[data-g="${gearFor(SPAN)}"]`)) // each range opens at a speed that suits it
  }

  // Live or replay. Live: the hand is the clock on the wall. Anything that moves time by hand — the scrubber, play,
  // a speed, space, R — is a replay; one that catches up with the clock goes back to live.
  let LIVE = true

  let auto = false

  // HELD: the moment a replay's stretch ends at — the tunnel is held still there while the hand plays through it
  S.HELD = null
  const modes = pg.choice({
    options: [
      ['live', '● live', 'follow the clock: what is happening now'],
      ['replay', 'replay ▸', 'watch the stretch of time on screen from its start'],
    ],
    value: '',
    pick(m) {
      if (m === 'live') setLive(true)
      else replay()
    },
  })
  const flat = pg.chart.closest('.flat'),
    playBtn = flat.querySelector('.scrub button')
  const setLive = (on) => {
    LIVE = on
    if (on) S.HELD = null
    modes.set({ value: on ? 'live' : S.HELD != null ? 'replay' : '' })
  }
  const press = (el) => {
    auto = true
    el?.click()
    auto = false
  } // a click of our own, not the viewer's
  function replay() {
    const t = wall()
    S.HELD = t
    setLive(false)
    pg.seek(Math.max(0, t - SPAN))
    press(flat.querySelector(`.spds button[data-g="${gearFor(SPAN)}"]`))
    if (playBtn.textContent === '▶') press(playBtn)
  }
  flat.querySelector('.scrub').addEventListener('click', (e) => {
    if (auto || !e.target.closest('button')) return
    setLive(false)
    // picking a speed means play at it — never a speed chosen on a clock that stays stopped
    if (e.target.closest('.spds') && playBtn.textContent === '▶') press(playBtn)
  })
  flat.querySelector('.scrub input').addEventListener('input', () => {
    S.HELD = null
    setLive(false)
  }) // scrubbing by hand flies with the hand again
  panel.keys((e) => {
    if (e.target.tagName !== 'INPUT' && [' ', 'r', 'R'].includes(e.key)) setLive(false)
  })
  setLive(!panel.clock.shared) // on a grid's shared clock it shows that moment; on its own it follows the wall clock

  // What an arc's colour says: the kind of work (as in the other fleet views), or the project it was done in.
  const tint = group(
    'what colour says',
    [
      { id: 'kind', name: 'by kind' },
      { id: 'project', name: 'by project' },
    ],
    (id) => {
      COLOR = id
      tally()
      legend()
    },
  )
  // How it is drawn: every unit a line of its own, or the coil filled with the colours of what was working.
  const draws = group(
    'line: every unit of work is an arc of its own · fill: the whole coil is filled with the colours of what was working, each by its share',
    [
      { id: 'line', name: 'line' },
      { id: 'fill', name: 'fill' },
    ],
    (id) => {
      S.MODE = id
      S.HOVER = null
      legend()
    },
  )
  const legend = () => {
    const items =
      COLOR === 'project'
        ? PRANK.slice(0, 8)
            .map((i) => ({ c: PCOLOR[i], label: S.PROJECTS[i], shape: 'bar' }))
            .concat(PRANK.length > 8 ? [{ c: INK.grey54, label: `${PRANK.length - 8} more`, shape: 'bar' }] : [])
        : KINDS.map((k) => ({ c: k.c, label: k.name, shape: 'bar' }))
    items.push(
      {
        c: GREY,
        label:
          S.MODE === 'fill' ? 'share of the coil = share of the units working' : 'thicker = more tool calls a minute',
        shape: 'sq soft',
      },
      { c: C.st.done, label: 'merged', shape: '' },
      { c: GREY, label: 'expected of a running fleet', shape: 'bar' },
      { c: C.st.done, label: 'estimated merge', shape: 'ring' },
    )
    pg.legend(items)
    tint.set({ value: COLOR })
    draws.set({ value: S.MODE })
  }
  // how long one lap of the coil is: auto, which follows the range, or a length of its own
  const lapName = (h) => LAPS.find((l) => +l.id === h)?.name ?? `${h} h`
  const laps = group(
    'lap: how much time one turn of the coil is — auto picks it to suit the range',
    [],
    (id) => {
      LAPSEL = id === 'auto' ? 'auto' : +id
      markLap()
    },
    'lap',
  )
  const markLap = () =>
    laps.set({
      options: [{ id: 'auto', name: LAPSEL === 'auto' ? `auto · ${lapName(S.LAP)}` : 'auto' }, ...LAPS],
      value: String(LAPSEL),
    })
  const lapTag = Object.assign(document.createElement('span'), { textContent: 'lap', title: laps.el.title })
  lapTag.style.cssText = 'font-size:11px;color:var(--dim);margin:0 -2px 0 4px'
  // on a grid the shared clock decides the moment: live and replay belong to its timeline
  pg.put(draws, ...(panel.clock.shared ? [] : [modes]), range, lapTag, laps, tint)
  mark()
  markLap()
  legend()
  panel.changes((to, was) => {
    if (to.p !== was.p || (PRESET && PRESET !== to.p)) reach(to.p)
    if (to.c !== COLOR) {
      COLOR = to.c
      tally()
    }
    S.MODE = to.mode
    S.HOVER = null
    LAPSEL = to.lap
    markLap()
    legend()
  })
  const { smooth, marksOf, lineOf, flown, cv, ctx, seen, turns, point, arc, flushArcs, soak, ribbon, SH, flood } =
    spiral(S, { panel, BIN, rate, colorOf, shares, WOFF, pg })
  const text = (s, x, y, color, font = '11px ui-sans-serif, system-ui, sans-serif') => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.fillText(s, x, y)
  }
  /** a label that sits over the drawing: on a small rounded plate, so it reads against whatever passes under it */
  const PLATE = 5
  const pill = (s, x, y, color) => {
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    const w = ctx.measureText(s).width
    plate(ctx, x - w / 2 - PLATE, y - 8.5, w + PLATE * 2, 17, { r: 6, fill: fade(INK.plate, 0.92) })
    ctx.fillStyle = color
    ctx.fillText(s, x, y + 0.5)
  }

  function draw(T) {
    const real = Math.min((performance.now() - S.lastReal) / 1000, 0.1)
    S.lastReal = performance.now()
    S.NOW = T
    S.FC = ahead(T)
    S.FCL = S.FC && aheadLanes(T, S.FC.list.length)
    ctx.clearRect(0, 0, S.W, S.H)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineCap = 'butt'
    if (PRESET) SPAN = spanOf(PRESET, S.HELD ?? T) // a shortcut keeps reaching back to the same moment
    // the zoom eases toward where it was sent, evenly in the sense that matters: each step the same share longer or
    // shorter
    SPANNOW =
      Math.abs(Math.log(SPAN / SPANNOW)) < 1e-4
        ? SPAN
        : SPANNOW * Math.exp(Math.log(SPAN / SPANNOW) * (1 - Math.exp(-real * 7)))
    const lap = LAPSEL === 'auto' ? autoLap(SPAN, S.LAP) : LAPSEL
    if (lap !== S.LAP) {
      LAPFROM = S.LAP
      S.LAP = lap
      lapFade = 0
      markLap()
    }
    if (lapFade < 1) {
      // the lap has just changed: the picture with the old lap fades out under the one with the new
      lapFade = Math.min(1, lapFade + real / 0.35)
      const e = smooth(lapFade)
      if (e < 1) {
        S.cur = flown(T, SPANNOW, LAPFROM)
        paint(T, 1 - e)
      }
      S.cur = flown(T, SPANNOW)
      paint(T, e)
    } else {
      S.cur = flown(T, SPANNOW)
      paint(T, 1)
    }
    // the centre: the moment it is
    const big = S.RC >= 34
    text(
      date(Math.min(T, N - 1e-6)),
      S.CX,
      S.CY - (big ? 7 : 5),
      C.text,
      `600 ${big ? 13 : 10}px ui-sans-serif, system-ui, sans-serif`,
    )
    text(ampm(T), S.CX, S.CY + (big ? 9 : 6), C.dim, `${big ? 11.5 : 9}px ui-sans-serif, system-ui, sans-serif`)
  }
  /**
   * now: a hand at angle th across the turn that is being built — p hours of time deep — with its trail and the circle
   * on its outer end
   */
  function hand(T, th, p, rho) {
    const hx = Math.sin(th),
      hy = -Math.cos(th),
      r1 = Math.max(S.RC, rho(T + p)),
      r2 = Math.min(S.RM, rho(T))
    // behind it a trail that fades out: the same angle all the way across, so it is short near the centre and long near
    // the edge
    const TRAIL = 0.42,
      h0 = th - TAU / 4,
      trail = ctx.createConicGradient(h0 - TRAIL, S.CX, S.CY)
    trail.addColorStop(0, fade(INK.text, 0))
    trail.addColorStop(TRAIL / TAU, fade(INK.text, 0.2))
    trail.addColorStop(Math.min(1, TRAIL / TAU + 1e-4), fade(INK.text, 0))
    ctx.fillStyle = trail
    // its edges are the coil's own lines — the one the hand's end is drawing, and the turn inside it — not circles
    const back = (i) => (TRAIL * (24 - i)) / 24
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const d = back(i),
        r = Math.min(S.RM, rho(T - (p * d) / TAU))
      ctx.lineTo(S.CX + Math.sin(th - d) * r, S.CY - Math.cos(th - d) * r)
    }
    for (let i = 24; i >= 0; i--) {
      const d = back(i),
        r = Math.max(S.RC, rho(T + p - (p * d) / TAU))
      ctx.lineTo(S.CX + Math.sin(th - d) * r, S.CY - Math.cos(th - d) * r)
    }
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = fade(INK.text, 0.22)
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(S.CX + hx * S.RC, S.CY + hy * S.RC)
    ctx.lineTo(S.CX + hx * r1, S.CY + hy * r1)
    ctx.stroke()
    ctx.strokeStyle = INK.text
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(S.CX + hx * r1, S.CY + hy * r1)
    ctx.lineTo(S.CX + hx * r2, S.CY + hy * r2)
    ctx.stroke()
    ctx.fillStyle = INK.text
    ctx.beginPath()
    ctx.arc(S.CX + hx * r2, S.CY + hy * r2, 3.5, 0, TAU)
    ctx.fill() // the hand's outer end
  }
  const { paint } = painter(S, {
    GREY,
    BG,
    at,
    date,
    ampm,
    SESS,
    WOFF,
    WEEKDAY,
    marksOf,
    lineOf,
    ctx,
    seen,
    turns,
    point,
    arc,
    flushArcs,
    soak,
    ribbon,
    flood,
    text,
    PLATE,
    pill,
    hand,
  })

  // The wheel zooms time: in toward the last few hours, out toward a month and more, through every length in between.
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      PRESET = null // a range of the viewer's own, from here
      SPAN = zoomed(SPAN * Math.exp((e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0016))
      mark()
    },
    { passive: false },
  )

  // Hover: the point is read back as a moment and a lane, and whatever was running there is named.
  tips(S, { panel, date, clock, dur, KINDS, rate, gapCard, shares, pg, cv, SH })
  let asking = false
  async function refresh() {
    if (asking || document.hidden) return
    asking = true
    const w = await panel.data.work()
    if (w && w.exported !== exported) take(w)
    asking = false
  }
  // the first answer is whatever was on disk; asking sets the server reading, so the second, a few seconds on, is
  // current
  panel.data.on('work', refresh)

  let shown = ''
  pg.onFrame((t) => {
    mark()
    const now = wall()
    if (now >= N) return panel.restart('a new day') // past midnight: the axis starts again from the new day
    // a replay that has caught up with the clock. On a dashboard the moment is always the shared clock's: at the live
    // edge it is not to let go of it
    if (!panel.clock.shared && !LIVE && t >= now) setLive(true)
    const T = LIVE ? now : t
    if (LIVE) {
      pg.seek(T)
      // Live is never paused. The page's own clock stops itself when a step carries it past the end of the day — a fast
      // speed does that in one frame late in the evening — and left stopped, the next speed picked would do nothing.
      if (playBtn.textContent === '▶') press(playBtn)
    }
    // work that was still going when last read is taken to be going still
    for (const u of S.UNITS) if (u.open && u.b <= now) u.b = now + 1 / 3600
    draw(T)
    const out = []
    for (const u of S.UNITS) {
      if (u.a > T) break
      if (u.b > T) out.push(u)
    }
    const names = [...new Set(out.map((u) => S.PROJECTS[u.p]))],
      kinds = [...new Set(out.map((u) => KINDS.find((k) => k.id === u.kind).name))]
    const rows = [
        ['agents working', out.length || 'none', out.length ? C.st.running : undefined],
        ['in', names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') : '—'],
        ['doing', kinds.slice(0, 4).join(', ') || '—'],
        ['fleet expected done', S.FC ? `${date(S.FC.end)} · ${clock(S.FC.end)}` : '—'],
        [
          'one turn',
          S.cur.turn === 1
            ? 'an hour'
            : S.cur.turn === 24
              ? 'a day'
              : S.cur.turn === 168
                ? 'a week'
                : S.cur.turn + ' hours',
        ],
      ].slice(panel.form === 'widget' ? 5 : 0),
      // in a grid cell's title bar none are shown: the bar has the view's choices, and that is enough there
      key = JSON.stringify(rows)
    if (key !== shown) {
      shown = key
      pg.stats(rows)
    }
    if (S.pointer) pg.retip()
  })
}
