// What each kind of fleet agent cost over time, from every fleet session whose transcripts are still on this
// machine (from the monitor: lib/api.js).
//
// One ridge per kind of agent, all on one height scale, so a tall orchestrator ridge over a low review ridge
// is a real difference. A ridge is drawn in steps because a step is what was added up: ten minutes when a day
// is on screen, longer steps as more time is.
//
// What is recorded and what is worked out: each session's cost per model is recorded, subagents included.
// Which agent the money went to is not, so a model's cost is split by the tokens each agent used
// (monitor/collect/spend.mjs). Totals are the recorded ones — but for a session that has not ended: it records its
// cost when it does, so until then it is an estimate from its tokens, drawn lighter, and its dollars carry a ≈.
//
// Whose spend: the dashboard's context (lib/context.js) — one project's, or all of them together.
//
// This is a live view replayed: the playhead is "now". The views, switched at the top, are the live ones:
//   · last 24 h / 3 d / 7 d — that much behind now, and a chosen amount ahead of it (+1 h, +6 h, +24 h)
//   · this fleet — from when the running fleet session began to when it is expected to be done, as in 16
//   · all — everything on record
// Zooming or panning by hand leaves the view; picking it again goes back to following now.
//
// Left of now is what had been spent by then, drawn exactly. Right of it is only what the fleet could have
// known at that moment, drawn coarsely (lib/forecast.js, as in 16):
//   · only features the running fleet session holds have a future at all; with no fleet running, nothing is drawn
//   · the stages a feature has left are certain; when each will fall is not, so no step-by-step future is drawn
//   · instead each kind of agent gets one wedge from now to the right edge, as tall as the dollars still expected of it
//   · a stage's length is an estimate — the build's from its task count once the plan is written, a median before
//   · what it costs is what that stage usually cost an hour, per kind of agent, on features that landed earlier
//   · so the forecast tightens as it goes: the plan pins the build, finished tasks shorten it, and the past replaces it
// Flat SVG that always exactly fills its container, like 16 · Fleet run.
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { scrollBar } from '../../ui/layout/scrollview/scrollview.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import { label, estimates, place, predict, walk1 } from '../../lib/forecast.js'
import { esc, clock as hhmm, monthDay } from '../../lib/text.js'
import { HOUR } from '../../schema/units.js'

