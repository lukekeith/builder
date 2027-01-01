// One session — or one agent run, the headless runs that built a feature laid end to end — on an even timescale, as
// Fleet run (fleet-run.js) draws a fleet. From the monitor: the feed `session`.
//
//   · the agents it sent out: each a bar from when it was sent to when it came back
//   · what it did itself, a row for each kind of work (lib/stages.js), the steps close together as one bar — finer the
//     further in — with every step a tick under it
//   · what it committed: commits close together as one bar, each a column in it as high as the lines it changed
// A faint line down through them marks each new request; its words are in the card of whatever is hovered.
// Each row is a fixed share of the height (ROWS), there whether or not anything is on it: nothing moves up or down as
// the window is zoomed, moved or resized, or another session is picked.
//   · the session's line along the bottom: solid while it worked, thin while it sat idle
// Nothing is planned ahead in a session, so nothing is drawn right of the present: a session still going ends at an
// open edge. Flat SVG that fills its container; the wheel zooms time, a drag pans it.
// Which one: ?ids=<agent id>[,…] (and ?at=<epoch ms>, the moment to open on); on a dashboard, the one picked in the
// work list (panel.context.run); else the newest.
import { INK } from '../../lib/palette.js'
import { page } from '../../lib/flat.js'
import { Nothing } from '../../lib/panel.js'
import { KIND, card } from '../../lib/fleet.js'
import { isRunning, mark } from '../../lib/running.js'
import { lanes, fold } from '../../lib/lanes.js'
import { ACTS, actOf, groups, named } from '../../lib/stages.js'
import { esc, clock as hhmm, durationDays, monthDay } from '../../lib/text.js'

