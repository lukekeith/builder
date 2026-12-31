// Time trends. The same record as the Time tunnel — all the agent work on this machine — and the same way of
// looking: down time, from now. The centre is now and every circle a round time before it, the earliest at the
// corners of the page, so the picture fills whatever it is given; zooming flies in and out of time, the circles
// widening toward the viewer and fading in and out as there is room for them. But time is not wound into a coil
// here: it runs straight out from the centre, and the circles are moments.
//
// Every kind of work — your session, headless run, audit, implement, review, fix round, walk, other agent, in the
// colours of the tunnel — is one trend line: a hairline straight out from the centre, always in the same direction.
// (Switched at the top, a line is a project instead.) Every data point on it is a slice of time, drawn as a piece of
// the circle it sits on: an arc of that circle, centred on the line. The arc is as long as the work done in that
// slice — tool calls a minute, against that line's own busiest slice in the record, where the arc takes the whole of
// the room between it and its neighbours. Being pieces of circles, the same share is a longer arc further out. A slice
// with nothing in it is left to the hairline. The names (?labels=off hides them) are not tied to the work: each has a
// fixed place at the edge of the page, where its line goes out of view.
//
// The range says how much time is on show, and so what a circle is: today / this week / this month / all reach back
// exactly that far from now. The wheel does not change it: it flies through time at that scale (?p=week, or a length:
// ?p=25h). Live it follows the clock and re-reads the transcripts that have grown every half minute; the scrubber looks
// back. Only times and counts are read, never text.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { plate } from '../../ui/chart/tag.js'
import { C, INK, fade } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { select } from '../../ui/primitive/select/select.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import { scale } from '../../lib/tunnel.js'
import { esc, clock as hhmm, monthDay } from '../../lib/text.js'
import { HOUR } from '../../schema/units.js'

