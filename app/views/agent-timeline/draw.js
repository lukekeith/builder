// Agent timeline: every fleet run and every agent run as a plain rectangle on one time axis.
//
// It is made to say a lot in little height — a strip a few dozen pixels tall still works — over anything from a day
// to years:
//   · time runs left to right and ends at now, on the right; nothing is drawn after now
//   · a fleet run is one rectangle, from when the fleet started to when it stopped, in a band of its own above the
//     agent runs
//   · under it, every agent run (a session of yours, a headless run, an agent either sent out) is one rectangle
//   · rows are only there to keep things that ran at the same time apart. A run goes in the first row that is free,
//     so quiet stretches need one row and busy ones a few. The rows on screen share the height there is: with room
//     they are tall, without it they thin to hairlines; and when even that is not enough the runs that are left
//     share rows, drawn see-through so the overlap still shows. The view never asks for more height.
//   · the wheel zooms time around the pointer, a drag pans; the buttons jump to a day, a week … everything
//
// Colour is the project: every run of a project, fleet or agent, is that project's colour.
//
// On a grid it is also where a fleet run is chosen: a click on one takes the grid's clock into that run, and every
// view follows. The white line is the moment the grid is showing; the strip itself runs on to the grid's now.
//
// It is live: the records are read again when the monitor says they have changed (lib/api.js), and a run whose
// transcript was still being written when last read is drawn up to now. Fleet runs are those of every project
// with fleet records; agent runs go back only as far as the export reads, and a dashed line marks where they begin.
//
// Options: ?p=7d (1d 7d 1mo 3mo 1y all — those the records are long enough for) · ?show=both|fleets|agents · ?limit=30d
// (no further back than that) · ?align=bottom|top (bottom unless asked: the rows
// stand on the time axis and stack upward, the fleet band above them; top hangs them from the top edge instead)
import { timeMarks } from '../../ui/chart/axis.js'
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { C, INK, fade } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors, isWork } from '../../lib/projects.js'
import { KIND, LANE, card } from '../../lib/fleet.js'
import { clock, durationMinutes, monthDay } from '../../lib/text.js'
import { DAY, HOUR } from '../../schema/units.js'