export async function mount(panel) {
  const U = panel.uid(''),
    set = panel.options
  const ROLE = {
      audit: KIND.audit,
      implement: KIND.implement,
      review: KIND['task-review'],
      fix: KIND.fix,
      walk: KIND.walk,
    },
    GREY = INK.grey76,
    GREEN = INK.green
  const SIT = 20 // minutes: stretches of work closer together than this are one sitting

  const picked = () => {
    const r = panel.context.run
    return r && r.kind !== 'fleet' && r.ids?.length ? r.ids : null
  }
  let ids = set.ids ?? picked()
  if (!ids?.length) {
    const w = await panel.data.work(),
      want = set.kind,
      last = (w?.units ?? [])
        .filter((u) => u.k === want && u.id && (want === 'session' || !u.feature))
        .sort((x, y) => y.b - x.b)[0]
    ids = last ? [last.id] : null
  } // ?kind=run: the newest agent run instead (the Run view's switch, on a page of its own)
  if (!ids?.length) throw new Nothing('No session on record yet — or the monitor is not running (npm run dev:all).')
  // on a dashboard, another session or agent run picked in the work list is loaded in this one's place
  if (panel.clock.shared && !set.ids) {
    const was = ids.join()
    panel.react(
      () => picked()?.join() ?? was,
      (now) => {
        if (now !== was) {
          panel.loading.start()
          panel.restart('another one is picked')
        }
      },
    )
  }
  const load = () => panel.data.read('session', { ids }) // from the page's records (lib/api.js), as every view's are
  // OPEN: the sessions open now, and which are at work (null: not known), told as it changes
  let OPEN = null
  const told = panel.data.watch('sessions', (d) => {
    OPEN = d
  })
  let [D] = await Promise.all([load(), told.first])
  if (!D) throw new Nothing('That session is no longer on record.')

  // ── what is drawn, worked out from the record (again each time the record changes) ──
  let PLAN = null // the lanes everything is on, worked out for one scale (plan)
  let A, STRETCH, SITS, ASKS, WORK, COMMITS, AGENTS, SPEND, COST, WORKED
  const MIN = (ms) => (ms - A) / 60000
  function derive() {
    A = D.a
    STRETCH = D.parts
      .flatMap((p) => p.stretches)
      .filter((s) => s.b >= s.a)
      .sort((x, y) => x.a - y.a)
    SITS = []
    for (const s of STRETCH) {
      const last = SITS.at(-1)
      if (last && s.a - last.b < SIT) last.b = Math.max(last.b, s.b)
      else SITS.push({ a: s.a, b: s.b })
    }
    WORKED = SITS.reduce((n, s) => n + (s.b - s.a), 0)
    ASKS = D.asks ?? []
    const all = (D.did ?? []).map(([a, b, kind, text, how, files = [], size]) => ({
      a,
      b,
      kind,
      text,
      how,
      files,
      size,
    }))
    COMMITS = all.filter((d) => d.kind === 'commit')
    WORK = all
      .filter((d) => d.kind !== 'commit' && d.kind !== 'think' && d.kind !== 'agent')
      .map((d) => ({ ...d, act: actOf(d) }))
    PLAN = null
    AGENTS = D.agents.map((a) => ({ ...a, b: Math.max(a.b, a.a + 0.2), text: a.what || 'An agent' }))
    SPEND = []
    COST = 0
    for (let k = 0; k < D.spend.length; k += 2) {
      COST += D.spend[k + 1]
      SPEND.push([D.spend[k], COST])
    }
  }
  derive()
  // is it still at work: by Claude Code's own status, else by how long it has been quiet (lib/running.js)
  let GOING = false
  function going() {
    return GOING
  }
  const tell = () => {
    const it = {
      k: D.kind,
      b: Math.max(...D.parts.map((p) => A + p.b * 60000)),
      till: Math.max(0, ...D.agents.map((a) => A + a.b * 60000)),
      now: D.parts.at(-1).id,
    }
    mark([it], OPEN)
    GOING = isRunning(it, Date.now())
  }
  tell()
  /** how far the record runs, in minutes: to the present while it is going, else to its last work */
  const edge = () => (going() ? Math.max(MIN(D.b), MIN(panel.clock.live())) : MIN(D.b))
  const END = () => Math.max(edge(), 1)

  const at = (m) => new Date(A + m * 60000)
  const clock = (m) => hhmm(at(m))
  const date = (m) => monthDay(at(m))
  const usd = (n) => '$' + (n >= 100 ? n.toFixed(0) : n.toFixed(2))
  const KINDNAME = { session: 'session', run: 'agent run', agent: 'agent' }
  const NAME =
    D.kind === 'run'
      ? D.feature
        ? D.feature.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
        : 'Agent run'
      : (D.title ?? 'Session')

  const pg = page(panel, {
    source: 'Claude transcripts (stretches of work, tool calls, agents sent out)',
    real: `real records · ${D.project}`,
    encoding:
      'scroll zooms time · drag pans · top = the agents it sent out · then its work, a row for each kind · then its commits, higher = more lines changed · a line down = a new request',
    time: {
      start: END(),
      end: END() + 1440,
      rate: 1 / 60,
      speeds: [1, 60, 600],
      speed: 1,
      ms: (ms) => Math.max(0, MIN(ms)),
      label: (m) => `${date(m)} · ${clock(m)} · ${durationDays(Math.max(0, m))} in`,
    },
    legend: [
      ...Object.values(ACTS).map(([, c, label]) => ({ c, label, shape: 'bar' })),
      { c: GREY, label: 'an agent it sent out', shape: 'bar' },
      { c: GREEN, label: 'a commit', shape: 'bar' },
    ],
  })

  // ── the window of time on screen ──
  const PADL = 54,
    PADR = 10,
    AXIS = 22,
    TOP = 10
  let W = 0,
    H = 0,
    V0 = 0,
    SPAN = 60,
    PX = 1,
    dirty = true,
    held = false,
    held0 = 0,
    touched = -1e9 // touched: when the window was last moved by hand (never yet)
  // The window never shows more than the session: its start and the end of its record sit a few pixels in from the
  // edges (EDGEPX) when it is zoomed all the way out — on the right far enough (afterPx) for the words of what is being
  // done now, which run on past the present — and no window reaches further than that. A drag past either end stretches
  // and springs back; a zoom keeps the moment under the pointer where it is, as far as those ends allow.
  const EDGEPX = 18,
    plotW = () => Math.max(60, (pg.chart.clientWidth || W || 800) - PADL - PADR),
    afterPx = () => Math.max(EDGEPX, Math.min(210, plotW() * 0.25))
  // the longest stretch of time a window may show: all of it, and the margins
  const most = () => END() / (1 - (EDGEPX + afterPx()) / plotW())
  const bounds = (span = SPAN) => {
    const pad = (EDGEPX * span) / plotW()
    return [-pad, Math.max(-pad, END() + (afterPx() * span) / plotW() - span)]
  }
  const rub = (d, dim) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / dim + 1)) * dim
  const stretch = (v, lo, hi, dim, k = 1) =>
    v < lo ? lo + rub((v - lo) * k, dim) / k : v > hi ? hi + rub((v - hi) * k, dim) / k : v // k: pixels per minute
  const look = (v0, span = SPAN, free = false) => {
    SPAN = Math.max(Math.min(span, most()), Math.min(most(), 2))
    const [lo, hi] = bounds()
    V0 = free ? v0 : Math.max(lo, Math.min(hi, v0))
    dirty = true
  }
  /** the sitting a moment falls in — or the last one before it */
  const sitting = (m) => SITS.find((s) => m >= s.a - 1 && m <= s.b + 1) ?? SITS.findLast((s) => s.a <= m) ?? SITS[0]
  /** show one sitting whole, its ends the same few pixels in (up to the present, when it is the one going) */
  const fit = (m) => {
    const s = sitting(m)
    if (!s) return look(0, most())
    const b = going() && s === SITS.at(-1) ? edge() : s.b,
      span = Math.max(b - s.a, 4) / (1 - (EDGEPX + afterPx()) / plotW())
    look(s.a - (EDGEPX * span) / plotW(), span)
  }
  const OPENED = set.at ? MIN(set.at) : panel.clock.shared ? MIN(panel.clock.now()) : edge()
  fit(OPENED) // ?at=<ms>: open on the sitting round that moment

  pg.chart.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      touched = performance.now()
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        loose = false
        look(V0 + e.deltaX / PX)
        return left()
      }
      // the scale is worked out from the window as it is this instant (PX is refreshed once a frame; several wheel
      // steps can land in one)
      const px = panel.point(e, pg.chart).x,
        f = (px - PADL) / plotW(),
        m = V0 + f * SPAN
      const span = Math.max(
        Math.min(SPAN * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), most()),
        Math.min(most(), 2),
      )
      // The zoom is about the pointer and nothing else: the moment under it stays under it, even when that leaves an
      // end of the session short of the chart's edge. Nothing pulls the window back afterwards (loose) — a pan does, by
      // hand.
      look(m - f * span, span, true)
      const [lo, hi] = bounds()
      loose = V0 < lo - 1e-9 || V0 > hi + 1e-9
      left()
    },
    { passive: false },
  )
  // moved back by hand so that the present is off the right of the window: it is not followed until it is in sight
  // again
  let away = false
  const left = () => {
    away = edge() > V0 + SPAN + 1 / PX
  }
  let loose = false // a zoom left the window past an end of the session, where it stays until it is moved by hand
  let playX = -99
  // the line of the moment on show, to take by hand
  pg.play = { x: () => playX, at: (px) => V0 + (px - PADL) / PX, ms: (m) => A + m * 60000 }
  pg.grab = () => {
    held = true
    held0 = V0
  }
  pg.drop = () => (held = false) // stretched past an end, it springs back in the frame loop
  pg.drag = (dx) => {
    touched = performance.now()
    const [lo, hi] = bounds(),
      to = held0 - dx / PX
    look(loose ? to : stretch(to, lo, hi, plotW(), PX), SPAN, true)
    if (loose) loose = V0 < lo || V0 > hi
    left()
  } // loose: it follows the pointer exactly until it is back inside
  const win = pg.span.querySelector('.win'),
    nowTick = pg.span.querySelector('.now')
  panel.observe(pg.chart, () => (dirty = true))

  // ── drawing ──
  const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080]
  let lineY = 0
  /** what it had last been asked at a moment: the request a thing was done for */
  const askedAt = (m) => ['Asked', ASKS.findLast((q) => q.a <= m + 0.001)?.text ?? '']
  const COL = 10,
    changed = (c) => (c.size ? c.size[1] + c.size[2] : 0) // px: a commit's column · the lines it changed
  const LANE = 19,
    WIDE = 74 // px: a lane with words on it, and the least from one bar of work to the next
  let DRAWN = {} // the chart's rows as last drawn: what a moment under the pointer is read from
  // each row's share of the height, of 100
  const ROWS = { agents: 21, ...Object.fromEntries(Object.keys(ACTS).map((k) => [k, 10])), commits: 19 }
  /** how many of these were going at once, at most: the lanes they need whatever the scale */
  const atOnce = (list) => {
    let most = 0
    const ends = []
    for (const it of list) {
      const k = ends.findIndex((t) => t <= it.a)
      ends[k < 0 ? ends.length : k] = it.b
      most = Math.max(most, ends.length)
    }
    return most
  }
  /**
   * what is on each row and where, at the scale there is now. Worked out over the whole session, so that nothing
   * changes lanes as the window moves; kept until the scale, the height or the record changes.
   */
  function plan(room, E) {
    const on = going(),
      key = [PX, room, on && Math.floor((E * PX) / 24)].join()
    if (PLAN?.key === key) return PLAN
    const words = (t, most) => (t ? Math.min(t.length * 5.9 + 16, most) : 0),
      px = (it, b, want) => ({ ...it, b, x0: it.a * PX, x1: Math.max(b * PX, it.a * PX + 2), want })
    /** @type {any} */
    const row = (DRAWN = {})
    let y = TOP
    for (const k in ROWS) {
      const h = (room * ROWS[k]) / 100
      row[k] = { y, h }
      y += h
    }
    const laid = (r, bars) => {
      const n = Math.max(1, Math.floor((r.h - 4) / LANE), atOnce(bars))
      Object.assign(r, { lane: Math.min(LANE, (r.h - 4) / n), items: lanes(bars, n).items })
    }
    laid(
      row.agents,
      AGENTS.map((g) => px(g, g.b, words(g.text, 200))),
    )
    const inAll = (g, i) => g.steps.reduce((n, c) => n + (c.size?.[i] ?? 0), 0)
    row.commits.most = Math.max(1, ...COMMITS.map(changed))
    row.commits.items = lanes(
      groups(COMMITS, { near: 14 / PX, least: WIDE / PX, breaks: ASKS.map((q) => q.a) }).map((g) => {
        const n = g.steps.length,
          t = n === 1 ? g.steps[0].text : `${n} commits`,
          added = inAll(g, 1),
          removed = inAll(g, 2),
          it = px({ ...g, text: t, added, removed }, g.b, words(t, 220))
        let at = -Infinity // each commit's column where it was made, moved along only as far as the one before it needs
        it.cols = g.steps.map((c) => ({ c, dx: (at = Math.max((c.a - g.a) * PX, at + COL + 2)) }))
        return { ...it, x1: Math.max(it.x1, it.x0 + at + COL) }
      }),
      1,
    ).items
    for (const act in ACTS) {
      const steps = WORK.filter((w) => w.act === act).map((w) => (w.how === 'running' && on ? { ...w, b: E } : w))
      row[act].steps = steps
      row[act].items = lanes(
        groups(steps, { near: 14 / PX, least: WIDE / PX, breaks: ASKS.map((q) => q.a) }).map((g) => {
          const t = named(g)
          return px({ ...g, text: t }, g.b, words(t, 200))
        }),
        1,
      ).items
    }
    return (PLAN = { key, row })
  }
  function layout() {
    dirty = false
    W = pg.chart.clientWidth
    H = pg.chart.clientHeight
    if (W < 60 || H < 60) return
    PX = (W - PADL - PADR) / SPAN
    const x = (m) => PADL + (m - V0) * PX,
      m0 = V0,
      m1 = V0 + SPAN,
      E = edge()
    lineY = H - AXIS - 12
    const { row } = plan(lineY - TOP - 6, E)
    let s = `<svg class=sr viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><clipPath id="${U}plot"><rect x="${PADL}" y="0" width="${W - PADL - PADR}" height="${H}"/></clipPath></defs>`
    // the hours: a rule and a time at each
    const step = STEPS.find((t) => t * PX >= 64) ?? STEPS.at(-1),
      off = (at(0).getHours() * 60 + at(0).getMinutes() + at(0).getSeconds() / 60) % step
    let day = ''
    for (let m = Math.ceil((m0 + off) / step) * step - off; m <= m1; m += step) {
      const d = date(m),
        X = x(m)
      s += `<line x1="${X}" x2="${X}" y1="${TOP}" y2="${lineY + 6}" stroke="${INK.bright}" stroke-opacity=".05"/><text x="${X}" y="${H - 7}" text-anchor="middle">${step >= 1440 ? d : clock(m)}${step < 1440 && d !== day && day ? ` · ${d}` : ''}</text>`
      day = d
    }
    let all = s
    s = '' // from here: the record itself, drawn twice below — in full left of the playhead, faint right of it
    /**
     * a bar with its words: on it, and on past its end as far as the next bar of its lane; at the window's edge when it
     * began before
     */
    const bar = (it, r, c, tip) => {
      const X = x(it.a),
        w = Math.max(3, it.x1 - it.x0),
        end = X + Math.max(it.room, w),
        y = r.y + 2 + it.lane * r.lane,
        h = Math.max(2, r.lane - 3)
      if (end < PADL || X > W - PADR) return ''
      const tx = Math.max(X, PADL) + 7,
        chars = h >= 11 ? Math.floor((end - tx - 3) / 5.9) : 0,
        t = it.text
      return `<g class=bar><rect data-tip="${tip}" x="${X}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity=".2"/><rect x="${X}" y="${y}" width="2" height="${h}" fill="${c}"/>${chars >= 3 ? `<text x="${tx}" y="${y + h / 2 + 4}">${esc(t.length > chars ? t.slice(0, chars - 1) + '…' : t)}</text>` : ''}</g>`
    }
    // a rule under each row; and down through them all, where each request began
    for (const k in row)
      all += `<line x1="${PADL}" x2="${W - PADR}" y1="${row[k].y + row[k].h}" y2="${row[k].y + row[k].h}" stroke="${INK.bright}" stroke-opacity=".06"/>`
    for (const q of ASKS)
      if (q.a >= m0 && q.a <= m1)
        s += `<line x1="${x(q.a)}" x2="${x(q.a)}" y1="${TOP + 2}" y2="${lineY}" stroke="${INK.text}" stroke-opacity=".14"/>`
    for (const [i, a] of row.agents.items.entries()) {
      pg.tips.set(`a${i}`, () =>
        card(
          a.what || 'An agent it sent out',
          `${a.role && a.role !== 'other' ? a.role : 'agent'}${a.task ? ` · ${a.task}` : ''}`,
          [
            askedAt(a.a),
            ['Sent', `${date(a.a)} · ${clock(a.a)}`],
            ['Back after', durationDays(a.b - a.a)],
            ['Tool calls', a.calls],
            ['Model', a.model ?? ''],
          ],
        ),
      )
      s += bar(a, row.agents, ROLE[a.role] ?? GREY, `a${i}`)
    }
    // what it did itself: on each kind's row, a bar for the steps close together and each of them a tick along the foot
    // of it
    for (const act in ACTS) {
      const r = row[act],
        [, c, means] = ACTS[act],
        y = r.y + 3,
        h = r.h - 6,
        foot = Math.max(2, Math.min(6, h * 0.22))
      for (const [i, g] of r.items.entries()) {
        const X = x(g.a),
          w = Math.max(3, g.x1 - g.x0),
          end = X + Math.max(g.room, w)
        if (end < PADL || X > W - PADR) continue
        pg.tips.set(`${act}${i}`, () => {
          const texts = [...new Set(g.steps.map((d) => d.text).filter(Boolean))],
            bad = g.steps.filter((d) => d.how === 'failed').length
          return card(
            g.text,
            means,
            [
              askedAt(g.a),
              ['From', `${date(g.a)} · ${clock(g.a)}`],
              ['Over', g.b > g.a ? durationDays(g.b - g.a) : ''],
              ['Failed', bad || ''],
            ],
            g.steps.length > 1 || act === 'edit'
              ? texts
                  .slice(0, 8)
                  .map((d) => esc(d.length > 70 ? d.slice(0, 69) + '…' : d))
                  .join('<br>') + (texts.length > 8 ? `<br>and ${texts.length - 8} more` : '')
              : '',
          )
        })
        const tx = Math.max(X, PADL) + 5,
          chars = h >= 14 ? Math.floor((end - tx - 3) / 5.9) : 0
        s += `<g class=bar><rect data-tip="${act}${i}" x="${X}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity=".2"/>${chars >= 2 ? `<text x="${tx}" y="${y + (h - foot) / 2 + 4}">${esc(g.text.length > chars ? g.text.slice(0, chars - 1) + '…' : g.text)}</text>` : ''}</g>`
      }
      const ticks = r.steps
        .filter((d) => d.b >= m0 && d.a <= m1)
        .map((d) => ({ ...d, line: 0, x0: x(d.a), x1: Math.max(x(d.b), x(d.a) + 2) }))
      for (const d of fold(ticks))
        s += `<rect x="${d.x0}" y="${y + h - foot}" width="${d.x1 - d.x0}" height="${foot}" fill="${d.how === 'failed' ? INK.red : c}" style="pointer-events:none"/>`
    }
    // what it committed: a bar for the commits close together, and in it a column for each, as high as the lines it
    // changed — green for lines in, red on top for lines out (by the square root, or one big commit would flatten the
    // rest)
    {
      const r = row.commits,
        y = r.y + 3,
        h = r.h - 6,
        head = h >= 30 ? 17 : 0,
        tall = Math.max(3, h - head - 2)
      const lines = (a, b) => (a + b ? `+${a.toLocaleString('en-US')} −${b.toLocaleString('en-US')}` : '')
      for (const [i, g] of r.items.entries()) {
        const X = x(g.a),
          w = Math.max(COL, g.x1 - g.x0),
          end = X + Math.max(g.room, w),
          one = g.steps.length === 1
        if (end < PADL || X > W - PADR) continue
        pg.tips.set(`c${i}`, () =>
          card(
            g.text,
            'committed',
            [
              askedAt(g.a),
              ['At', `${date(g.a)} · ${clock(g.a)}`],
              ['Lines', lines(g.added, g.removed)],
              [
                'Files',
                one
                  ? g.steps[0].files.slice(0, 4).join(', ') +
                    (g.steps[0].size?.[0] > 4 ? ` +${g.steps[0].size[0] - 4}` : '')
                  : '',
              ],
            ],
            one
              ? ''
              : g.steps
                  .slice(0, 8)
                  .map((c) => esc(c.text.length > 70 ? c.text.slice(0, 69) + '…' : c.text))
                  .join('<br>') + (g.steps.length > 8 ? `<br>and ${g.steps.length - 8} more` : ''),
          ),
        )
        const tx = Math.max(X, PADL) + 5,
          chars = h >= 14 ? Math.floor((end - tx - 3) / 5.9) : 0,
          sum = lines(g.added, g.removed),
          right = g.cols.at(-1).dx + COL
        s += `<g class=bar><rect data-tip="c${i}" x="${X}" y="${y}" width="${w}" height="${h}" fill="${GREEN}" fill-opacity=".14"/>`
        for (const [k, { c, dx }] of g.cols.entries()) {
          const n = changed(c),
            H = n ? Math.max(3, tall * Math.sqrt(n / r.most)) : 2,
            out = n ? (H * c.size[2]) / n : 0,
            foot = y + h
          pg.tips.set(`c${i}.${k}`, () =>
            card(
              c.text,
              c.how === 'failed' ? 'a commit that failed' : 'committed',
              [
                askedAt(c.a),
                ['At', `${date(c.a)} · ${clock(c.a)}`],
                ['Lines', c.size ? lines(c.size[1], c.size[2]) : ''],
                ['Files', c.files.slice(0, 4).join(', ') + (c.size?.[0] > 4 ? ` +${c.size[0] - 4}` : '')],
              ],
              n ? 'changed since the commit before' : '',
            ),
          )
          s += `<rect data-tip="c${i}.${k}" x="${X + dx}" y="${foot - H + out}" width="${COL}" height="${H - out}" fill="${c.how === 'failed' ? INK.red : GREEN}"/>${out >= 0.5 ? `<rect data-tip="c${i}.${k}" x="${X + dx}" y="${foot - H}" width="${COL}" height="${out}" fill="${INK.red}"/>` : ''}`
        }
        if (chars >= 3)
          s += `<text x="${tx}" y="${y + (head ? 12 : h / 2 + 4)}">${esc(g.text.length > chars ? g.text.slice(0, chars - 1) + '…' : g.text)}</text>`
        if (head && h >= 44 && sum && end - X - right - 8 > sum.length * 5.9 && X + right > PADL)
          s += `<text x="${X + right + 5}" y="${y + h - 4}" fill-opacity=".6">${sum}</text>`
        s += '</g>'
      }
    }
    // the session's own line: thin from start to the end of the record, solid where it worked
    s += `<line x1="${x(0)}" x2="${x(E)}" y1="${lineY}" y2="${lineY}" stroke="${INK.text}" stroke-opacity=".22"/>`
    for (const st of STRETCH)
      if (st.b >= m0 && st.a <= m1)
        s += `<rect x="${x(st.a)}" y="${lineY - 1.5}" width="${Math.max(1.5, (st.b - st.a) * PX)}" height="3" fill="${INK.text}"/>`
    // Left of the playhead is what has happened, in full colour; right of it the same marks are faint: not yet, at the
    // moment on show. A bar the playhead is passing through is cut there (the two clips are moved with it, each frame).
    s = `${all}<clipPath id="${U}past"><rect x="0" y="0" width="0" height="${H}"/></clipPath><clipPath id="${U}ahead"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath><g clip-path="url(#${U}plot)"><g clip-path="url(#${U}past)">${s}</g><g clip-path="url(#${U}ahead)" opacity=".22" style="pointer-events:none">${s}</g>`
    s += going()
      ? `<circle id="${U}open" cx="${x(E)}" cy="${lineY}" r="3.5" fill="${INK.bg}" stroke="${INK.text}" stroke-width="1.5"/>`
      : `<rect x="${x(E) - 1}" y="${lineY - 5}" width="2" height="10" fill="${INK.text}" fill-opacity=".6"/>`
    s += `</g>`
    // what the rows are, down the left
    for (const k in row)
      if (row[k].h >= 10)
        s += `<text class=lab x="6" y="${row[k].y + Math.min(row[k].h / 2 + 3.5, 15)}"${ACTS[k] ? ` style="fill:${ACTS[k][1]}"` : ''}>${ACTS[k]?.[0] ?? k}</text>`
    s += `<text class=lab x="6" y="${lineY + 3}">${D.kind === 'run' ? 'run' : 'session'}</text>`
    s += `<g clip-path="url(#${U}plot)"><line id="${U}hover" y1="${TOP}" y2="${lineY + 6}" stroke="${INK.bright}" stroke-opacity=".3" style="display:none"/><line id="${U}play" y1="${TOP}" y2="${lineY + 6}" stroke="${INK.text}" stroke-width="1.5"/><g id="${U}playh" style="pointer-events:none"><rect x="-6" y="${lineY - 4}" width="12" height="16" rx="3" fill="${INK.text}"/><path d="M-2 ${lineY + 0.5}v7M2 ${lineY + 0.5}v7" stroke="${INK.bg}" stroke-width="1.2" stroke-linecap="round"/></g></g></svg>`
    pg.chart.innerHTML = s
  }

  // ── hover: what it was doing then ──
  let hoverX = null // DRAWN: the chart's rows as last drawn — what a moment is read from
  pg.tip = (e, own) => {
    const px = e ? panel.point(e, pg.chart).x : -1
    hoverX = px >= PADL && px <= W - PADR ? px : null
    const l = pg.chart.querySelector(`#${U}hover`)
    if (l) {
      l.style.display = hoverX == null ? 'none' : ''
      l.setAttribute('x1', hoverX ?? 0)
      l.setAttribute('x2', hoverX ?? 0)
    }
    if (hoverX == null) return own
    // One card for the moment under the pointer, wherever on the chart it is: everything going on then, on every row.
    // It changes only as the pointer moves through time, not as it crosses from one bar to the next.
    const m = V0 + (px - PADL) / PX
    if (m > edge()) return null
    const near = 3 / PX,
      at = (g) => m >= g.a - near && m <= Math.max(g.b ?? g.a, g.a) + near,
      short = (t, n = 64) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
    const out = AGENTS.filter((a) => m >= a.a && m <= a.b),
      busy = STRETCH.some((s) => m >= s.a && m <= s.b),
      q = ASKS.findLast((a) => a.a <= m),
      spent = SPEND.findLast(([t]) => t <= m)
    // each line carries the colour its mark has on the chart; a line about no mark keeps the space, so the names line
    // up
    const key = (name, c) => `<i class=sw${c ? ` style="background:${c}"` : ''}></i>${esc(name)}`
    const doing = Object.keys(ACTS).flatMap((act) =>
      (DRAWN[act]?.items ?? [])
        .filter(at)
        .slice(0, 2)
        .map((g) => {
          const bad = g.steps.filter((d) => d.how === 'failed').length
          return [key(ACTS[act][0], ACTS[act][1]), short(g.text) + (bad ? ` · ${bad} failed` : '')]
        }),
    )
    const done = (DRAWN.commits?.items ?? [])
      .filter(at)
      .slice(0, 2)
      .map((g) => [key('committed', GREEN), short(g.text)])
    const sent = out
      .slice(0, 6)
      .map((a) => [
        key(a.role && a.role !== 'other' ? a.role : 'agent', ROLE[a.role] ?? GREY),
        `${a.task ? `task ${a.task} · ` : ''}${short(a.what || 'an agent it sent out', 56)}`,
      ])
    return card(`${clock(m)} · ${date(m)}`, `${durationDays(Math.max(0, m))} in · ${busy ? 'working' : 'idle'}`, [
      [key('last asked'), q?.text ?? ''],
      ...sent,
      ...(out.length > 6 ? [[key('agents'), `and ${out.length - 6} more out`]] : []),
      ...doing,
      ...done,
      [key('spent by then'), spent ? usd(spent[1]) : ''],
    ])
  }

  // ── the figures, in the title bar on a dashboard ──
  function figures() {
    const E = edge(),
      on = going()
    pg.stats([
      [KINDNAME[D.kind] ?? 'session', esc(NAME === 'Session' ? D.project : NAME), INK.text],
      ['', on ? 'running' : `ended ${date(E)} · ${clock(E)}`, on ? INK.sky : null],
      ['length', durationDays(E)],
      ['working', durationDays(WORKED)],
      ['tool calls', D.parts.reduce((n, p) => n + p.calls, 0).toLocaleString('en-US')],
      ...(AGENTS.length ? [['agents sent', AGENTS.length]] : []),
      ...(COST > 0 ? [['spend', usd(COST)]] : []),
      ...(D.model ? [['model', esc(D.model)]] : []),
    ])
  }
  figures()

  // ── the record changing under it (a session still going): read again, redrawn where it is ──
  let busy = false
  const again = async () => {
    if (busy) return
    busy = true
    const d = await load()
    busy = false
    if (d) {
      D = d
      derive()
      tell()
      figures()
      dirty = true
    }
  }
  if (D.projectId) panel.data.on(`project:${D.projectId}`, again)

  // what its session is doing changes without a record changing, and a run gone quiet has stopped
  panel.every(2000, () => {
    if (document.hidden) return
    const was = GOING
    tell()
    if (GOING !== was) {
      figures()
      dirty = true
    }
  })

  // from the moment it opened on: the clock may be set (by a link) before the first frame
  let lastT = panel.clock.shared && !set.at ? OPENED : null,
    lastE = 0,
    shownAt = 0
  pg.onFrame((T, moving) => {
    const E = edge()
    // the clock taken somewhere else in the session (a click in the work list, a drag on the timeline): show that
    // sitting
    if (
      lastT != null &&
      Math.abs(T - lastT) > Math.max(SPAN * 0.5, 2) &&
      (T < V0 || T > V0 + SPAN) &&
      performance.now() - touched > 800
    ) {
      loose = false
      away = false
      fit(Math.min(T, E))
    } else if (
      moving &&
      !held &&
      performance.now() - touched > 1500 &&
      lastT != null &&
      lastT <= V0 + SPAN &&
      T > V0 + SPAN * 0.96 &&
      T < E - 1
    )
      look(T - SPAN * 0.3) // played back, the playhead walks off the right: the window moves on
    lastT = T
    if (going() && Math.abs(E - lastE) * PX > 1) {
      // the open edge moves on with the present — and a window resting on it goes with it
      lastE = E
      dirty = true
    }
    // Live, the present is kept in sight: when it reaches the right of the window the window goes along with it,
    // whatever the zoom. Not while the clock is on the past, and not once the window has been moved back by hand to
    // read earlier work (away) — until it is brought to the present again.
    if (going() && T >= E - 0.05 && !held && !away && performance.now() - touched > 600) {
      const to = E + (afterPx() * SPAN) / plotW() - SPAN
      if (to > V0 + 0.5 / PX) {
        const nowMs = performance.now(),
          dt = Math.min(nowMs - (pg.lastMs ?? nowMs), 100)
        V0 = (to - V0) * PX < 1.5 ? to : V0 + (to - V0) * (1 - Math.exp(-dt / 140))
        loose = false
        dirty = true
      }
    }
    if (!held) {
      // spring back from an end the window was dragged past
      const [lo, hi] = bounds(),
        to = V0 < lo ? lo : V0 > hi ? hi : null
      if (to != null && !loose) {
        const nowMs = performance.now(),
          dt = Math.min(nowMs - (pg.lastMs ?? nowMs), 100)
        V0 = Math.abs(to - V0) * PX < 0.5 ? to : V0 + (to - V0) * (1 - Math.exp(-dt / 110))
        dirty = true
      }
    }
    pg.lastMs = performance.now()
    if (dirty) layout()
    const p = pg.chart.querySelector(`#${U}play`),
      X = PADL + (Math.min(T, E) - V0) * PX
    if (p) {
      p.setAttribute('x1', X)
      p.setAttribute('x2', X)
      pg.chart.querySelector(`#${U}playh`)?.setAttribute('transform', `translate(${X} 0)`)
      playX = X
    }
    const past = pg.chart.querySelector(`#${U}past rect`),
      ahead = pg.chart.querySelector(`#${U}ahead rect`)
    // at the present there is nothing ahead: words that run on past it are not faint
    const lit = T >= E - 0.05 ? Math.max(W, X) : Math.max(0, X)
    if (past) {
      past.setAttribute('width', lit)
      ahead.setAttribute('x', lit)
    }
    const end = END(),
      w0 = Math.max(0, Math.min(end, V0)),
      w1 = Math.max(0, Math.min(end, V0 + SPAN))
    win.style.left = (w0 / end) * 100 + '%'
    win.style.width = (Math.max(w1 - w0, 0) / end) * 100 + '%'
    nowTick.style.left = (Math.min(T, end) / end) * 100 + '%'
    if (performance.now() - shownAt > 20000) {
      shownAt = performance.now()
      figures()
    } // running → ended, and the length, as time passes
  })
  panel.changes(() => {}) // it has no settings: those of the view that draws it (views/run) are nothing to it
}
