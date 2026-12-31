// Needs-you radar: only what is waiting on a person, and for how long. You are the centre.
//
// A fleet works on its own until a feature parks or fails; from then that feature does nothing until someone steps
// in. Each such wait is one blip. It appears at the centre the moment the feature stops and drifts outward for as
// long as it waits, so its distance from you is how long it has been waiting, read off the rings (15 minutes, an
// hour, six hours, a day …; the rings are closer together further out, so a minute and a day both fit). A blip that
// is still waiting is solid, in the colour that means "needs you", named, with a line back to you: those are the
// things to do, and the furthest out is the one left longest.
//
// When work on a feature begins again (its next run — or, with none, when it landed) its blip stops where it was and
// becomes a ring: how long that one waited. Those rings stay for as long as the range says (the last day, week,
// month, or everything), fading with age, so the picture also says how long things usually wait on you.
//
//   · every feature has a direction of its own, always the same, so its waits line up along one spoke
//   · colour: waiting on you now · parked · failed
//   · it fills the page, the rings running off its edges; the wheel zooms in on the short waits or out to the long
//   · live it follows the clock; the scrubber looks back at any earlier moment
//   · hover says why it stopped and what the fleet said to do next
//
// Options: ?p=7d (1d 7d 1mo all): how long a wait that is over stays on the radar
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { C, INK, fade } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { select } from '../../ui/primitive/select/select.js'
import { card } from '../../lib/fleet.js'
import { clock, durationMinutes, monthDay } from '../../lib/text.js'
import { DAY, HOUR, MINUTE as MIN } from '../../schema/units.js'