export async function mount(panel) {
  const U = panel.uid(''),
    set = panel.options
  const [SPEND_IN, FLEET_IN] = await Promise.all([panel.data.spend(), panel.data.fleet()])
  if (!SPEND_IN || !FLEET_IN)
    throw new Nothing('No fleet has run in this project yet — or the monitor is not running (npm run dev:all).')
  const DATA = SPEND_IN,
    FLEET = FLEET_IN
  if (!DATA.cells?.length) throw new Nothing('No fleet session of this project recorded what it cost.')
  const GREY = '#aebcd6'
  const COLOR = {
    orchestrator: LANE.build,
    audit: KIND.audit,
    implement: KIND.implement,
    review: KIND['task-review'],
    fix: KIND.fix,
    walk: KIND.walk,
    other: '#8d97a8',
  }
  const MEANS = {
    orchestrator: 'the run’s own session: reads the plan, sends the others out',
    audit: 'checks the spec against the code',
    implement: 'builds one task',
    review: 'reviews a task, a fix or the whole branch',
    fix: 'works a review’s findings',
    walk: 'walks the finished feature',
    other: 'anything else a run sent out',
  }

  // time is hours from local midnight of the first day with spend, to midnight after the last
  const day0 = new Date(DATA.cells[0] * DATA.step)
  day0.setHours(0, 0, 0, 0)
  const dayN = new Date(Math.max(DATA.cells.at(-4) * DATA.step, Date.now()))
  // …or after today, whichever is later: now is always on the axis, for a dashboard that is live
  dayN.setHours(24, 0, 0, 0)
  const A = +day0,
    N = Math.round((dayN - A) / HOUR),
    PER = Math.round(HOUR / DATA.step),
    NC = N * PER // PER: recorded steps in an hour
  const END = N + 24 // the axis runs a day past the last record: room to look ahead from the latest moment
  const at = (h) => new Date(A + h * HOUR)
  const clock = (h) => hhmm(at(h))
  const date = (h) => monthDay(at(h))
  const usd = (v) => (v >= 100 ? '$' + Math.round(v).toLocaleString('en-US') : '$' + v.toFixed(2))
  const about = (v) => '≈ $' + (v >= 10 ? Math.round(v) : v.toFixed(1)) // an estimate is not given to the cent
  const dur = (h) =>
    h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${h.toFixed(1)} h` : `${Math.round(h * 60)} min`

  // one row per kind of agent that cost anything: running dollars, so any stretch is one subtraction
  const running = (v) => {
    const c = new Float64Array(NC + 1)
    for (let i = 0; i < NC; i++) c[i + 1] = c[i] + v[i]
    return c
  }
  const ROLES = DATA.roles.map((name, ri) => ({ name, ri, c: COLOR[name] ?? GREY }))
  let ROWS, CUM, NIGHT, GUESS // GUESS: how much of it is estimated
  /** add up what is on record; again each time there is more of it (below) */
  function tally() {
    const step = (k, l) => Math.floor((l[k] * DATA.step - A) / DATA.step)
    // g: of which estimated
    for (const r of ROLES) Object.assign(r, { v: new Float64Array(NC), g: new Float64Array(NC), models: {}, total: 0 })
    for (let k = 0; k < DATA.cells.length; k += 4) {
      const r = ROLES[DATA.cells[k + 1]],
        d = DATA.cells[k + 3],
        m = DATA.models[DATA.cells[k + 2]]
      r.v[step(k, DATA.cells)] += d
      r.total += d
      r.models[m] = (r.models[m] ?? 0) + d
    }
    const guess = DATA.guess ?? []
    for (let k = 0; k < guess.length; k += 4) ROLES[guess[k + 1]].g[step(k, guess)] += guess[k + 3]
    ROWS = ROLES.filter((r) => r.total > 0)
    for (const r of ROWS) {
      r.cum = running(r.v)
      r.gcum = running(r.g)
    }
    const all = (of) => Float64Array.from({ length: NC }, (_, i) => ROWS.reduce((n, r) => n + r[of][i], 0)),
      tot = all('v')
    CUM = running(tot)
    GUESS = running(all('g'))
    NIGHT = running(tot.map((v, i) => (at(i / PER).getHours() < 6 ? v : 0)))
  }
  tally()
  const upto = (cum, h) => {
    const p = Math.max(0, Math.min(h, N)) * PER,
      k = Math.min(Math.floor(p), NC - 1)
    return cum[k] + (cum[k + 1] - cum[k]) * (p - k)
  } // a step under way counts for the part gone
  const spent = (cum, a, b) => upto(cum, b) - upto(cum, a)
  const near = (g, a, b) => (spent(g, a, b) >= 0.005 ? '≈ ' : '') // before a sum with an estimate in it

  // How long a step is drawn depends on how much time is on screen. Each step length has its own height scale:
  // the highest rate any kind of agent reached over a step that long.
  const BINS = [1 / PER, 0.5, 1, 2, 6, 24],
    BIN_NAME = ['these 10 minutes', 'this half hour', 'this hour', 'these 2 hours', 'these 6 hours', 'this day'],
    scales = new Map()
  const scale = (bin) => {
    if (!scales.has(bin)) {
      const m = Math.round(bin * PER),
        peak = { v: 0, h: 0, ri: 0 }
      ROWS.forEach((r, ri) => {
        for (let b = 0; (b + 1) * m <= NC; b++) {
          const v = (r.cum[(b + 1) * m] - r.cum[b * m]) / bin
          if (v > peak.v) Object.assign(peak, { v, h: b * bin, ri })
        }
      })
      scales.set(bin, { m, max: peak.v || 1, peak })
    }
    return scales.get(bin)
  }

  // The fleet's own records: which features each session held, and what each run cost per kind of agent.
  // Estimates are made per session, from the features that had landed before it began (as in 16).
  const FEATS = FLEET.sessions.flatMap((s) => s.features)
  FEATS.forEach(label)
  const cost = new Map()
  for (let k = 0; k < (DATA.runs ?? []).length; k += 5) {
    const key = DATA.runs.slice(k, k + 3).join('|'),
      u = cost.get(key) ?? cost.set(key, new Float64Array(DATA.roles.length)).get(key)
    u[DATA.runs[k + 3]] += DATA.runs[k + 4]
  }
  for (const f of FEATS) {
    for (const r of f.runs) r.usd = cost.get([f.name, r.lane, r.n].join('|'))
    f.priced = f.runs.some((r) => r.usd)
  }
  // one still in flight has not ended where its record does: that is only when it was read
  for (const s of FLEET.sessions)
    for (const f of s.features)
      if (f.open) {
        f.b = s.b = A + END * HOUR
        for (const r of f.runs) if (r.open) r.b = f.b
      }
  const SESS = FLEET.sessions.map((s) => {
    const over = FEATS.filter((f) => !f.open),
      before = over.filter((f) => f.b <= s.a),
      others = over.filter((f) => !s.features.includes(f)),
      hist = before.length >= 5 ? before : others
    return {
      ms: [s.a, s.b],
      feats: s.features,
      est: estimates(hist, HOUR),
      hist:
        before.filter((f) => f.priced).length >= 5 ? before.filter((f) => f.priced) : others.filter((f) => f.priced),
    }
  })
  for (const f of FEATS) place(f, A, HOUR)
  // what a stage usually costs an hour, per kind of agent: everything those runs cost over everything they ran
  const STAGES = ['audit', 'plan', 'build', 'walk']
  for (const s of SESS) {
    s.a = (s.ms[0] - A) / HOUR
    s.b = (s.ms[1] - A) / HOUR
    const per = (runs, hours) =>
      Float64Array.from(DATA.roles, (_, ri) => (hours > 0 ? runs.reduce((n, r) => n + r.usd[ri], 0) / hours : 0))
    s.rate = Object.fromEntries(
      STAGES.map((l) => {
        const runs = s.hist.flatMap((f) => f.runs.filter((r) => r.usd && r.label === l))
        return [
          l,
          per(
            runs,
            runs.reduce((n, r) => n + (r.b - r.a), 0),
          ),
        ]
      }),
    )
    // after the first walk — sign-off, fixes, repeat walks, the merge — only the stretch as a whole has a usual cost
    const walked = s.hist.filter(walk1)
    s.rate.after = per(
      walked.flatMap((f) => f.runs.filter((r) => r.usd && r.a >= walk1(f).b)),
      walked.reduce((n, f) => n + (f.b - walk1(f).b), 0),
    )
  }
  const LIVE = SESS.filter((s) => s.b > 0 && s.a < N)
  const NONE = { by: [], total: 0, end: 0, sd: 0, left: new Map() }

  /**
   * What could be said at hour T about spend still to come: dollars per kind of agent, which stages they are for, and
   * when it should end.
   */
  function ahead(T) {
    const parts = []
    let end = T,
      sd = 0
    for (const s of LIVE) {
      if (T < s.a || T >= s.b) continue // only a fleet that is running has a queue to look down
      const lanes = new Map() // project → when its build lane frees up: each project's fleet has its own
      for (const f of s.feats) {
        if (T >= f.b) continue
        const free = lanes.get(f.project) ?? T,
          p = predict(f, T, s.est, T < f.a ? free : T) // a queued feature starts when the build lane frees up
        lanes.set(f.project, Math.max(free, p.segs.findLast((g) => g.label === 'build')?.b ?? T))
        for (const g of p.segs)
          if (s.rate[g.label]) parts.push({ a: g.a, b: g.b, rate: s.rate[g.label], f, label: g.label })
        if (p.after) parts.push({ a: p.after[0], b: p.after[1], rate: s.rate.after, f, label: 'after the walk' })
        if (p.end > end) {
          end = p.end
          sd = p.sd
        }
      }
    }
    const by = ROWS.map((r) => parts.reduce((n, g) => n + g.rate[r.ri] * (g.b - g.a), 0)),
      left = new Map()
    for (const g of parts) left.set(g.f.name, [...(left.get(g.f.name) ?? []), g.label])
    return { by, total: by.reduce((n, v) => n + v, 0), end, sd, left }
  }

  // One scale for every wedge: the most any one kind of agent was ever still expected to cost fills a row.
  let AMAX = 1
  for (const s of LIVE)
    for (let T = Math.max(s.a, 0); T < Math.min(s.b, (Date.now() - A) / HOUR + 0.5); T += 0.5)
      AMAX = Math.max(AMAX, ...ahead(T).by)

  // The views. A period view is "the last so much, and this much ahead"; the fleet view is one fleet session.
  const VIEWS = [
      { id: '24h', name: 'last 24 h', h: 24 },
      { id: '3d', name: '3 d', h: 72 },
      { id: '7d', name: '7 d', h: 168 },
      { id: 'fleet', name: 'this fleet' },
      { id: 'all', name: 'all' },
    ],
    AHEADS = [1, 6, 24]
  let VIEW = VIEWS.find((v) => v.id === set.p),
    AHEAD = +set.ahead
  const last = LIVE.at(-1)

  const pg = page(panel, {
    source: 'the fleet worktrees’ Claude transcripts (times, models, token counts and each session’s recorded cost)',
    real: `real records · ${DATA.project}`,
    encoding:
      'one ridge per kind of agent · height = $ per hour, one shared scale · left of now: recorded cost, split across a session’s agents by the tokens each used · right of now: a wedge per kind, as tall as the dollars still expected of it (stages the running fleet has left × what each usually costs) — nothing when no fleet is running · scroll zooms, drag pans; pick a view again to follow now',
    time: {
      end: N,
      rate: 1 / 3600,
      speeds: [1, 60, 600, 3600, 21600, 86400],
      speedNames: ['real time', '1 min/s', '10 min/s', '1 h/s', '6 h/s', '1 day/s'],
      speed: 2,
      speedMenu: true,
      // the replay opens part-way into the latest fleet session, as a live view would be found
      start: last ? Math.min(N, last.a + (last.b - last.a) * 0.3) : Math.max(0, N - 24),
      // on a dashboard: the moment its shared clock is showing — live when the timeline is live
      ms: (ms) => (ms - A) / HOUR,
      label: (h) => `${date(Math.min(h, N - 1e-6))} · ${clock(h)}`,
    },
    legend: [
      ...ROWS.map((r) => ({ c: r.c, label: r.name, shape: 'sq' })),
      ...(DATA.guessed
        ? [{ c: GREY, label: '≈ estimated: still running, no cost recorded yet', shape: 'sq soft' }]
        : []),
      { c: GREY, label: 'fleet session', shape: 'bar' },
      { c: GREY, label: 'still expected: height at now = dollars to come', shape: 'sq soft' },
      { c: '#fff', label: '00:00–06:00', shape: 'sq soft' },
    ],
  })
  let follow = true // the window keeps to its view; a zoom or pan by hand lets go of it
  const views = pg.choice({
    title: 'how much time to watch',
    options: VIEWS.map((v) => [v.id, v.name]),
    value: '',
    pick(id) {
      VIEW = VIEWS.find((v) => v.id === id)
      follow = true
      snap = true
      mark()
    },
  })
  const aheads = pg.choice({
    title: 'how far past now a period view shows',
    options: AHEADS.map((h) => [h, `+${h} h`]),
    value: AHEAD,
    pick(h) {
      AHEAD = h
      follow = true
      snap = true
      mark()
    },
  })
  const mark = () => {
    views.set({ value: follow ? VIEW.id : '' })
    aheads.set({ value: AHEAD, off: !follow || !VIEW.h })
    shown = -1
  }
  pg.put(views, aheads)

  // Layout. The window of time on screen is [V0, V0 + SPAN] hours.
  const AXIS = 26,
    PADL = 118,
    PADR = 50,
    OVER = 1.8,
    MINSPAN = 2 // OVER: how many rows tall the highest step stands
  let W,
    H,
    PX,
    ROW,
    BIN,
    SC,
    x,
    base,
    y,
    V0 = 0,
    SPAN = END,
    dirty = true,
    held = false,
    snap = true,
    els = {}
  const rub = (d, dim) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / dim + 1)) * dim
  const stretch = (v, lo, hi, dim, k = 1) =>
    v < lo ? lo + rub((v - lo) * k, dim) / k : v > hi ? hi + rub((v - hi) * k, dim) / k : v

  // Rows never get too thin to read: a row keeps MINROW px — its two lines of label and a gap to the next. When the
  // panel is too short for all of them at that, it shows as many whole rows as fit and the rest scroll, a row at a time
  // (each row then keeps to its own strip, so none is cut by the top edge). The scrolling is a real scroll position —
  // an unseen box over the chart, with the shared scroll bar (ui/layout/scrollview) on it — so the bar can be dragged
  // too.
  const MINROW = 38
  const scroller = document.createElement('div'),
    spacer = document.createElement('div')
  scroller.style.cssText = 'position:absolute;overflow-y:auto;overflow-x:hidden;pointer-events:none'
  scroller.append(spacer)
  pg.chart.after(scroller)
  const rail = scrollBar(scroller)
  let MAXS = 0,
    S = 0,
    RIX = 0,
    settle = null // MAXS: how far it can scroll (px) · S: where it is · RIX: the row at the top
  const shift = () => {
    for (const g of [els.rows, els.labs]) g?.setAttribute('transform', `translate(0 ${-S.toFixed(1)})`)
  }
  scroller.addEventListener('scroll', () => {
    S = scroller.scrollTop
    shift()
    settle?.()
    settle = panel.after(140, () => {
      RIX = Math.round(S / ROW)
      const to = Math.min(MAXS, RIX * ROW)
      if (Math.abs(to - scroller.scrollTop) > 0.5) scroller.scrollTo({ top: to, behavior: 'smooth' })
    }) // it comes to rest on a row
  })

  function layout() {
    dirty = false
    W = pg.chart.clientWidth
    H = pg.chart.clientHeight
    const bottom = H - AXIS - 12,
      n = ROWS.length
    const fits = (bottom - 10) / (n - 1 + OVER) >= MINROW,
      top = 10,
      room = bottom - top
    const over = fits ? OVER : 1,
      shownRows = fits ? n : Math.max(1, Math.min(n, Math.floor(room / MINROW))),
      row = Math.max(12, room / (shownRows - 1 + over))
    ROW = row
    MAXS = (n - shownRows) * row
    RIX = Math.min(RIX, n - shownRows)
    S = RIX * row
    scroller.style.top = pg.chart.offsetTop + 'px'
    scroller.style.left = pg.chart.offsetLeft + 'px'
    scroller.style.width = pg.chart.offsetWidth + 'px'
    scroller.style.height = pg.chart.offsetHeight + 'px'
    spacer.style.height = scroller.clientHeight + MAXS + 'px'
    if (Math.abs(scroller.scrollTop - S) > 0.5) scroller.scrollTop = S
    rail.refresh()
    PX = (W - PADL - PADR) / SPAN
    BIN = BINS.find((b) => b * PX >= 5) ?? BINS.at(-1)
    SC = scale(BIN)
    // a round rate that fits inside one row
    const TICK = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].findLast((v) => v <= SC.max / over) ?? SC.max / over
    x = (h) => PADL + (h - V0) * PX
    base = (i) => top + (over + i) * row // where it stands before any scrolling
    y = (i, v) => base(i) - (v / SC.max) * over * row
    const b0 = Math.max(0, Math.floor(V0 / BIN)),
      b1 = Math.min(Math.round(N / BIN), Math.ceil((V0 + SPAN) / BIN)),
      X = (h) => x(h).toFixed(1)
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><clipPath id="${U}past"><rect id="${U}pastRect" x="${PADL}" y=0 width=0 height="${H}"/></clipPath><clipPath id="${U}plot"><rect x="${PADL}" y=0 width="${W - PADL - PADR}" height="${H}"/></clipPath><clipPath id="${U}rowsClip"><rect x=0 y="${fits ? 0 : top + 1}" width="${W}" height="${fits ? H : bottom - top}"/></clipPath></defs><g clip-path="url(#${U}plot)">`
    // nights, once a day is wide enough to tell one from the next
    if (PX * 24 >= 36)
      for (let d = Math.floor(V0 / 24) * 24; d < V0 + SPAN; d += 24)
        s += `<rect x="${X(d)}" y="6" width="${(6 * PX).toFixed(1)}" height="${H - AXIS - 6}" fill="#fff" fill-opacity=".03"/>`
    const step = [1 / 6, 0.25, 0.5, 1, 2, 3, 6, 12, 24, 48, 96, 168, 336].find((h) => h * PX >= 64) ?? 336
    let axis = ''
    for (let k = Math.ceil(V0 / step); k * step <= V0 + SPAN; k++) {
      const h = k * step,
        midnight = Math.abs(h / 24 - Math.round(h / 24)) < 1e-6
      s += `<path d="M${X(h)} 6V${H - AXIS}" stroke="#3a4760" stroke-opacity="${midnight ? 0.4 : 0.2}"/>`
      if (x(h) < W - PADR - 14)
        axis += `<text x="${X(h)}" y="${H - 8}" text-anchor="middle">${step >= 24 || midnight ? date(h) : clock(h)}</text>`
    }
    // when the fleet was running: a bar along the foot of the chart
    s += `<g clip-path="url(#${U}past)">`
    LIVE.forEach((f, k) => {
      if (f.b < V0 || f.a > V0 + SPAN) return
      const w = Math.max((f.b - f.a) * PX, 2).toFixed(1)
      pg.tips.set(`s${k}`, () =>
        card(f.feats.map((t) => t.name).join(', '), 'fleet session', [
          ['Began', `${date(f.a)} · ${clock(f.a)}`],
          [f.b > NOW ? 'Running for' : 'Ran', dur(Math.min(f.b, NOW) - f.a)],
          ['Features', f.feats.length],
          ['Fleet’s own total', usd(f.feats.reduce((n, t) => n + t.cost, 0))],
        ]),
      )
      s += `<rect x="${X(f.a)}" y="${H - AXIS - 5}" width="${w}" height="3" rx="1.5" fill="${GREY}" fill-opacity=".55"/><rect data-tip="s${k}" x="${X(f.a)}" y="${H - AXIS - 11}" width="${w}" height="12" fill="transparent"/>`
    })
    s += `</g><g id="${U}foot"></g><g clip-path="url(#${U}rowsClip)"><g id="${U}rows" transform="translate(0 ${-S.toFixed(1)})">`
    let labels = ''
    ROWS.forEach((r, i) => {
      const yb = base(i).toFixed(1),
        val = (b) => (r.cum[(b + 1) * SC.m] - r.cum[b * SC.m]) / BIN,
        est = (b) => (r.gcum[(b + 1) * SC.m] - r.gcum[b * SC.m]) / BIN
      // each stretch of steps with spend is one closed shape; a step with none stays on the floor
      const steps = (v) => {
        let d = ''
        for (let b = b0; b < b1;) {
          if (!(v(b) > 1e-6)) {
            b++
            continue
          }
          d += `M${X(b * BIN)} ${yb}`
          for (; b < b1 && v(b) > 1e-6; b++) d += `V${y(i, v(b)).toFixed(1)}H${X((b + 1) * BIN)}`
          d += `V${yb}Z`
        }
        return d
      }
      // what is recorded, solid; what is estimated on top of it, lighter
      const d = steps(val),
        rec = steps((b) => val(b) - est(b))
      let g = ''
      for (let b = b0; b < b1; b++)
        if (est(b) > 1e-6) {
          const lo = y(i, val(b) - est(b)).toFixed(1)
          g += `M${X(b * BIN)} ${lo}V${y(i, val(b)).toFixed(1)}H${X((b + 1) * BIN)}V${lo}Z`
        }
      pg.tips.set(`r${i}`, () =>
        card(r.name, MEANS[r.name] ?? 'kind of agent', [
          ['Spend, all on record', near(r.gcum, 0, N) + usd(r.total)],
          ['Share', Math.round((r.total / CUM[NC]) * 100) + '%'],
          ['Agents', DATA.agents[r.name]],
          ...Object.entries(r.models)
            .sort((p, q) => q[1] - p[1])
            .map(([m, v]) => [m, usd(v)]),
        ]),
      )
      s += `<path d="M${PADL} ${yb}H${W - PADR}" stroke="${r.c}" stroke-opacity=".22"/><path d="M${PADL} ${y(i, TICK).toFixed(1)}H${W - PADR}" stroke="#fff" stroke-opacity=".07" stroke-dasharray="2 5"/>`
      s += `<g id="${U}fc${i}"></g>` // what is expected, redrawn as now moves
      // a lower ridge stands in front of the one above it: a dark backing, then the colour
      s += `<g clip-path="url(#${U}past)"><path d="${d}" fill="#06080c" fill-opacity=".85"/>${g ? `<path class=ridge data-tip="r${i}" d="${g}" fill="${r.c}" fill-opacity=".2" stroke="${r.c}" stroke-opacity=".6" stroke-width="1" stroke-dasharray="3 2"/>` : ''}<path class=ridge data-tip="r${i}" d="${rec}" fill="${r.c}" fill-opacity=".42" stroke="${r.c}" stroke-width="1.25" stroke-linejoin="round"/></g>`
      labels +=
        `<rect x="10" y="${base(i) - 25}" width="8" height="8" rx="2" fill="${r.c}"/><text class=b x="24" y="${base(i) - 17}">${esc(r.name)}</text><text id="${U}tot${i}" x="24" y="${base(i) - 3}"></text>` +
        `<text x="${W - PADR + 6}" y="${y(i, TICK) + 4}" fill-opacity="${i ? 0.45 : 1}">$${TICK}/h</text>`
    })
    const pk = SC.peak
    s += `</g></g></g>${axis}<g clip-path="url(#${U}rowsClip)"><g id="${U}labs" transform="translate(0 ${-S.toFixed(1)})">${labels}<text id="${U}peak" class="b" text-anchor="middle" x="${Math.max(PADL + 60, Math.min(W - PADR - 60, x(pk.h + BIN / 2)))}" y="${Math.max(14, y(pk.ri, pk.v) - 7)}">${usd(pk.v)} an hour · ${ROWS[pk.ri].name}</text></g></g>`
    s += `<path id="${U}hover" d="M0 6V${H - AXIS}" stroke="#e8ecf2" stroke-opacity=".4" style="display:none;pointer-events:none"/><path id="${U}playhead" d="M0 0V${H - AXIS + 4}" stroke="#e8ecf2" stroke-opacity=".9"/></svg>`
    pg.chart.innerHTML = s
    const $ = (id) => pg.chart.querySelector('#' + U + id)
    els = {
      rows: $('rows'),
      labs: $('labs'),
      past: $('pastRect'),
      foot: $('foot'),
      fc: ROWS.map((_, i) => $('fc' + i)),
      head: $('playhead'),
      hover: $('hover'),
      peak: $('peak'),
      tot: ROWS.map((_, i) => $('tot' + i)),
    }
    drawn = shown = -1
  }

  // By hand: scroll zooms the window around the pointer, a sideways swipe or a drag moves it. Any of these lets go of
  // the view.
  const look = (v0, span = SPAN, free = false) => {
    SPAN = Math.max(Math.min(span, END), MINSPAN)
    V0 = free ? v0 : Math.max(0, Math.min(END - SPAN, v0))
    dirty = true
    if (follow) {
      follow = false
      mark()
    }
  }
  pg.chart.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (MAXS > 0 && !e.ctrlKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        scroller.scrollTop += e.deltaY
        return
      } // more rows than fit: up and down goes through them (pinch still zooms)
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return look(V0 + (e.deltaX / (W - PADL - PADR)) * SPAN)
      const f = (panel.point(e, pg.chart).x - PADL) / (W - PADL - PADR),
        h = V0 + f * SPAN,
        span = Math.max(Math.min(SPAN * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), END), MINSPAN)
      look(h - f * span, span) // the moment under the pointer stays under it
    },
    { passive: false },
  )
  let held0 = 0,
    moved = false
  pg.grab = () => {
    held0 = V0
    held = true
    moved = false
  }
  pg.drop = () => (held = false) // a window dragged past an edge springs back, in the frame loop
  pg.drag = (dx) => {
    if (!moved && Math.abs(dx) < 4) return
    moved = true
    look(stretch(held0 - dx / PX, 0, END - SPAN, W - PADL, PX), SPAN, true)
  } // a click is not a pan
  const win = pg.span.querySelector('.win'),
    nowTick = pg.span.querySelector('.now')
  let bar0 = null
  pg.span.addEventListener('pointerdown', (e) => {
    const r = pg.span.getBoundingClientRect(),
      h = ((e.clientX - r.left) / r.width) * END
    if (e.target !== win) look(h - SPAN / 2) // a click on the bar centres the window there
    bar0 = { x: e.clientX, v0: V0, w: r.width }
    pg.span.setPointerCapture(e.pointerId)
  })
  pg.span.addEventListener('pointermove', (e) => {
    if (bar0) look(bar0.v0 + ((e.clientX - bar0.x) / bar0.w) * END)
  })
  pg.span.addEventListener('pointerup', () => (bar0 = null))
  panel.observe(pg.chart, () => (dirty = true))

  /** the fleet session a moment belongs to: the one running, else the last one to have started */
  const fleetAt = (T) => LIVE.findLast((s) => s.a <= T) ?? LIVE[0]
  /** where the view's window should sit at T, and the stretch its figures cover: { v0, span, from, name } */
  function frame(T) {
    if (VIEW.h)
      return {
        v0: T - VIEW.h,
        span: VIEW.h + AHEAD,
        from: Math.max(0, T - VIEW.h),
        name: VIEW.name.replace(/^last /, ''),
      }
    const s = VIEW.id === 'fleet' && fleetAt(T)
    if (!s) return { v0: 0, span: END, from: 0, name: null }
    const end = T < s.b ? Math.max(FC.end + FC.sd, T) : s.b,
      pad = Math.max((end - s.a) * 0.04, 0.1) // to the estimated end and its give-or-take, as 16 does
    return { v0: s.a - pad, span: Math.max(end - s.a + pad * 2, MINSPAN), from: s.a, name: 'this fleet' }
  }

  // The hover line: what every kind of agent cost in the step under the pointer.
  let hoverX = null
  const placeHover = () => {
    if (els.hover) {
      els.hover.style.display = hoverX == null ? 'none' : ''
      els.hover.setAttribute('transform', `translate(${hoverX ?? 0} 0)`)
    }
  }
  pg.tip = (e, own) => {
    const px = e ? panel.point(e, pg.chart).x : -1
    hoverX = px >= PADL && px <= W - PADR ? px : null
    placeHover()
    if (hoverX == null) return own
    const m = V0 + (px - PADL) / PX
    if (m > NOW) {
      // right of now: only what was expected then, never what later turned out to happen
      if (!FC.total)
        return `<div class=tt>After ${clock(NOW)} <em>${date(NOW)}</em></div><div class=ts>no fleet is running, so nothing is expected</div>`
      return (
        `<div class=tt>Still to come <em>as of ${clock(NOW)}</em></div><div class=ts>expected ${about(FC.total)} · done about ${clock(FC.end)}${date(FC.end) === date(NOW) ? '' : ', ' + date(FC.end)}, give or take ${dur(FC.sd)}</div><div class=feats>` +
        ROWS.map((r, i) =>
          FC.by[i] >= 0.05
            ? `<i style="background:${r.c};opacity:.6"></i><div class=fn>${esc(r.name)}</div><div class=fs>${Math.round((FC.by[i] / FC.total) * 100)}%</div><div class=fv>${about(FC.by[i])}</div>`
            : '',
        ).join('') +
        `</div><div class=tn>${[...FC.left].map(([name, l]) => `${esc(name)}: ${l.join(', ')}`).join('<br>')}</div>`
      )
    }
    if (m < 0) return own
    const a = Math.floor(m / BIN) * BIN,
      b = Math.min(a + BIN, NOW),
      day = Math.floor(a / 24) * 24,
      tot = spent(CUM, a, b),
      on = LIVE.filter((f) => f.a < b && f.b > a) // a step still under way is told only as far as now
    let h = `<div class=tt>${BIN >= 24 ? date(a) : `${clock(a)}–${clock(a + BIN)}`} <em>${BIN >= 24 ? '' : date(a)}</em></div><div class=ts>${tot ? `${near(GUESS, a, b)}${usd(tot)} in ${BIN_NAME[BINS.indexOf(BIN)]}${b < a + BIN ? ' so far' : ''}` : 'nothing spent here'} · ${usd(spent(CUM, day, Math.min(day + 24, NOW)))} that day</div>`
    if (tot)
      h +=
        '<div class=feats>' +
        ROWS.map((r) => [r, spent(r.cum, a, b)])
          .filter(([, v]) => v > 0)
          .map(
            ([r, v]) =>
              `<i style="background:${r.c}"></i><div class=fn>${esc(r.name)}</div><div class=fs>${Math.round((v / tot) * 100)}%</div><div class=fv>${near(r.gcum, a, b)}${usd(v)}</div>`,
          )
          .join('') +
        '</div>'
    if (on.length)
      h += `<div class=tn>fleet working on ${esc(on.flatMap((f) => f.feats.map((t) => t.name)).join(', '))}</div>`
    return h + (own ? `<div class=own>${own}</div>` : '')
  }

  let drawn = -1,
    drawnH = -1,
    shown = -1,
    NOW = -1,
    FC = NONE
  pg.onFrame((T, moving) => {
    const now = performance.now(),
      dt = Math.min(now - (pg.lastMs ?? now), 100)
    pg.lastMs = now
    // What is on record is drawn as the record, on both sides of the playhead (as on 16 · Fleet run): a dashboard taken
    // back in time takes nothing off the chart. Only what lies past the record — past the present — is an estimate, and
    // it starts where the record ends (E), not at the playhead. On its own the page replays, and the record ends at T.
    const E = panel.clock.shared ? Math.max(T, Math.min(N, (panel.clock.live() - A) / HOUR)) : T
    if (E !== NOW) {
      NOW = E
      FC = ahead(E)
      drawn = -1
      if (hoverX != null) pg.retip()
    }
    if (follow) {
      // the window keeps to its view: a period slides with now, the fleet view stretches to the estimated end
      const f = frame(T),
        k = snap || VIEW.h ? 1 : 1 - Math.exp(-dt / 220) // estimates jump; the window glides after them
      if (W && (Math.abs(f.v0 - V0) * PX >= 0.5 || Math.abs(f.span - SPAN) * PX >= 0.5)) {
        V0 += (f.v0 - V0) * k
        SPAN += (f.span - SPAN) * k
        dirty = true
      }
      snap = false
    } else {
      // on its own, replaying: now is kept on screen as it plays. Not while the window is held, and not on a
      // dashboard's
      // clock — there now never stops, so a window moved by hand would be pulled straight back; it stays where it was
      // put
      // until a range is chosen again
      if (moving && !held && !panel.clock.shared && (T < V0 || T > V0 + SPAN * 0.92) && SPAN < END) {
        V0 = Math.max(0, Math.min(END - SPAN, T - SPAN * 0.3))
        dirty = true
      }
      if (!held && (V0 < 0 || V0 > END - SPAN)) {
        const to = V0 < 0 ? 0 : END - SPAN
        V0 = Math.abs(to - V0) * PX < 0.5 ? to : V0 + (to - V0) * (1 - Math.exp(-dt / 110))
        dirty = true
      }
    }
    if (dirty) {
      layout()
      placeHover()
      if (hoverX != null) pg.retip()
    }
    const w0 = Math.max(0, V0),
      w1 = Math.min(END, V0 + SPAN)
    win.style.left = (w0 / END) * 100 + '%'
    win.style.width = (Math.max(w1 - w0, 0) / END) * 100 + '%'
    nowTick.style.left = (T / END) * 100 + '%'
    const px = x(NOW),
      ph = x(T) // px: where the record ends · ph: the playhead
    if (Math.abs(px - drawn) >= 0.4 || Math.abs(ph - drawnH) >= 0.4) {
      drawn = px
      drawnH = ph
      els.past.setAttribute('width', Math.max(0, px - PADL))
      // The rest, as simply as it can be said: one wedge per kind of agent, from now to the right edge. Its height at
      // now is the dollars that kind is still expected to cost — one scale for all of them — so the wedges can be
      // compared at a glance, and each one sinks as its money is spent. When that happens is not drawn.
      const xr = W - PADR
      ROWS.forEach((r, i) => {
        const v = FC.by[i] ?? 0,
          yb = base(i),
          h = Math.max(Math.min(v / AMAX, 1) * ROW * 0.92, 2),
          d = `M${px.toFixed(1)} ${yb}V${(yb - h).toFixed(1)}L${xr} ${yb}Z`
        els.fc[i].innerHTML =
          v < 0.05 || px > xr - 2
            ? ''
            : `<path d="${d}" fill="#06080c" fill-opacity=".6"/><path d="${d}" fill="${r.c}" fill-opacity=".2" stroke="${r.c}" stroke-opacity=".6" stroke-linejoin="round"/>` +
              `<text x="${px < xr - 74 ? px + 7 : px - 7}" ${px < xr - 74 ? '' : 'text-anchor="end"'} y="${Math.max(yb - h - 5, 12).toFixed(1)}" fill="${r.c}">${about(v)} to come</text>`
      })
      // when the running session should be over: its bar carries on, faint, with a whisker for how far off that could
      // be
      const xe = x(FC.end),
        yf = H - AXIS - 3.5
      els.foot.innerHTML =
        FC.end > NOW
          ? `<rect x="${px}" y="${yf - 1.5}" width="${Math.max(xe - px, 0)}" height="3" fill="${GREY}" fill-opacity=".22"/><path d="M${Math.max(xe - FC.sd * PX, px)} ${yf - 6}H${xe + FC.sd * PX}M${xe} ${yf - 10}V${yf + 2}" stroke="${GREY}" stroke-opacity=".6" stroke-width="1.5"/><text x="${xe + 6}" y="${yf - 9}" fill-opacity=".8">est. done ${clock(FC.end)}</text>`
          : ''
      els.head.setAttribute('transform', `translate(${ph} 0)`)
      els.head.style.display = ph < PADL - 1 || ph > W - PADR + 1 ? 'none' : ''
      const xp = x(SC.peak.h + BIN / 2)
      els.peak.style.display = NOW >= SC.peak.h + BIN && xp > PADL && xp < W - PADR ? '' : 'none'
    }
    const key = T >= N ? Infinity : Math.floor(T * 12) // figures move every five minutes
    if (key === shown) return
    shown = key
    // the figures cover what the view covers: the last 24 hours, this fleet, or everything so far
    const f = follow ? frame(T) : { from: Math.max(0, V0), name: null },
      from = Math.min(f.from, T),
      of = f.name ? `, ${f.name}` : follow ? ' so far' : ', on screen'
    const all = spent(CUM, from, T),
      by = ROWS.map((r) => spent(r.cum, from, T)),
      top = by.indexOf(Math.max(...by))
    ROWS.forEach((r, i) => {
      els.tot[i].textContent = all
        ? `${near(r.gcum, from, T)}${usd(by[i])} · ${Math.round((by[i] / all) * 100)}%`
        : usd(0)
    })
    let peak = null
    for (let h = Math.floor(from); h < T; h++)
      for (const r of ROWS) {
        const v = spent(r.cum, Math.max(h, from), Math.min(h + 1, T))
        if (v > (peak?.v ?? 0)) peak = { v, r, h }
      }
    const $ = (v) => (v < 10 ? usd(v) : `$${Math.round(v).toLocaleString('en-US')}`),
      night = all ? Math.round((spent(NIGHT, from, T) / all) * 100) + '%' : '—' // $: in short, whole dollars
    pg.stats([
      // the ones that matter most first; the last of each: how it is said in a narrow title bar
      [`spent${of}`, near(GUESS, from, T) + usd(all), , , ['spent', near(GUESS, from, T) + $(all)]],
      [
        'costliest kind',
        all ? `${ROWS[top].name} · ${usd(by[top])}` : '—',
        all ? ROWS[top].c : undefined,
        ,
        ['most', all ? `${ROWS[top].name} ${$(by[top])}` : '—'],
      ],
      [
        'in the last hour',
        near(GUESS, T - 1, T) + usd(spent(CUM, T - 1, T)),
        ,
        ,
        ['last hour', near(GUESS, T - 1, T) + $(spent(CUM, T - 1, T))],
      ],
      [
        'costliest hour',
        peak ? `${usd(peak.v)} · ${peak.r.name} · ${clock(peak.h)}` : '—',
        peak?.r.c,
        ,
        ['peak', peak ? `${$(peak.v)} at ${clock(peak.h)}` : '—'],
      ],
      [
        'expected still to come',
        FC.end > T ? `${about(FC.total)} by ${clock(FC.end)}` : 'no fleet running',
        ,
        ,
        ['to come', FC.end > T ? about(FC.total) : '—'],
      ],
      [
        'fleet sessions',
        LIVE.filter((s) => s.a <= T && s.b > from).length,
        ,
        ,
        ['sessions', LIVE.filter((s) => s.a <= T && s.b > from).length],
      ],
      ['spent 00:00–06:00', night, , , ['night', night]],
    ])
  })
  mark()

  // More on record: the same picture with the new sums in it. Loaded again only for what the picture was laid out by —
  // a
  // kind of agent with no row yet, another day, or a fleet that has started, finished or moved a feature on a run.
  const shape = (d, f) =>
    JSON.stringify([
      [...new Set(d.cells.filter((_, k) => k % 4 === 1))].sort(),
      d.cells.at(-4) * d.step >= +dayN,
      f.sessions.length,
      f.sessions.at(-1)?.features.map((x) => [x.name, x.runs.length, !!x.open]),
    ])
  const SHAPE = shape(SPEND_IN, FLEET_IN)
  panel.data.on('project', async () => {
    const [d, f] = await Promise.all([panel.data.spend(), panel.data.fleet()])
    if (!d?.cells?.length || !f) return
    if (shape(d, f) !== SHAPE) return panel.restart('the picture is laid out by other work')
    if (JSON.stringify([d.cells, d.guess]) === JSON.stringify([DATA.cells, DATA.guess])) return
    Object.assign(DATA, d)
    tally()
    scales.clear()
    dirty = true
    shown = -1
  })
}