export async function mount(panel) {
  const set = panel.options,
    TAU = Math.PI * 2,
    BG = C.bg,
    OTHERS = INK.grey54
  const WORK = await panel.data.work()
  if (!WORK) throw new Nothing('The monitor has no work on record yet.\nIs it running? npm run dev:all')

  // Time is hours from a local midnight, as in the tunnel: the axis ends at the coming midnight.
  const dayN = new Date()
  dayN.setHours(24, 0, 0, 0)
  const N = (WORK.days + 1) * 24,
    A = +dayN - N * HOUR
  const wall = () => (Date.now() - A) / HOUR
  const at = (h) => new Date(A + h * HOUR)
  const date = (h) => monthDay(at(h))
  const clock = (h) => hhmm(at(h))
  const ampm = (h) => {
    const d = at(h),
      hr = d.getHours(),
      m = d.getMinutes()
    return `${hr % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${hr < 12 ? 'a' : 'p'}`
  }
  const dur = (h) =>
    h >= 48
      ? `${Math.round(h / 24)} d`
      : h >= 1
        ? `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')} m`
        : `${Math.max(1, Math.round(h * 60))} min`

  const KINDS = [
    { id: 'session', name: 'your session', c: INK.grey77 },
    { id: 'run', name: 'headless run', c: LANE.build },
    { id: 'audit', name: 'audit', c: KIND.audit },
    { id: 'implement', name: 'implement', c: KIND.implement },
    { id: 'review', name: 'review', c: KIND['task-review'] },
    { id: 'fix', name: 'fix round', c: KIND.fix },
    { id: 'walk', name: 'walk', c: KIND.walk },
    { id: 'other', name: 'other agent', c: OTHERS },
  ]
  const kindOf = (u) => (u.k === 'agent' ? (KINDS.some((k) => k.id === u.role) ? u.role : 'other') : u.k)
  const rgbOf = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))

  // The record, tallied for drawing. A line is a group (a kind, or a project); what colours it is a shade (the kinds
  // at work). Time is cut into steps of BIN; for each step and group: the tool calls made (CALLS),
  // and how much of each shade was at work, in units × hours (MIX).
  const BIN = 2 / 60,
    NB = Math.ceil(N / BIN),
    MAXLINES = 20
  let BY = set.by // what a line is: a kind of work, unless a project is asked for
  let UNITS = [],
    PROJECTS = [],
    exported = '',
    GROUPS = [],
    SHADES = [],
    CALLS = null,
    MIX = null,
    LEFT = 0
  function take(work) {
    exported = work.exported
    PROJECTS = work.projects
    const at0 = Date.parse(work.exported)
    UNITS = work.units
      .filter((u) => u.n > 0 || u.b - u.a >= 120000)
      .map((u) => ({
        ...u,
        a: (u.a - A) / HOUR,
        b: Math.max((u.b - A) / HOUR, (u.a - A) / HOUR + 30 / 3600),
        kind: kindOf(u),
        open: at0 - u.b < 180000,
      }))
    tally()
  }
  let STAMP = 0 // counts the tallies, so what was worked out from one is not used with the next
  function tally() {
    STAMP++
    // projects by how much was done in them: the busiest get a line (and, as shades, the busiest eight a colour) of
    // their own
    const calls = PROJECTS.map(() => 0)
    for (const u of UNITS) calls[u.p] += u.n
    const rank = calls
      .map((n, i) => i)
      .filter((i) => calls[i] > 0)
      .sort((p, n) => calls[n] - calls[p])
    const projects = (n) => rank.slice(0, n).map((i, r) => ({ id: i, name: PROJECTS[i], c: C.cat[r] ?? OTHERS }))
    const kinds = KINDS.map((k) => ({ id: k.id, name: k.name, c: k.c }))
    GROUPS = BY === 'project' ? projects(MAXLINES) : kinds
    // colour always says the kind of work, in the tunnel's colours: a line per kind is that kind's colour throughout, a
    // line per project the mix of kinds at work in it
    SHADES = kinds
    LEFT = BY === 'project' ? Math.max(0, rank.length - MAXLINES) : 0
    for (const s of SHADES) s.rgb = rgbOf(s.c)
    // Lines keep their place round the circle whatever the range: the busiest are dealt out first, well apart
    const n = GROUPS.length,
      step =
        [...Array(n).keys()]
          .slice(1)
          .reverse()
          .find((s) => s <= Math.max(1, Math.round(n * 0.382)) && gcd(s, n) === 1) ?? 1
    GROUPS.forEach((g, i) => {
      g.th = ((((i * step) % n) + 0.5) / n) * TAU
    })
    const G = GROUPS.length,
      S = SHADES.length,
      gi = new Map(GROUPS.map((g, i) => [g.id, i])),
      si = new Map(SHADES.map((s, i) => [s.id, i]))
    CALLS = new Float32Array(NB * G)
    MIX = new Float32Array(NB * G * S)
    const scale = WORK.bin / HOUR
    for (const u of UNITS) {
      const g = gi.get(BY === 'project' ? u.p : u.kind),
        s = si.get(u.kind)
      if (g == null) continue
      for (let i = 0; i < u.bins.length; i += 2) {
        const b = Math.floor((u.a + u.bins[i] * scale) / BIN)
        if (b >= 0 && b < NB) CALLS[b * G + g] += u.bins[i + 1]
      }
      const a = Math.max(0, u.a),
        b = Math.min(N, u.open ? N : u.b) // work still going when last read is taken to be going still
      for (let i = Math.floor(a / BIN), e = Math.min(NB - 1, Math.floor(b / BIN)); i <= e; i++)
        MIX[(i * G + g) * S + s] += Math.max(0, Math.min(b, (i + 1) * BIN) - Math.max(a, i * BIN))
    }
  }
  function gcd(a, b) {
    return b ? gcd(b, a % b) : a
  }
  take(WORK)

  // The range: how far back the view looks, in hours. SPAN is where it has been sent, SPANNOW where it is.
  const lengthName = (h) => (h < 47.5 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`)
  const ZOOM = [3, N],
    zoomed = (h) => Math.max(ZOOM[0], Math.min(ZOOM[1], h))
  const PRESETS = [
    { id: 'day', name: 'today' },
    { id: 'week', name: 'this week' },
    { id: 'month', name: 'this month' },
    { id: 'all', name: 'all' },
  ]
  function startOf(id, T) {
    if (id === 'all') return 0
    const d = at(Math.min(T, N - 1e-6)),
      day = new Date(
        d.getFullYear(),
        d.getMonth(),
        id === 'week' ? d.getDate() - ((d.getDay() + 6) % 7) : id === 'month' ? 1 : d.getDate(),
      )
    return (+day - A) / HOUR
  }
  const spanOf = (id, T) => zoomed(T - startOf(id, T))
  const gearFor = (h) => (h <= 8 ? 2 : h <= 48 ? 3 : h <= 400 ? 4 : 5)
  let PRESET = typeof set.p === 'string' ? set.p : null // a shortcut, or a length in hours
  let SPAN = PRESET ? spanOf(PRESET, wall()) : zoomed(set.p),
    SPANNOW = SPAN

  const pg = page(panel, {
    source: 'every Claude transcript under ~/.claude/projects (times and tool-call counts only)',
    real: `real records · this machine, the last ${WORK.days} days`,
    encoding:
      'the centre is now, the earliest moment at the corners · every hairline out from the centre is one kind of work (or one project) · every data point is an arc of the circle it sits on, centred on its line: one slice of time · longer arc = more tool calls a minute then, against the busiest slice of that line · no arc = nothing then · hover picks a ring: the time between two circles, and what every line did in it · scroll flies through time, back and forward at one rate and one scale: a circle is always the same length of time · the range sets that scale',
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
  const flat = pg.chart.closest('.flat'),
    playBtn = flat.querySelector('.scrub button')

  // Live: the outer circle is the clock on the wall. Anything that moves time by hand — the scrubber, play, a speed —
  // looks back instead; catching up with the clock, or the live button, goes back to live.
  let LABELS = set.labels // the names of the lines, at the edges of the page: on unless ?labels=off
  let LIVE = true,
    auto = false,
    FLY = null // FLY: the moment the wheel has asked for, held until the scrubber or live takes over
  const live = pg.choice({
    options: [['live', '● live', 'follow the clock: what is happening now']],
    value: '',
    pick: () => setLive(true),
  })
  const setLive = (on) => {
    LIVE = on
    if (on) FLY = null
    live.set({ value: on ? 'live' : '' })
  }
  const press = (el) => {
    auto = true
    el?.click()
    auto = false
  } // a click of our own, not the viewer's
  flat.querySelector('.scrub').addEventListener('click', (e) => {
    if (!auto && e.target.closest('button')) {
      FLY = null
      setLive(false)
    }
  })
  flat.querySelector('.scrub input').addEventListener('input', () => {
    FLY = null
    setLive(false)
  })
  panel.keys((e) => {
    if (e.target.tagName !== 'INPUT' && [' ', 'r', 'R'].includes(e.key)) {
      FLY = null
      setLive(false)
    }
  })
  setLive(!panel.clock.shared) // on a grid's shared clock it shows that moment

  // The choices, each a Select (ui/primitive/select): the range, and what a line is.
  const range = select(null, {
    title:
      'range: how much time is on show, which fixes what a circle is — scroll on the chart to fly through time at that scale',
    options: PRESETS,
    onPick: (id) => {
      if (!PRESETS.some((x) => x.id === id)) return
      rangeTo(id)
    },
  })
  /** how much time is on show: a shortcut, or a length in hours */
  function rangeTo(p) {
    PRESET = typeof p === 'string' ? p : null
    SPAN = PRESET ? spanOf(PRESET, wall()) : zoomed(p)
    mark()
    press(flat.querySelector(`.spds button[data-g="${gearFor(SPAN)}"]`))
  }
  let ranged = null
  const mark = () => {
    const name = PRESET ?? 'last ' + lengthName(SPAN)
    if (name === ranged) return
    ranged = name
    range.set({ options: PRESET ? PRESETS : [{ id: 'zoom', name }, ...PRESETS], value: PRESET ?? 'zoom' })
  }
  const lines = select(null, {
    title: 'a line for each: kind of work, or project',
    label: 'a line per',
    options: [
      { id: 'kind', name: 'kind of work' },
      { id: 'project', name: 'project' },
    ],
    value: BY,
    onPick: (id) => {
      each(id)
    },
  })
  function each(by) {
    BY = by
    HOVER = null
    tally()
    legend()
  }
  const linesTag = Object.assign(document.createElement('span'), { textContent: 'a line per', title: lines.el.title })
  linesTag.style.cssText = 'font-size:11px;color:var(--dim);margin:0 -2px 0 4px'
  const legend = () => {
    const items = GROUPS.filter((g, i) => BY === 'kind' || i < 8).map((g) => ({ c: g.c, label: g.name, shape: 'bar' }))
    if (BY === 'project' && GROUPS.length > 8)
      items.push({ c: OTHERS, label: `${GROUPS.length - 8} more`, shape: 'bar' })
    items.push({
      c: INK.grey76,
      label: 'longer arc = more tool calls a minute in that slice of time, for that line',
      shape: 'sq soft',
    })
    if (LEFT) items.push({ c: OTHERS, label: `${LEFT} smaller projects not drawn`, shape: 'sq soft' })
    pg.legend(items)
  }
  const labels = select(null, {
    title: 'the names of the lines, at the edges of the page',
    label: 'labels',
    options: [
      { id: 'on', name: 'on' },
      { id: 'off', name: 'off' },
    ],
    value: LABELS ? 'on' : 'off',
    onPick: (id) => {
      LABELS = id === 'on'
    },
  })
  const labelsTag = Object.assign(document.createElement('span'), {
    className: linesTag.className,
    textContent: 'labels',
  })
  pg.put(...(panel.clock.shared ? [] : [live]), range, linesTag, lines, labelsTag, labels)
  mark()
  legend()
  panel.changes((to, was) => {
    if (to.p !== was.p || (PRESET && PRESET !== to.p)) rangeTo(to.p)
    if (to.by !== BY) {
      each(to.by)
      lines.set({ value: BY })
    }
    LABELS = to.labels
    labels.set({ value: LABELS ? 'on' : 'off' })
  })

  let W = 0,
    H = 0,
    CX = 0,
    CY = 0,
    RC = 0,
    RM = 0,
    sc = null,
    NOW = 0,
    T0 = 0,
    HOVER = null,
    HOV = null,
    HOVS = null,
    MARKS = [],
    // HOVS: the start of the one slice of time under the pointer, inside that ring · HOVER: the line nearest the
    // pointer · HOV: the ring under it, { a, b } in hours · MARKS: the times of the circles on show
    pointer = null
  const { el: cv, g: ctx } = canvas(pg.chart, {
    observe: panel.observe,
    onSize(w, h) {
      W = w
      H = h
      CX = W / 2
      CY = H / 2
      RM = Math.max(30, Math.hypot(W, H) / 2)
      // the earliest moment is at the corners: the picture fills the container, whatever its shape
      RC = Math.max(16, Math.min(46, Math.min(W, H) * 0.085))
    },
  })

  const unit = (x) => Math.max(0, Math.min(1, x))
  // how much the circles widen toward the viewer: the same at every range, so zooming changes the time on show and
  // nothing else
  const widen = () => 1.6
  // how far out moment t sits: now at the centre's rim, the start of the range at the corners
  const rad = (t) => sc.r(t)
  /** for group g between hours a and b: the tool calls made, and how many units were at work on average */
  function read(g, a, b) {
    const G = GROUPS.length,
      S = SHADES.length,
      ia = Math.max(0, Math.floor(a / BIN)),
      ib = Math.min(NB, Math.max(ia + 1, Math.ceil(b / BIN)))
    let calls = 0,
      all = 0
    for (let i = ia; i < ib; i++) {
      calls += CALLS[i * G + g]
      const k = (i * G + g) * S
      for (let s = 0; s < S; s++) all += MIX[k + s]
    }
    return [calls, all / ((ib - ia) * BIN)]
  }

  /**
   * The slices as they stand at moment T, from the earliest in to now: { a, b (hours), r (the circle it is drawn on),
   * d (how deep it is), calls[g], rate[g] (tool calls a minute), there[g] }. Time is cut in even steps that sit still
   * on the clock — so a slice is the same slice as time passes — about 9 px deep, a step doubling as the range grows.
   */
  let SLICES = [],
    TOTAL = [],
    WORKING = [],
    TOP = [],
    LAST = [],
    topKey = ''
  // the most an arc reaches either side of its line: nearly to the next line's reach
  const half = () => (TAU / Math.max(GROUPS.length, 6)) * 0.46
  function build(T) {
    const px = 9,
      bins = 2 ** Math.max(0, Math.round(Math.log2((SPANNOW * px) / (RM - RC) / BIN))),
      dt = bins * BIN
    const out = [],
      n = GROUPS.length
    TOTAL = GROUPS.map(() => 0)
    WORKING = GROUPS.map(() => false)
    LAST = GROUPS.map(() => null)
    if (topKey !== `${bins}|${STAMP}`) {
      // full length is the line's busiest slice of this length anywhere in the record, so an arc is the same arc
      // wherever the view has flown
      topKey = `${bins}|${STAMP}`
      TOP = GROUPS.map(() => 1e-9)
      for (let i = 0; i < NB; i += bins)
        for (let g = 0; g < n; g++) {
          let c = 0
          for (let j = i, e = Math.min(NB, i + bins); j < e; j++) c += CALLS[j * n + g]
          const rate = c / (dt * 60)
          if (rate > TOP[g]) TOP[g] = rate
        }
    }
    for (let k = Math.floor(T0 / dt); k * dt < T; k++) {
      const a = Math.max(T0, k * dt),
        b = Math.min(T, (k + 1) * dt)
      if (b <= a) continue
      const ro = rad(a),
        ri = Math.max(rad(b), RC),
        sl = { a, b, ro, ri, r: (ro + ri) / 2, d: ro - ri, calls: [], rate: [], there: [] }
      for (let g = 0; g < n; g++) {
        const [c, w] = read(g, a, b),
          rate = c / ((b - a) * 60)
        sl.calls.push(c)
        sl.rate.push(rate)
        sl.there.push(w)
        TOTAL[g] += c
        if (c > 0 || w > 0) LAST[g] = sl
        if (b >= T && w > 0) WORKING[g] = true
      }
      out.push(sl)
    }
    SLICES = out
  }
  /** how far either side of its line (an angle) group g's arc reaches in slice sl; 0 when nothing was there */
  const reach = (sl, g) =>
    sl.calls[g] > 0
      ? Math.max(Math.min(half(), 3 / sl.r), half() * Math.min(1, sl.rate[g] / TOP[g]) ** 0.8)
      : sl.there[g] > 0
        ? Math.min(half(), 2 / sl.r)
        : 0
  const text = (t, x, y, c, font, align = /** @type {CanvasTextAlign} */ ('center')) => {
    ctx.font = font
    ctx.fillStyle = c
    ctx.textAlign = align
    ctx.fillText(t, x, y)
  }

  // The circles: a round time each. Which are drawn depends on room alone: each spacing holds the next, a
  // set shows in full while no more than ROOM[0] of its circles fit and is gone by ROOM[1] — so zooming in, circles
  // fade in between the ones there, and zooming out the in-between ones fade away; none is ever moved or swapped.
  const RINGS = [0.25, 0.5, 1, 3, 6, 12, 24, 48, 96, 192, 384, 768],
    ROOM = [9, 15]
  const roomFor = (gap) => unit((ROOM[1] - SPANNOW / gap) / (ROOM[1] - ROOM[0]))
  function draw(T) {
    NOW = T
    // the range is measured from the clock, not from the moment on show: flying through time does not change the scale
    if (PRESET) SPAN = spanOf(PRESET, wall())
    const real = Math.min((performance.now() - lastReal) / 1000, 0.1)
    lastReal = performance.now()
    // follows in hours, so in and out move alike
    SPANNOW = Math.abs(SPAN - SPANNOW) < 1e-3 ? SPAN : SPANNOW + (SPAN - SPANNOW) * (1 - Math.exp(-real * 9))
    T0 = T - SPANNOW
    sc = scale({ max: T, min: T0, k: widen() }, RC, RM)
    ctx.clearRect(0, 0, W, H)
    ctx.textBaseline = 'middle'
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'

    // hours on the axis count from a local midnight, so a multiple of a spacing is a round time on the clock
    const fine = RINGS.find((g) => roomFor(g) > 0.02) ?? RINGS.at(-1),
      ticks = []
    for (let n = Math.ceil(T0 / fine); n * fine < T; n++) {
      const t = n * fine,
        r = rad(t)
      if (r < RC + 6) continue
      const gap = RINGS.findLast((g) => g >= fine && Math.abs(t / g - Math.round(t / g)) < 1e-6),
        w = roomFor(gap) // the coarsest set it belongs to decides how firmly it is drawn
      ticks.push({ t, r, w, gap })
    }
    // every circle that can be seen is the edge of a ring: a ring is whatever lies between two of them, however long
    // that is
    MARKS = ticks.filter((k) => k.w >= 0.2).map((k) => k.t)
    ctx.lineWidth = 1
    for (const k of ticks) {
      ctx.strokeStyle = fade(INK.text, (0.16 * k.w).toFixed(3))
      ctx.beginPath()
      ctx.arc(CX, CY, k.r, 0, TAU)
      ctx.stroke()
    }

    build(T)
    const lit = HOVER ? GROUPS.indexOf(HOVER) : -1,
      far = Math.hypot(W, H),
      // is this slice in the ring under the pointer
      inRing = (sl) => HOV && (sl.a + sl.b) / 2 >= HOV.a && (sl.a + sl.b) / 2 < HOV.b
    // the trend lines: a hairline each, straight out from the centre
    ctx.lineWidth = 1
    GROUPS.forEach((G, g) => {
      if (TOTAL[g] <= 0 && !LAST[g]) return
      ctx.globalAlpha = lit === g ? 0.9 : 0.4
      ctx.strokeStyle = G.c // the line nearest the pointer is marked, lightly; the others are left as they are
      ctx.beginPath()
      ctx.moveTo(CX + Math.sin(G.th) * RC, CY - Math.cos(G.th) * RC)
      ctx.lineTo(CX + Math.sin(G.th) * far, CY - Math.cos(G.th) * far)
      ctx.stroke()
    })
    // the data points: each an arc of the circle it sits on, centred on its line
    ctx.lineCap = 'butt'
    // Under the pointer it is the moment that is picked out, not a line: the ring it is in — the whole stretch from
    // one circle to the next, whatever length of time that is at this range — is filled all the way round, every arc in
    // it stays at full strength and the rest step back — what every line was doing then.
    if (HOV) {
      // the ring itself, from one circle to the next: filled flat — white, a twentieth strong — under its arcs
      ctx.globalAlpha = 1
      ctx.fillStyle = fade(INK.bright, 0.05)
      ctx.beginPath()
      ctx.arc(CX, CY, rad(HOV.a), 0, TAU)
      ctx.arc(CX, CY, Math.max(RC, rad(HOV.b)), 0, TAU, true)
      ctx.fill('evenodd')
      // and within it, the one slice of time under the pointer: the same again, a little stronger
      const one = HOVS == null ? null : SLICES.find((sl) => sl.a === HOVS)
      if (one && one.d >= 1) {
        ctx.fillStyle = fade(INK.bright, 0.1)
        ctx.beginPath()
        ctx.arc(CX, CY, one.ro, 0, TAU)
        ctx.arc(CX, CY, one.ri, 0, TAU, true)
        ctx.fill('evenodd')
      }
    }
    GROUPS.forEach((G, g) => {
      ctx.strokeStyle = G.c
      for (const sl of SLICES) {
        const w = reach(sl, g)
        if (w <= 0 || sl.d < 0.4) continue
        ctx.globalAlpha = HOV ? (inRing(sl) ? 1 : 0.22) : 0.95
        const one = HOV && sl.a === HOVS // the slice under the pointer: every trend's arc in it is drawn white
        ctx.strokeStyle = one ? INK.bright : G.c
        ctx.lineWidth = Math.max(1, Math.min(5, sl.d * 0.5)) + (one ? 1 : 0)
        ctx.beginPath()
        ctx.arc(CX, CY, sl.r, G.th - w - TAU / 4, G.th + w - TAU / 4)
        ctx.stroke()
      }
    })
    ctx.globalAlpha = 1
    // the names, when they are on: each in a place of its own that never moves — at the edge of the page, where its
    // line goes out of view — whatever the work on the line is doing
    if (LABELS && Math.min(W, H) >= 220)
      GROUPS.forEach((G, g) => {
        if (TOTAL[g] <= 0 && !LAST[g]) return
        const font = '600 11px ui-sans-serif, system-ui, sans-serif',
          sx = Math.sin(G.th),
          sy = -Math.cos(G.th)
        ctx.font = font
        const tw = ctx.measureText(G.name).width,
          bw = tw + 24,
          bh = 20
        // the middle of its tag: as far along the line as keeps the whole tag on the page
        const f = Math.min((W / 2 - bw / 2 - 6) / Math.abs(sx || 1e-9), (H / 2 - bh / 2 - 6) / Math.abs(sy || 1e-9)),
          x = CX + sx * f,
          y = CY + sy * f
        ctx.globalAlpha = 1
        plate(ctx, x - bw / 2, y - bh / 2, bw, bh, { r: 7, fill: fade(INK.bg, 0.86) })
        ctx.strokeStyle = lit === g ? G.c : fade(INK.text, 0.14)
        ctx.lineWidth = 1
        ctx.stroke()
        ctx.fillStyle = G.c
        ctx.beginPath()
        ctx.arc(x - bw / 2 + 10, y, 3.5, 0, TAU)
        ctx.fill()
        text(G.name, x - bw / 2 + 18, y + 0.5, WORKING[g] ? C.text : C.dim, font, 'left')
      })
    ctx.globalAlpha = 1

    // the times of the circles, along a line to the right of the centre: the firmest circles are named first
    if (Math.min(W, H) >= 220) {
      ctx.strokeStyle = fade(INK.text, 0.35)
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(CX + RC + 4, CY)
      ctx.lineTo(W, CY)
      ctx.stroke()
      const took = []
      for (const k of [...ticks].sort((p, n) => n.gap - p.gap || n.t - p.t)) {
        const x = CX + k.r,
          midnight = Math.abs(k.t / 24 - Math.round(k.t / 24)) < 1e-6,
          name = midnight ? date(k.t) : ampm(k.t)
        if (k.w < 0.3 || x > W - 8) continue
        const font = `${midnight ? '600 ' : ''}10px ui-sans-serif, system-ui, sans-serif`
        ctx.font = font
        const half = ctx.measureText(name).width / 2 + 4
        if (x - half < CX + RC + 6 || took.some(([a, b]) => x + half > a && x - half < b)) continue
        took.push([x - half, x + half])
        ctx.globalAlpha = k.w
        ctx.fillStyle = fade(INK.bg, 0.75)
        ctx.fillRect(x - half + 1, CY - 16, half * 2 - 2, 12)
        text(name, x, CY - 9.5, midnight ? C.text : C.dim, font)
      }
      ctx.globalAlpha = 1
    }
    // the centre: the moment it is
    ctx.fillStyle = BG
    ctx.beginPath()
    ctx.arc(CX, CY, RC, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = fade(INK.text, 0.55)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(CX, CY, RC, 0, TAU)
    ctx.stroke()
    const big = RC >= 34
    text(
      date(Math.min(T, N - 1e-6)),
      CX,
      CY - (big ? 7 : 5),
      C.text,
      `600 ${big ? 13 : 10}px ui-sans-serif, system-ui, sans-serif`,
    )
    text(clock(T), CX, CY + (big ? 9 : 6), C.dim, `${big ? 11.5 : 9}px ui-sans-serif, system-ui, sans-serif`)
  }
  let lastReal = performance.now()

  // The wheel flies through time. The scale never changes with it: a circle stays the length of time it is, an arc
  // the slice it is, and the wheel moves the moment at the centre — back, and the circles close in as earlier ones
  // arrive from the edge; forward, and they open out again — the same length of time for the same turn of the wheel,
  // both ways (a sixteenth of the range for a notch), until an end: now, where it is live again, or where the record
  // begins. How much time is on show is the range's to say, and only the range's.
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (panel.clock.shared) return // on a grid the shared clock decides the moment
      const now = wall(),
        turn = ((e.deltaMode ? e.deltaY * 16 : e.deltaY) / 100) * (SPAN / 16)
      FLY = Math.max(Math.min(now, SPAN * 0.15), Math.min(now, (FLY ?? NOW) - turn))
      setLive(false)
    },
    { passive: false },
  )

  // Hover is about the ring: how far the pointer is from the centre picks the stretch of time between two circles —
  // whatever length that is at this range — and the card says what every line did in it, busiest first. The line
  // nearest the pointer is only marked, and set in bold in the list.
  pg.tip = (e) => {
    pointer = e
    HOVER = null
    HOV = null
    HOVS = null
    if (!e || !SLICES.length || !sc) return null
    const p = panel.point(e, cv),
      mx = p.x - CX,
      my = p.y - CY,
      r = Math.hypot(mx, my),
      th = (Math.atan2(mx, -my) + TAU) % TAU
    if (r < RC || r > RM) return null
    const tp = sc.s(r),
      a = Math.max(T0, ...MARKS.filter((t) => t <= tp)),
      b = Math.min(NOW, ...MARKS.filter((t) => t > tp))
    if (!(b > a)) return null
    HOV = { a, b }
    const one = SLICES.find((s) => r <= s.ro && r > s.ri) ?? null // the slice of time the pointer is on
    HOVS = one?.a ?? null
    const n = GROUPS.length,
      calls = GROUPS.map(() => 0),
      there = GROUPS.map(() => 0)
    for (let g = 0; g < n; g++) {
      const [c, w] = read(g, a, b)
      calls[g] = c
      there[g] = w
    }
    const off = (g) => Math.abs(((th - GROUPS[g].th + TAU * 1.5) % TAU) - TAU / 2)
    let near = -1
    GROUPS.forEach((G, i) => {
      if ((TOTAL[i] > 0 || LAST[i]) && off(i) <= half() * 1.1 && (near < 0 || off(i) < off(near))) near = i
    })
    HOVER = near < 0 ? null : GROUPS[near]
    const all = calls.reduce((p, x) => p + x, 0),
      when = `${date(a)} · ${clock(a)} → ${date(b) === date(a) ? '' : date(Math.min(b, N - 1e-6)) + ' · '}${clock(b)}`
    const sw = (c) =>
      `<i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:7px;background:${c}"></i>`
    const rows = GROUPS.map((G, g) => ({ G, g, c: calls[g], w: there[g] }))
      .filter((x) => x.c > 0 || x.w > 0 || x.g === near)
      .sort((p, n) => n.c - p.c || n.w - p.w)
      .map((x) => {
        const b = x.g === near ? [`<span style="color:${INK.bright};font-weight:600">`, '</span>'] : ['', '']
        return [
          `${sw(x.G.c)}${b[0]}${esc(x.G.name)}${b[1]}`,
          `${x.c > 0 ? `${Math.round(x.c).toLocaleString('en-US')}${all > 0 ? ` · ${Math.round((x.c / all) * 100)}%` : ''}` : x.w > 0 ? 'at work, no calls' : 'nothing'}`,
        ]
      })
    if (one) {
      // the slice under the pointer, set apart at the foot of the list
      const sum = one.calls.reduce((p, x) => p + x, 0),
        dim = (t) => `<span style="color:${INK.text}">${t}</span>`
      rows.push([
        dim(`${clock(one.a)} → ${clock(one.b)}`),
        `${dur(one.b - one.a)} · ${sum > 0 ? `${Math.round(sum).toLocaleString('en-US')} tool calls` : 'nothing'}`,
      ])
      if (near >= 0)
        rows.push([
          `${sw(GROUPS[near].c)}${esc(GROUPS[near].name)} then`,
          one.calls[near] > 0
            ? `${Math.round(one.calls[near]).toLocaleString('en-US')}${sum > 0 ? ` · ${Math.round((one.calls[near] / sum) * 100)}%` : ''}`
            : one.there[near] > 0
              ? 'at work, no calls'
              : 'nothing',
        ])
    }
    return card(
      when,
      `${dur(b - a)} · ${all > 0 ? `${Math.round(all).toLocaleString('en-US')} tool calls` : 'nothing working'}`,
      rows,
    )
  }

  // The records are read again when the monitor says they have changed (lib/api.js).
  let asking = false
  async function refresh() {
    if (asking || document.hidden) return
    asking = true
    const w = await panel.data.work()
    if (w && w.exported !== exported) {
      take(w)
      legend()
    }
    asking = false
  }
  panel.data.on('work', refresh)

  let shown = ''
  pg.onFrame((t) => {
    mark()
    const now = wall()
    if (now >= N) return panel.restart('a new day') // past midnight: the axis starts again from the new day
    if (FLY != null && !LIVE) {
      // following the wheel: most of the way there each moment, then held
      t =
        Math.abs(FLY - t) < 1e-4
          ? FLY
          : t + (FLY - t) * (1 - Math.exp(-(Math.min(performance.now() - lastReal, 100) / 1000) * 12))
      if (FLY >= now - 1e-6 && now - t < SPAN / 400) {
        FLY = null
        setLive(true)
      } else pg.seek(t)
    }
    if (!LIVE && !panel.clock.shared && t >= now) setLive(true) // a look back that has caught up with the clock
    const T = LIVE ? now : t
    if (LIVE) {
      pg.seek(T)
      if (playBtn.textContent === '▶') press(playBtn) // live is never paused
    }
    draw(T)
    const working = WORKING.filter(Boolean).length,
      most = Math.max(...TOTAL, 0),
      busiest = most > 0 ? GROUPS[TOTAL.indexOf(most)] : null
    const rows = [
        [BY === 'project' ? 'projects in range' : 'kinds in range', TOTAL.filter((x) => x > 0).length || 'none'],
        ['working now', working || 'none', working ? C.st.running : undefined],
        ['busiest', busiest ? busiest.name : '—'],
        ['range', dur(SPANNOW)],
      ].slice(0, panel.form === 'widget' ? 2 : 4),
      key = JSON.stringify(rows)
    if (key !== shown) {
      shown = key
      pg.stats(rows)
    }
    if (pointer) pg.retip()
  })
}