export async function mount(panel) {
  const [FLEET, ACT] = await Promise.all([panel.data.fleet(), panel.data.activity()])
  if (!FLEET?.sessions.length || !ACT)
    throw new Nothing('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
  const TAU = Math.PI * 2,
    BG = C.bg
  const FONT = 'ui-sans-serif, system-ui, sans-serif'
  const KINDS = {
    open: { c: C.st.waiting, name: 'waiting on you now' },
    parked: { c: C.st.parked, name: 'parked, then picked up again' },
    failed: { c: C.st.failed, name: 'failed, then picked up again' },
  }

  // A wait: from the stop to the feature's next run. A stop with nothing after it is open — still waiting.
  const FEATS = new Map()
  for (const s of FLEET.sessions)
    for (const f of s.features) {
      const had = FEATS.get(f.name)
      FEATS.set(f.name, had ? { b: Math.max(had.b, f.b), runs: [...had.runs, ...f.runs] } : { b: f.b, runs: f.runs })
    }
  const angle = (name) => {
    let h = 0
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    return ((h % 3600) / 3600) * TAU
  } // a feature's own direction, the same every time
  const WAITS = (ACT.stops ?? [])
    .map((s) => {
      const f = FEATS.get(s.feature),
        next = f?.runs.filter((r) => r.a > s.at).sort((x, y) => x.a - y.a)[0]
      return {
        a: s.at,
        b: next ? next.a : f && f.b > s.at ? f.b : null,
        feature: s.feature,
        status: s.status === 'failed' ? 'failed' : 'parked',
        why: s.why,
        next: s.next,
        th: angle(s.feature),
      }
    })
    .filter((w) => w.b == null || w.b - w.a >= MIN)
    .sort((x, y) => x.a - y.a) // picked up again within the minute: nobody was waited on
  const LONGEST = Math.max(DAY, ...WAITS.filter((w) => w.b != null).map((w) => w.b - w.a))

  // The page's clock counts hours from the day before the first wait.
  const A = (WAITS.length ? WAITS[0].a : Date.now()) - DAY,
    wall = () => (Date.now() - A) / HOUR,
    N = wall() + 24
  const at = (h) => A + h * HOUR

  let LIVE = true,
    auto = false
  const pg = page(panel, {
    source:
      '.builder/fleet/fleet.out (when and why a feature parked or failed) · .builder/fleet/archive.json (when work on it began again)',
    real: 'real records',
    encoding:
      'you are the centre · a blip = one feature that parked or failed · distance = how long it has waited (the rings) · solid, named, with a line to you = still waiting on you · a ring = a wait that is over, left where it stopped: how long that one took · direction = the feature, always the same · scroll zooms · the scrubber looks back',
    time: {
      end: N,
      rate: 1 / 3600,
      speeds: [1, 60, 600, 3600, 21600, 86400],
      speedNames: ['real time', '1 min/s', '10 min/s', '1 h/s', '6 h/s', '1 day/s'],
      speed: 3,
      speedMenu: true,
      start: wall(),
      ms: (ms) => (ms - A) / HOUR,
      label: (h) => `${monthDay(at(h))} · ${clock(at(h))}${LIVE ? ' · live' : ''}`,
    },
    legend: [
      { c: KINDS.open.c, label: KINDS.open.name },
      { c: KINDS.parked.c, label: KINDS.parked.name, shape: 'ring' },
      { c: KINDS.failed.c, label: KINDS.failed.name, shape: 'ring' },
      { c: INK.dim, label: 'further out = waited longer', shape: 'sq soft' },
    ],
  })
  const flat = pg.chart.closest('.flat'),
    playBtn = flat.querySelector('.scrub button')

  // Live: the radar shows the clock on the wall. Anything that moves time by hand looks back; the live button, or
  // catching up with the clock, goes back to live.
  const live = pg.choice({
    options: [['live', '● live', 'follow the clock: what is waiting now']],
    value: '',
    pick: () => setLive(true),
  })
  const setLive = (on) => {
    LIVE = on
    live.set({ value: on ? 'live' : '' })
  }
  const press = (el) => {
    auto = true
    el?.click()
    auto = false
  } // a click of our own, not the viewer's
  flat.querySelector('.scrub').addEventListener('click', (e) => {
    if (!auto && e.target.closest('button')) setLive(false)
  })
  flat.querySelector('.scrub input').addEventListener('input', () => setLive(false))
  panel.keys((e) => {
    if (e.target.tagName !== 'INPUT' && [' ', 'r', 'R'].includes(e.key)) setLive(false)
  })
  setLive(!panel.clock.shared) // on a grid's shared clock it shows that moment

  // How long a wait that is over stays on the radar.
  const KEEPS = [
    { id: '1d', name: '1 d', ms: DAY },
    { id: '7d', name: '7 d', ms: 7 * DAY },
    { id: '1mo', name: '1 mo', ms: 30 * DAY },
    { id: 'all', name: 'all', ms: Infinity },
  ]
  let KEEP = KEEPS.find((k) => k.id === panel.options.p)
  const keeps = select(null, {
    title: 'how long a wait that is over stays on the radar',
    label: 'keep',
    options: KEEPS,
    value: KEEP.id,
    onPick: (id) => {
      KEEP = KEEPS.find((k) => k.id === id) ?? KEEP
    },
  })
  const tag = Object.assign(document.createElement('span'), { className: 'lbl', textContent: 'keep' })
  pg.put(...(panel.clock.shared ? [] : [live]), tag, keeps)

  // ── geometry ──────────────────────────────────────────────────────────────────────────────────────────────────────
  let W = 0,
    H = 0,
    CX = 0,
    CY = 0,
    R = 0,
    FAR = 0,
    ZOOM = 1,
    ZNOW = 1,
    lastReal = performance.now(),
    hover = null,
    HIT = [] // HIT: what was drawn last frame, for the pointer: [x, y, radius, wait]
  const R0 = 16 // the centre: you
  const { el: cv, g: ctx } = canvas(pg.chart, {
    observe: panel.observe,
    onSize(w, h) {
      W = w
      H = h
      CX = W / 2
      CY = H / 2
      R = Math.max(40, Math.min(W / 2 - 14, H / 2 - 14))
      FAR = Math.hypot(W, H) / 2
    },
  })
  // Distance is the length of the wait, on a scale that gives a minute and a day room alike. The rings run on past
  // the edges of the page, so the radar fills whatever it is given. As it opens, the longest wait in the record (a day
  // at least) just fits the page's shorter side; the wheel zooms: in, and the short waits near you spread out; out,
  // and the long ones come back from beyond the edges.
  const EDGE = [DAY, 2 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY].find((l) => l >= LONGEST) ?? LONGEST,
    K = 5 * MIN
  const rad = (ms) => R0 + (R - R0) * ZNOW * (Math.log1p(Math.max(0, ms) / K) / Math.log1p(EDGE / K))
  const RINGS = [
    MIN,
    5 * MIN,
    15 * MIN,
    30 * MIN,
    HOUR,
    3 * HOUR,
    6 * HOUR,
    12 * HOUR,
    DAY,
    2 * DAY,
    3 * DAY,
    7 * DAY,
    14 * DAY,
    30 * DAY,
    90 * DAY,
    365 * DAY,
    3650 * DAY,
    36500 * DAY,
  ]
  const ZMIN = 0.9,
    ZMAX = 8 // never so far out that the rings stop short of the page's edges
  const text = (t, x, y, c, font, align = /** @type {CanvasTextAlign} */ ('center')) => {
    ctx.font = font
    ctx.fillStyle = c
    ctx.textAlign = align
    ctx.fillText(t, x, y)
  }

  function draw(T) {
    const real = Math.min((performance.now() - lastReal) / 1000, 0.1)
    lastReal = performance.now()
    ZNOW =
      Math.abs(Math.log(ZOOM / ZNOW)) < 1e-4
        ? ZOOM
        : ZNOW * Math.exp(Math.log(ZOOM / ZNOW) * (1 - Math.exp(-real * 10)))
    ctx.clearRect(0, 0, W, H)
    HIT = []
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 1
    // the rings: lengths of waiting — the ones on the page that have room between them
    const rings = []
    for (const l of RINGS) {
      const r = rad(l)
      if (r > FAR) break
      if (r - (rings.at(-1)?.r ?? R0) >= 26) rings.push({ l, r })
    }
    for (const { l, r } of rings) {
      const firm = l === DAY
      ctx.strokeStyle = fade(INK.text, firm ? 0.2 : 0.09)
      ctx.beginPath()
      ctx.arc(CX, CY, r, 0, TAU)
      ctx.stroke()
    }
    // what there is at this moment: the waits still open, and the ones that ended within the range
    const open = [],
      over = []
    for (const w of WAITS) {
      if (w.a >= T) continue
      if (w.b == null || w.b > T) open.push(w)
      else if (T - w.b <= KEEP.ms) over.push(w)
    }
    const pos = (w, len) => {
      const r = rad(len)
      return [CX + Math.sin(w.th) * r, CY - Math.cos(w.th) * r]
    }
    // the waits that are over: a ring each, where the blip stopped; the older, the fainter
    for (const w of over) {
      const [x, y] = pos(w, w.b - w.a),
        age = Number.isFinite(KEEP.ms) ? (T - w.b) / KEEP.ms : (T - w.b) / Math.max(DAY, T - WAITS[0].a)
      ctx.globalAlpha = hover ? (hover === w ? 1 : 0.15) : 0.85 - 0.6 * Math.min(1, age)
      ctx.strokeStyle = KINDS[w.status].c
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, TAU)
      ctx.stroke()
      HIT.push(x, y, 8, w)
    }
    // the waits still open: a line back to you, a solid blip, its name and how long
    const named = []
    for (const w of [...open].sort((p, n) => p.a - n.a)) {
      const len = T - w.a,
        dim = hover && hover !== w
      let [x, y] = pos(w, len)
      {
        const f = Math.min(1, (W / 2 - 12) / Math.abs(x - CX || 1e-9), (H / 2 - 12) / Math.abs(y - CY || 1e-9))
        x = CX + (x - CX) * f
        y = CY + (y - CY) * f
      } // off the page: held at its edge, still in its direction
      ctx.globalAlpha = dim ? 0.2 : 0.5
      ctx.strokeStyle = KINDS.open.c
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(CX + Math.sin(w.th) * R0, CY - Math.cos(w.th) * R0)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.globalAlpha = dim ? 0.3 : 1
      ctx.fillStyle = KINDS.open.c
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, TAU)
      ctx.fill()
      ctx.strokeStyle = BG
      ctx.lineWidth = 1.5
      ctx.stroke()
      HIT.push(x, y, 10, w)
      if (W >= 220) {
        const name = `${w.feature} · ${durationMinutes(len)}`,
          font = `600 11px ${FONT}`
        ctx.font = font
        const tw = ctx.measureText(name).width,
          left = x < CX ? x - 12 - tw > 4 : x + 12 + tw > W - 4,
          tx = left ? x - 11 - tw : x + 11,
          box = [tx - 3, tx + tw + 3, y - 8, y + 8]
        if (!named.some((b) => box[0] < b[1] && box[1] > b[0] && box[2] < b[3] && box[3] > b[2])) {
          named.push(box)
          text(name, tx, y + 0.5, C.text, font, 'left')
        }
      }
    }
    ctx.globalAlpha = 1
    // the lengths of the rings, along a line up from the centre
    if (Math.min(W, H) >= 200) {
      let last = CY - R0 - 4
      for (const { l, r } of rings) {
        const y = CY - r
        if (last - y < 14 || y < 8) continue
        last = y
        const name = durationMinutes(l).replace(/ 00 m$| 0 h$/, ''),
          font = `10px ${FONT}`
        ctx.font = font
        const tw = ctx.measureText(name).width
        ctx.fillStyle = BG
        ctx.fillRect(CX - tw / 2 - 4, y - 6, tw + 8, 12)
        text(name, CX, y + 0.5, l === DAY ? INK.grey81 : INK.dim, font)
      }
    }
    // you
    ctx.fillStyle = BG
    ctx.beginPath()
    ctx.arc(CX, CY, R0, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = open.length ? KINDS.open.c : fade(INK.text, 0.55)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(CX, CY, R0, 0, TAU)
    ctx.stroke()
    text('you', CX, CY + 0.5, C.text, `600 10px ${FONT}`)
    if (!open.length && !over.length && W > 240)
      text('Nothing has waited on you in this stretch.', CX, CY + R0 + 18, INK.dim, `12px ${FONT}`)

    const oldest = open[0],
      lens = over.map((w) => w.b - w.a).sort((p, n) => p - n),
      longest = over.reduce((m, w) => (!m || w.b - w.a > m.b - m.a ? w : m), null)
    pg.stats([
      ['waiting on you now', open.length || 'none', open.length ? KINDS.open.c : undefined],
      ['oldest', oldest ? `${oldest.feature} · ${durationMinutes(T - oldest.a)}` : '—'],
      ['waits that are over', over.length],
      ['usually', lens.length ? durationMinutes(lens[Math.floor(lens.length / 2)]) : '—'],
      ['longest', longest ? `${longest.feature} · ${durationMinutes(longest.b - longest.a)}` : '—'],
    ])
  }

  // The wheel zooms the radar about you.
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      ZOOM = Math.max(ZMIN, Math.min(ZMAX, ZOOM * Math.exp(-(e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0016)))
    },
    { passive: false },
  )

  // ── pointer ───────────────────────────────────────────────────────────────────────────────────────────────────────
  let NOW = 0
  pg.tip = (e) => {
    hover = null
    if (!e) return null
    const { x: px, y: py } = panel.point(e, cv)
    let best = Infinity
    for (let i = 0; i < HIT.length; i += 4) {
      const d = Math.hypot(px - HIT[i], py - HIT[i + 1])
      if (d <= HIT[i + 2] && d < best) {
        best = d
        hover = HIT[i + 3]
      }
    }
    const w = hover
    if (!w) return null
    const isOpen = w.b == null || w.b > NOW,
      b = isOpen ? NOW : w.b
    return card(
      w.feature,
      isOpen ? `${w.status} · waiting on you` : `${w.status} · picked up again`,
      [
        ['stopped', `${monthDay(w.a)} · ${clock(w.a)}`],
        [isOpen ? 'waiting' : 'waited', durationMinutes(b - w.a)],
        ...(isOpen
          ? []
          : [['work began again', `${monthDay(b) === monthDay(w.a) ? '' : monthDay(b) + ' · '}${clock(b)}`]]),
        ['why', w.why],
        ['next', w.next],
      ].filter(([, v]) => v),
    )
  }

  pg.onFrame((t) => {
    const now = wall()
    if (!LIVE && !panel.clock.shared && t >= now) setLive(true) // a look back that has caught up with the clock
    const T = LIVE ? now : t
    if (LIVE) {
      pg.seek(T)
      if (playBtn.textContent === '▶') press(playBtn)
    } // live is never paused
    NOW = at(T)
    draw(NOW)
    pg.retip()
  })
}