export async function mount(panel) {
  const set = panel.options
  const WORK = await panel.data.work()
  if (!WORK) throw new Nothing('The monitor has no work on record yet.\nIs it running? npm run dev:all')
  const FLEETC = C.st.running
  const KINDS = [
    { id: 'session', name: 'your session', c: INK.text },
    { id: 'run', name: 'headless run', c: LANE.build },
    { id: 'audit', name: 'audit', c: KIND.audit },
    { id: 'implement', name: 'implement', c: KIND.implement },
    { id: 'review', name: 'review', c: KIND['task-review'] },
    { id: 'fix', name: 'fix round', c: KIND.fix },
    { id: 'walk', name: 'walk', c: KIND.walk },
    { id: 'other', name: 'other agent', c: INK.grey54 },
  ]
  // One colour per project, and everything of that project wears it — its agent runs and its fleet runs alike
  // (lib/projects.js, which every view reads its project colours from).
  // the rows the runs were given (see rows, below): worked out again whenever the records change
  const packs = new Map()
  let PROJECTS = [],
    IDS = [],
    AGENTS = [],
    FLEETS = [],
    PCOLOR = [],
    calls = [],
    rank = [],
    exported = ''
  let FIRST = Infinity // when the oldest run on record began
  // how far back the agent runs go: the export reads so many days of transcripts, and Claude keeps them only so long
  let SINCE = 0
  /** take an export: the view's records are these from now on */
  function take(w) {
    exported = w.exported
    PROJECTS = w.projects ?? []
    IDS = w.ids ?? []
    const at0 = Date.parse(w.exported)
    AGENTS = (w.units ?? [])
      .filter(isWork) // a transcript opened and left is not work
      .map((u) => ({
        a: u.a,
        b: Math.max(u.b, u.a + 30000),
        p: u.p,
        what: u.what,
        feature: u.feature,
        model: u.model,
        n: u.n,
        k: u.k,
        kind: u.k === 'agent' ? (KINDS.some((k) => k.id === u.role) ? u.role : 'other') : u.k,
        open: at0 - u.b < 180000,
      }))
      .sort((x, y) => x.a - y.a) // open: its transcript was still being written when this was read
    FLEETS = (w.fleets ?? [])
      .map((f) => ({ a: f.a, b: f.b, fleet: true, p: f.p, id: f.id, feats: f.feats }))
      .sort((x, y) => x.a - y.a)
    ;({ color: PCOLOR, calls, rank } = projectColors(w))
    FIRST = Math.min(AGENTS[0]?.a ?? Infinity, FLEETS[0]?.a ?? Infinity, at0)
    SINCE = at0 - (w.days ?? 0) * DAY
    packs.clear()
  }
  take(WORK)

  // On a grid, now is the grid's live edge — not the moment its scrubber is at, which is drawn as a line of its own:
  // the strip is where you choose a moment from, so it does not lose what lies after the one you chose.
  const now = () => (panel.clock.shared ? panel.clock.live() : Date.now())

  const pg = page(panel, {
    source:
      'every Claude transcript under ~/.claude/projects (times and tool-call counts only) · .builder/fleet/archive.jsonl and fleet.json of every project that has them',
    real: `real records · this machine · agent runs: the last ${WORK.days} days · fleet runs: all there are`,
    encoding:
      'time runs left to right and ends at now · upper band: one rectangle per fleet run (a stretch of headless fleet work with no gap over 20 minutes) · under it: one rectangle per agent run · colour = the project · rows only keep apart what ran at the same time, and share whatever height there is · wheel zooms, drag pans',
    time: { end: 1, rate: 0, ms: () => 0 },
    legend: [],
  })
  pg.chart.style.position = 'relative'

  // ── what is on show ───────────────────────────────────────────────────────────────────────────────────────────────
  // only the stretches there are records to fill: a year is not offered over two months of records
  // ?limit=30d: no further back than that — the strip shows the last 30 days and nothing before them, whatever is on
  // record
  let LIMIT = set.limit
  const low = () => (LIMIT ? Math.max(FIRST, now() - LIMIT) : FIRST) // the earliest moment there is to show
  const spansOf = () =>
    /** @type {[string, number][]} */ ([
      ['1d', DAY],
      ['7d', 7 * DAY],
      ['1mo', 30 * DAY],
      ['3mo', 91 * DAY],
      ['1y', 365 * DAY],
      ['all', 0],
    ]).filter(([, ms]) => ms < Math.min(Date.now() - FIRST, LIMIT || Infinity))
  let SPANS = spansOf()
  const allSpan = () => (LIMIT ? Math.max(DAY, Math.min(LIMIT, now() - FIRST)) : Math.max(DAY, (now() - FIRST) * 1.02))
  let SPAN = 0,
    END = null // SPAN: ms of time across the chart · END: the moment at its right edge, or null while that is now
  let SHOW = set.show
  let ALIGN = set.align // where the rows sit when they do not need all the height
  const known = (p) => (SPANS.some(([id]) => id === p) ? p : 'all')
  let PICKED = known(set.p) // the stretch that was picked; '' once it has been moved or zoomed by hand
  const setSpan = (id) => {
    const ms = SPANS.find(([k]) => k === id)[1]
    SPAN = ms || allSpan()
    END = null
  }
  const spanNames = () => SPANS.map(([id]) => [id, id.replace(/(\d+)/, '$1 ')])
  const spans = pg.choice({
    title: 'how much time is on show',
    options: spanNames(),
    value: PICKED,
    pick(id) {
      setSpan(id)
      PICKED = id
      spans.set({ value: id })
    },
  })
  const shows = pg.choice({
    title: 'what is drawn',
    options: [['both'], ['fleets'], ['agents']],
    value: SHOW,
    pick(v) {
      SHOW = v
      shows.set({ value: v })
    },
  })
  function legend() {
    const live = rank.filter((i) => calls[i] > 0),
      items = live
        .slice(0, 8)
        .map((i) => ({ c: PCOLOR[i], label: PROJECTS[i] }))
        .concat(live.length > 8 ? [{ c: INK.grey54, label: `${live.length - 8} more, each its own colour` }] : [])
    pg.legend(items.map((i) => ({ ...i, shape: 'bar' })))
  }
  // To the fleet run before, to the one after, and to now — the master timeline's kind of button. On a grid they move
  // the grid's clock, and every view with it; on a page of its own there is no such clock, and they move what is on
  // show.
  const ICON = {
    prev: 'M11 6v12l-8-6zM21 6v12l-8-6z',
    next: 'M3 6v12l8-6zM13 6v12l8-6z',
    now: 'M4 6v12l11-6zM17 6h3v12h-3z',
  }
  const acts = pg.actions(
    [
      ['prev', 'the fleet run before'],
      ['next', 'the fleet run after'],
      ['now', 'to now'],
    ].map(([id, title]) => ({
      title,
      icon: `<svg viewBox="0 0 24 24"><path d="${ICON[id]}"/></svg>`,
      run: () => step(id),
    })),
  )
  pg.put(spans, shows, acts)
  setSpan(PICKED)
  legend()
  panel.changes((to, was) => {
    const limited = to.limit !== LIMIT
    LIMIT = to.limit
    SPANS = spansOf()
    if (limited || to.p !== was.p || (PICKED && PICKED !== known(to.p))) {
      PICKED = known(to.p)
      setSpan(PICKED)
    }
    SHOW = to.show
    ALIGN = to.align
    spans.set({ options: spanNames(), value: PICKED })
    shows.set({ value: SHOW })
  })
  const colorOf = (u) => PCOLOR[u.p] ?? FLEETC

  // ── rows ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  // A run takes the first row that is free when it starts. Up to `cap` rows; past that it shares the row that frees
  // soonest. Packed once per cap, over all of time, so a run keeps its row while the view pans and zooms.
  function pack(list, cap, key) {
    const k = key + cap
    if (packs.has(k)) return packs.get(k)
    const ends = [],
      row = new Uint16Array(list.length)
    list.forEach((u, i) => {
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
    packs.set(k, row)
    return row
  }

  // ── drawing ───────────────────────────────────────────────────────────────────────────────────────────────────────
  let W = 0,
    H = 0,
    hover = null,
    HIT = [] // HIT: what was drawn last frame, for the pointer: [x0, x1, y0, y1, unit]
  const AXIS = 15,
    MINROW = 3,
    MAXROW = 14
  const { el: cv, g: ctx } = canvas(pg.chart, {
    look: 'over',
    cap: Infinity,
    observe: panel.observe,
    onSize(w, h) {
      W = w
      H = h
    },
  })
  const ROWH = { fleet: 0, agent: 0 } // the row heights on screen, eased so they do not jump as the view moves
  function draw() {
    settle()
    const LOW = LIMIT ? low() : -Infinity
    // work that was still going when last read is taken to be going still
    for (const u of AGENTS) if (u.open && u.b <= Date.now()) u.b = Date.now() + 1000
    const T = now(),
      t1 = END ?? T,
      t0 = t1 - SPAN, // END may lie past now: a zoom keeps the pointer's moment still, whatever that does to the edges
      x = (ms) => ((ms - t0) / SPAN) * W
    ctx.clearRect(0, 0, W, H)
    HIT = []
    const body = Math.max(MINROW, H - AXIS - 2),
      both = SHOW === 'both' && FLEETS.length && AGENTS.length
    // the hours, days, months
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif'
    ctx.textBaseline = 'alphabetic'
    for (const [t, name, major] of timeMarks(t0, t1, W)) {
      const px = Math.round(x(t)) + 0.5
      ctx.strokeStyle = fade(INK.text, major ? 0.16 : 0.07)
      ctx.beginPath()
      ctx.moveTo(px, 0)
      ctx.lineTo(px, H - AXIS + 3)
      ctx.stroke()
      if (px + 4 + ctx.measureText(name).width < W) {
        ctx.fillStyle = major ? INK.grey81 : INK.dim
        ctx.fillText(name, px + 4, H - 3)
      }
    }
    ctx.strokeStyle = fade(INK.text, 0.14)
    ctx.beginPath()
    ctx.moveTo(0, H - AXIS + 0.5)
    ctx.lineTo(W, H - AXIS + 0.5)
    ctx.stroke()
    // one band of rows: as many rows as its runs on screen use, sharing the height it was given
    // (at is its top edge — or, aligned bottom, its bottom edge, the rows stacking upward from there)
    const up = ALIGN === 'bottom'
    const band = (list, key, at, room, name) => {
      const cap = Math.max(1, Math.floor(room / MINROW)),
        row = pack(list, cap, key)
      let used = 0,
        i0 = 0
      // nothing here runs for more than weeks
      while (i0 < list.length && list[i0].b < t0 && list[i0].a < t0 - 40 * DAY) i0++
      for (let i = i0; i < list.length && list[i].a < t1; i++) if (list[i].b > t0) used = Math.max(used, row[i] + 1)
      const want = Math.min(MAXROW, room / Math.max(1, used))
      ROWH[name] = ROWH[name] ? ROWH[name] + (want - ROWH[name]) * 0.25 : want
      const rh = ROWH[name],
        gap = rh >= 5 ? 1 : 0,
        crowded = used >= cap
      for (let i = i0; i < list.length && list[i].a < t1; i++) {
        const u = list[i]
        if (u.b <= t0 || u.a >= T || u.b < LOW) continue
        const xa = Math.max(-2, x(u.a)),
          xb = Math.min(W + 2, x(Math.min(u.b, T))),
          w = Math.max(1, xb - xa),
          y = up ? at - (row[i] + 1) * rh : at + row[i] * rh
        if (up ? y < at - room - 0.5 : y + rh > at + room + 0.5) continue
        ctx.globalAlpha = hover === u ? 1 : crowded ? 0.6 : u.fleet ? 0.9 : 0.85
        ctx.fillStyle = hover === u ? INK.bright : colorOf(u)
        ctx.fillRect(xa, y, w, Math.max(1, rh - gap)) // the run under the pointer is white; the rest stay as they are
        HIT.push(xa - 1, xa + w + 1, y, y + rh, u)
      }
      ctx.globalAlpha = 1
      return used * rh
    }
    const fleets = SHOW !== 'agents' && FLEETS.length,
      agents = SHOW !== 'fleets' && AGENTS.length,
      froom = both ? Math.max(MINROW, Math.min(MAXROW * 2, body * 0.22)) : body
    if (up) {
      // from the axis up: the agent runs stand on it, the fleet band sits on top of them
      let y = 1 + body
      if (agents) y -= band(AGENTS, 'a', y, both ? body - froom - 3 : body, 'agent') + (both ? 3 : 0)
      if (fleets) band(FLEETS, 'f', y, froom, 'fleet')
    } else {
      let y = 1
      if (fleets) y += band(FLEETS, 'f', y, froom, 'fleet') + (both ? 3 : 0)
      if (agents) band(AGENTS, 'a', y, body - (y - 1), 'agent')
    }
    // before this the transcripts are gone: the fleet runs out there had agents too, they are just not on record
    if (agents && SINCE > t0 && SINCE < t1) {
      const px = Math.round(x(SINCE)) + 0.5,
        name = 'no agent runs on record before this'
      ctx.fillStyle = fade(INK.text, 0.04)
      ctx.fillRect(0, 0, px, H - AXIS)
      ctx.strokeStyle = fade(INK.text, 0.3)
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(px, 0)
      ctx.lineTo(px, H - AXIS)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = INK.dim
      if (px - 6 - ctx.measureText(name).width > 0) {
        ctx.textAlign = 'right'
        ctx.fillText(name, px - 6, H - AXIS - 5)
        ctx.textAlign = 'left'
      }
    }
    if (panel.clock.shared) {
      // the stretch the master timeline shows, as on a longer one — here only to be seen: it is moved there, not here
      const wb = Math.min(panel.clock.live(), panel.timelines.viewEnd ?? Infinity),
        wa = wb - (panel.timelines.viewSpan ?? 12 * HOUR)
      const xa = x(wa),
        ww = Math.max(3, x(wb) - xa),
        wx = Math.min(xa, x(wb) - ww)
      if (wx < W && wx + ww > 0) {
        ctx.fillStyle = fade(INK.text, 0.18)
        ctx.fillRect(wx, 0, ww, H - AXIS) // filled and see-through, with no outline: a mark, not a handle
      }
    }
    if (panel.clock.shared) {
      // the playhead: the moment the grid is showing, with a head to take hold of
      const px = Math.min(W - 1, Math.round(x(panel.clock.now())))
      if (px >= 0 && px <= W) {
        ctx.fillStyle = INK.text
        ctx.fillRect(px - 1, 0, 2, H - AXIS + 3)
        ctx.beginPath()
        ctx.moveTo(px - 5, 0)
        ctx.lineTo(px + 5, 0)
        ctx.lineTo(px + 5, 4)
        ctx.lineTo(px, 9)
        ctx.lineTo(px - 5, 4)
        ctx.closePath()
        ctx.fill()
      }
    }
    const ar = around()
    acts.off(!ar.prev, !ar.next, atNow())
    if (LIMIT && LOW > t0) {
      const px = Math.round(x(LOW))
      ctx.fillStyle = fade(INK.bg, 0.55)
      ctx.fillRect(0, 0, px, H - AXIS)
    } // pulled past the far end: nothing there
    if (T > t1) {
      ctx.fillStyle = INK.dim
      ctx.textAlign = 'right'
      ctx.fillText('now →', W - 4, 10)
      ctx.textAlign = 'left'
    } // now is off to the right
    else if (END != null) {
      // now is on screen with room after it: a line where time stops, and nothing beyond
      const px = Math.round(x(T)) + 0.5
      ctx.fillStyle = fade(INK.bg, 0.55)
      ctx.fillRect(px, 0, W - px, H - AXIS)
      ctx.strokeStyle = fade(INK.text, 0.6)
      ctx.beginPath()
      ctx.moveTo(px, 0)
      ctx.lineTo(px, H - AXIS + 3)
      ctx.stroke()
      if (px + 26 < W) {
        ctx.fillStyle = INK.text
        ctx.fillText('now', px + 4, 10)
      }
    }
    // what is on show, in words
    const seenF = FLEETS.filter((u) => u.b > t0 && u.a < t1).length,
      seenA = AGENTS.filter((u) => u.b > t0 && u.a < t1)
    const going = AGENTS.filter((u) => u.a <= T && u.b > T).length
    pg.stats([
      ['on show', `${monthDay(t0)} → ${END == null ? 'now' : monthDay(Math.min(t1, T))} · ${durationMinutes(SPAN)}`],
      ...(SHOW === 'agents' ? [] : [['fleet runs', seenF]]),
      ...(SHOW === 'fleets'
        ? []
        : [
            ['agent runs', seenA.length],
            ['running now', going || 'none', going ? C.st.running : undefined],
          ]),
    ]) // only what is drawn is counted
  }

  // ── pointer ───────────────────────────────────────────────────────────────────────────────────────────────────────
  pg.tip = (e) => {
    hover = null
    if (!e) return null
    const { x: px, y: py } = panel.point(e, cv)
    for (let i = HIT.length - 5; i >= 0; i -= 5)
      if (px >= HIT[i] && px <= HIT[i + 1] && py >= HIT[i + 2] && py < HIT[i + 3]) {
        hover = HIT[i + 4]
        break
      }
    const u = hover,
      end = u && Math.min(u.b, now())
    pg.chart.style.cursor = scrub || onHead() ? 'ew-resize' : u?.fleet && panel.clock.shared ? 'pointer' : ''
    if (!u) return null
    if (u.fleet)
      return card(
        PROJECTS[u.p] ?? 'Fleet run',
        `fleet run · ${u.feats.length} feature${u.feats.length === 1 ? '' : 's'}`,
        [
          [
            'when',
            `${monthDay(u.a)} · ${clock(u.a)} → ${monthDay(end) === monthDay(u.a) ? '' : monthDay(end) + ' · '}${clock(end)}`,
          ],
          ['ran', durationMinutes(end - u.a)],
          ['features', u.feats.slice(0, 6).join(', ') + (u.feats.length > 6 ? ` +${u.feats.length - 6}` : '')],
        ],
        !panel.clock.shared ? '' : 'Click: every view goes to this run.',
      )
    const kind = KINDS.find((k) => k.id === u.kind).name
    return card(
      PROJECTS[u.p] ?? '',
      u.k === 'agent' ? (kind === 'other agent' ? 'agent' : kind + ' agent') : kind,
      [
        ['what', u.what],
        ['feature', u.feature],
        ['when', `${monthDay(u.a)} · ${clock(u.a)} → ${clock(end)}`],
        ['ran', durationMinutes(end - u.a)],
        ['model', u.model],
        ['tool calls', u.n],
      ],
      u.open && u.b > now() ? 'Still working at this moment.' : '',
    )
  }
  const MAXSPAN = () => (LIMIT ? allSpan() : Math.max(allSpan(), 5 * 365 * DAY))
  // The ends. The strip can be pulled past either of them — it gives, less the further it is pulled — and let go, it
  // springs back: to the earliest there is on the left, to now on the right.
  const ends = () => {
    const h = now()
    return [Math.min(h, LIMIT ? low() + SPAN : FIRST + SPAN * 0.1), h]
  }
  const GIVE = 0.35 // how much of a pull past an end the strip follows
  const rubber = (e) => {
    const [l, h] = ends()
    return e < l ? l - (l - e) * GIVE : e > h ? h + (e - h) * GIVE : e
  }
  let held = false,
    wheeled = 0,
    // held: a drag is on · wheeled: when the wheel last turned · loose: left where a zoom put it (no limit)
    loose = false
  let settled = 0
  function settle() {
    const t = performance.now(),
      dt = Math.min(100, t - settled)
    settled = t
    if (END == null || held || loose || t - wheeled < 140) return
    const [l, h] = ends(),
      to = END < l ? l : END >= h - SPAN * 0.002 ? h : null
    if (to == null) return
    // the same spring whatever the frame rate: about a third of a second
    END += (to - END) * (1 - Math.pow(0.8, dt / 16.7))
    if (Math.abs(END - to) < SPAN * 0.0008) END = to === h ? null : to
  }
  // A click on a fleet run (a press let go where it was made) takes the grid's clock into that run: to its middle,
  // where there is something built and something still to come, with the timelines' window brought round it. Every
  // view on the grid follows the clock, so the fleet run view and the equalizer load that run.
  /**
   * bring a moment onto the strip: left alone if it is on show already, else brought to the middle — and now is the
   * right edge
   */
  function show(m) {
    const t1 = END ?? now()
    if (m >= now() - 1500) END = null
    else if (m < t1 - SPAN * 0.97 || m > t1 - SPAN * 0.03) {
      END = m + SPAN / 2
      if (END >= now()) END = null
    }
  }
  // The strip follows the grid's clock. Whenever the clock is put somewhere — the master timeline's scrubber dragged,
  // its live button pressed, a skip — the strip brings that moment on show, wherever it had been panned to; live is
  // its right edge again. (Not while its own playhead is held: then it is the strip that is moving the clock.)
  if (panel.clock.shared)
    panel.react(
      () => [panel.clock.anchor, panel.clock.setAt],
      () => {
        if (!scrub) show(panel.clock.now())
      },
    )
  const mid = (u) => u.a + (Math.min(u.b, now()) - u.a) / 2 // of what there is of it so far, for a run still going
  // a moment is put in the middle of the timelines' window
  const half = () => (panel.timelines.viewSpan ?? 12 * HOUR) / 2
  function goTo(u) {
    const m = mid(u),
      end = Math.min(u.b + HOUR / 2, m + half())
    show(m)
    if (!panel.clock.shared) return
    panel.timelines.look(end >= panel.clock.live() - 60000 ? null : end)
    panel.clock.seek(m)
    if (u.fleet && IDS[u.p])
      panel.selection.set({
        project: IDS[u.p],
        fleetRun: u.id ?? null,
        ...(u.id ? { run: { kind: 'fleet', id: u.id }, took: panel.clock.live() - panel.clock.now() > 1500 } : null),
      }) // and the views of one project's fleet load that project
  }
  // Before and after are told by the middle of a run, which is where a run is gone to — so from inside one, "before"
  // is the run before it, not its own start.
  // the moment the buttons step from
  const here = () => (panel.clock.shared ? panel.clock.now() : (END ?? now()) - SPAN / 2)
  const around = () => {
    const t = here(),
      runs = FLEETS.filter((u) => u.a < now() && mid(u) >= low())
    return {
      prev: runs.filter((u) => mid(u) < t - 1000).sort((p, n) => mid(n) - mid(p))[0],
      next: runs.filter((u) => mid(u) > t + 1000).sort((p, n) => mid(p) - mid(n))[0],
    }
  }
  const atNow = () => (panel.clock.shared ? panel.clock.live() - panel.clock.now() < 1500 : true) && END == null
  function step(a) {
    if (a === 'now') {
      END = null
      if (panel.clock.shared) {
        panel.timelines.look(null)
        panel.clock.seek(Infinity)
        panel.clock.play()
      }
      return
    }
    const u = around()[a]
    if (u) goTo(u)
  }
  // The playhead is the grid's scrubber too: taken hold of, it drags the clock (held still while it is dragged, as on
  // the master timeline), and let go at the right edge it is back at now.
  let from = null,
    pressed = null,
    moved = false,
    PX = -1,
    scrub = null // PX: where the pointer is · scrub: { x, resume } while the playhead is held
  const headX = () => ((panel.clock.now() - ((END ?? now()) - SPAN)) / SPAN) * W
  const onHead = () => panel.clock.shared && PX >= 0 && Math.abs(PX - headX()) <= 6
  cv.addEventListener('pointermove', (e) => {
    PX = panel.point(e, cv).x
  })
  cv.addEventListener('pointerleave', () => {
    PX = -1
  })
  pg.grab = () => {
    from = END ?? now()
    pressed = hover
    moved = false
    held = true
    if (onHead()) {
      scrub = { x: PX, resume: panel.clock.playing }
      panel.clock.pause()
    }
  }
  pg.drop = () => {
    held = false
    if (scrub) {
      if (panel.clock.live() - panel.clock.now() < 1500) {
        panel.clock.seek(Infinity)
        panel.clock.play()
      } else if (scrub.resume) panel.clock.play()
      scrub = null
    } else if (!moved && pressed?.fleet && panel.clock.shared) goTo(pressed)
    pressed = null
  }
  pg.drag = (dx) => {
    // a drag pans, and stops at the ends of what there is; let go at now and it follows now again
    if (scrub) {
      // the timelines' window comes along, so the moment is on them too
      const t1 = END ?? now(),
        t = Math.min(panel.clock.live(), t1 - SPAN + (Math.max(0, Math.min(W, scrub.x + dx)) / W) * SPAN)
      panel.timelines.look(t + half() >= panel.clock.live() - 60000 ? null : t + half())
      return panel.clock.seek(t)
    }
    if (Math.abs(dx) < 4 && !moved) return
    moved = true
    END = rubber(from - (dx / W) * SPAN)
    loose = false
    spans.set({ value: (PICKED = '') })
  }
  // The wheel turned sideways (two fingers across a trackpad) pans, and gives at the ends as a drag does — each turn
  // moves it less the further past an end it is, and when the wheel rests it springs back.
  // Turned up or down it zooms about the pointer: the moment under it stays under it. Without a limit that may push an
  // edge past the first run or past now, and nothing is pulled back into place — that is what made the strip slide.
  // With a limit (?limit=) the limit holds: the strip is kept inside it as it zooms.
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const [l, h] = ends(),
          at = END ?? h,
          over = at < l ? l - at : at > h ? at - h : 0,
          out = (at <= l && e.deltaX < 0) || (at >= h && e.deltaX > 0)
        END = at + (e.deltaX / W) * SPAN * (out ? GIVE * Math.max(0, 1 - over / (SPAN * 0.12)) : 1)
        wheeled = performance.now()
        loose = false
        spans.set({ value: (PICKED = '') })
        return
      }
      const f = Math.max(0, Math.min(1, panel.point(e, cv).x / Math.max(1, W))),
        under = (END ?? now()) - (1 - f) * SPAN
      SPAN = Math.max(HOUR, Math.min(MAXSPAN(), SPAN * Math.exp((e.deltaMode ? e.deltaY * 16 : e.deltaY) * 0.0016)))
      END = under + (1 - f) * SPAN
      if (LIMIT) {
        const [l, h] = ends()
        END = Math.max(l, Math.min(h, END))
        if (END >= h) END = null
      } else loose = true
      spans.set({ value: (PICKED = '') })
    },
    { passive: false },
  )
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
  // the first answer is whatever was on disk; asking sets the server reading, so the second, a few seconds on, is
  // current
  panel.data.on('work', refresh)
  pg.onFrame(() => {
    draw()
    pg.retip()
  })
}
