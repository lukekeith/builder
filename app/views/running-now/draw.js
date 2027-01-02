// Running now: every feature, session and headless run at work, in all projects, as rows on one even clock. What has a
// row, in what order and how high is lib/running-now.js's; what each looks like is paint.js's. Here are the records,
// what is worked out from them once and kept, and when it is drawn. The pointer on it is pointer.js's, and what the
// card of a row says card.js's.
//
//   · a feature climbs to its merge, and past now goes the way it is expected to (lib/climb.js, lib/forecast.js)
//   · a session or run is a band of what it did, its agents over it. What is left of one is not known: nothing is ahead
//
// Records: the work feed, the fleet feed of all projects (or the one the panel is held to), what waits on a person, the
// sessions open now, and the session feed of the rows in sight alone.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { ALL } from '../../lib/context.js'
import { climb, levelAt, pastOf, WT } from '../../lib/climb.js'
import { KIND } from '../../lib/fleet.js'
import { estimates, label, predict } from '../../lib/forecast.js'
import { pathOf } from '../../lib/forecast-path.js'
import { itemsOf, pickOf } from '../../lib/items.js'
import { lanes } from '../../lib/lanes.js'
import { INK } from '../../lib/palette.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors } from '../../lib/projects.js'
import { heights, lastEnded, rowsAt, scaleOf, SPAN, steady } from '../../lib/running-now.js'
import { actOf, groups } from '../../lib/stages.js'
import { DAY, MINUTE } from '../../schema/units.js'
import { cardOf } from './card.js'
import { agentRoom, paint, roomOf, short, under } from './paint.js'
import { pointer } from './pointer.js'

const SENT = {
  audit: KIND.audit,
  implement: KIND.implement,
  review: KIND['task-review'],
  fix: KIND.fix,
  walk: KIND.walk,
}
const ASIDE = new Set(['commit', 'think', 'agent']) // of what a session did: not a step of its work
const PAUSE = 2 // minutes without a step that leave a gap in a band
const BAR = 8 // px: the least of a band that is given a kind of its own

/** the kind most of these steps are of */
function mostly(steps) {
  const n = {}
  for (const { act } of steps) n[act] = (n[act] ?? 0) + 1
  return Object.keys(n).reduce((x, y) => (n[y] > n[x] ? y : x))
}

export async function mount(panel) {
  panel.el.innerHTML =
    '<div class=rn><canvas></canvas><div class=rn-card hidden></div><div class=rn-none hidden><b>Nothing is running</b><span></span></div></div>'
  const root = panel.el.querySelector('.rn'),
    none = panel.el.querySelector('.rn-none'),
    chart = canvas(null, { el: panel.el.querySelector('canvas') }),
    only = panel.data.pinned ? panel.data.project() : null

  const see = { span: SPAN, scroll: 0, over: 0, dirty: true } // what is on show. dirty: it has to be drawn again
  let told = true, // and its rows worked out again: the records have changed
    above = panel.options.names === 'above'

  // ── the records, and what is worked out from them ──
  const feeds = {
    work: panel.data.open('work'),
    fleet: panel.data.open('fleet', { project: only ?? ALL }),
    waits: panel.data.open('waits'),
  }
  const records = { work: null, items: [], features: [], waits: [], sessions: null, only, levelOf }
  let colors = null,
    off = [], // when the monitor was not running
    marks = new Map(), // session or run → a mark of its units and its agents', another when they changed
    worked = new Map() // feature → its climb, and what its forecast is made from
  const takeWork = (work) => {
    if (!work) return
    Object.assign(records, { work, items: itemsOf(work) })
    colors = projectColors(work)
    const sums = new Map()
    for (const u of work.units ?? []) {
      const id = u.id?.split('/')[0]
      if (!id) continue
      const s = sums.get(id) ?? sums.set(id, [0, 0, 0]).get(id)
      s[0]++
      s[1] += u.n
      s[2] += u.b
    }
    marks = new Map([...sums].map(([id, s]) => [id, s.join()]))
    told = true
  }
  const takeFleet = (fleet) => {
    records.features = (fleet?.sessions ?? []).flatMap((s) => s.features)
    records.features.forEach(label)
    off = fleet?.off ?? []
    worked = new Map()
    told = true
  }
  const takeWaits = (waits) => {
    records.waits = waits?.open ?? []
    told = true
  }
  const heard = panel.data.watch('sessions', (d) => {
    records.sessions = d
    told = true
  })
  await panel.still(Promise.all([...Object.values(feeds).map((f) => f.first), heard.first]))
  if (!feeds.work.value) throw new Nothing('The monitor has no work on record yet.\nIs it running? npm run dev:all')
  takeWork(feeds.work.value)
  takeFleet(feeds.fleet.value)
  takeWaits(feeds.waits.value)
  panel.react(() => feeds.work.value, takeWork)
  panel.react(() => feeds.fleet.value, takeFleet)
  panel.react(() => feeds.waits.value, takeWaits)

  /** a feature's climb, in minutes from its start, and what features like it have taken */
  function workedOf(f) {
    if (!worked.has(f)) {
      const climbed = structuredClone(f),
        end = (panel.clock.live() - f.a) / MINUTE + (30 * DAY) / MINUTE // later than any moment it is drawn at
      climb(climbed, { A: f.a, end, off })
      const others = records.features.filter((x) => x.project === f.project)
      worked.set(f, { climbed, usual: estimates(pastOf(others, f), MINUTE) })
    }
    return worked.get(f)
  }
  function levelOf(f, t) {
    return levelAt(workedOf(f).climbed, (t - f.a) / MINUTE)
  }
  function featureAt(row, T) {
    if (!row.feature) return { level: 0, segs: [], ahead: null }
    const { climbed, usual } = workedOf(row.feature),
      level = levelOf(row.feature, row.till)
    if (row.state !== 'going') return { climbed, level, segs: climbed.segs, ahead: null }
    const said = predict(climbed, (T - row.feature.a) / MINUTE, usual)
    return { climbed, level, segs: climbed.segs, ahead: { path: pathOf(said, level, WT), end: said.end, sd: said.sd } }
  }

  // ── what each session on show did ──
  const sessions = new Map() // item key → { mark, did }, did: null until it is here
  async function readSession({ key, ids }) {
    const mark = ids.map((id) => marks.get(id)).join(' '),
      had = sessions.get(key)
    if (had?.mark === mark) return
    const mine = { mark, did: had?.did ?? null }
    sessions.set(key, mine)
    const d = await panel.data.read('session', { ids: ids.join() }).catch(() => null)
    if (sessions.get(key) !== mine) return // it has changed again since
    if (!d) return void (mine.mark = null) // asked again when it is next drawn
    mine.did = didOf(d)
    see.dirty = true
  }
  /** a session's steps, agents and what was asked of it, as the feed has them: minutes from A */
  const didOf = (d) => ({
    A: d.a,
    steps: (d.did ?? [])
      .filter(([, , kind]) => !ASIDE.has(kind))
      .map(([a, b, kind, text, , files]) => ({ a, b, act: actOf({ kind, text, files }), text, files })),
    agents: d.agents.map(({ a, b, role }) => ({ a, b, role, color: SENT[role] ?? INK.grey76 })),
    asks: d.asks ?? [],
    laid: null,
  })
  /** laid out for a scale and a height: bars, and the lanes its agents are on. Kept until one of those is another */
  function laidOf(did, row, { T, per, room }) {
    const from = (row.a - did.A) / MINUTE,
      to = (T - did.A) / MINUTE,
      past = (x) => x.b >= from && x.a <= to,
      most = agentRoom(room),
      // what there was at a moment looked back at is another thing at each moment
      cut = [did.steps, did.agents].some((list) => list.some((x) => x.b > to)) ? T : null,
      key = [per, most, cut].join()
    if (did.laid?.key === key) return did.laid
    const steps = did.steps.filter(past),
      turns = steps.filter((s, i) => i && s.act !== steps[i - 1].act).map((s) => s.a),
      bars = groups(steps, { near: PAUSE, least: BAR / (per * MINUTE), breaks: turns }),
      sent = did.agents.filter(past),
      on = lanes(
        sent.map((s) => ({ ...s, x0: s.a * MINUTE * per, x1: s.b * MINUTE * per, want: 0 })),
        most,
      )
    did.laid = {
      key,
      A: did.A,
      steps,
      bars: bars.map(({ a, b, steps }, i) => {
        const next = bars[i + 1]?.a ?? b
        return { a, b: next - b < PAUSE ? next : b, act: mostly(steps) }
      }),
      agents: on.items,
      lanes: on.count,
    }
    return did.laid
  }

  // ── a drawing ──
  let shown = { T: NaN, back: false, per: 0, rows: [], drawn: [], h: 0 }, // the last one
    at = NaN // the moment the rows were last told for
  function rowsNow(T) {
    if (!told && Math.abs(T - at) < 1000) return shown.rows
    told = false
    at = T
    const rows = rowsAt(records, T, panel.clock.live())
    return steady(
      rows,
      shown.rows.map((r) => r.key),
    )
  }
  const isBack = (T) => panel.clock.live() - T > MINUTE
  function draw(T) {
    const rows = rowsNow(T)
    see.dirty = false
    const { g, w, h } = chart.clear(),
      { x, per } = scaleOf(w, T, see.span),
      room = roomOf(h),
      { each, over } = heights(rows, room)
    see.over = over
    see.scroll = Math.min(see.scroll, over)
    shown = { T, back: isBack(T), per, rows, drawn: [], h }
    none.hidden = rows.length > 0
    if (!rows.length) return sayNone(T)
    const here = new Set(rows.map((r) => r.item?.key))
    for (const key of sessions.keys()) if (!here.has(key)) sessions.delete(key)
    let y = -see.scroll
    shown.drawn = rows
      .map((r, i) => {
        const top = y,
          row = r.state === 'going' ? { ...r, till: T } : r
        y += each[i]
        if (y < 0 || top > room) return null
        const out = {
          ...row,
          y: top,
          h: each[i],
          color: colors.of(records.work.projects[records.work.ids.indexOf(r.project)]),
        }
        if (r.kind === 'feature') return { ...out, ...featureAt(row, T) }
        readSession(r.item)
        const did = sessions.get(r.item.key)?.did
        return { ...out, did, laid: did && laidOf(did, r, { T, per, room: each[i] }) }
      })
      .filter(Boolean)
    const lit = on.row()?.key ?? null
    paint(g, { w, h, T, x, per, above, scroll: see.scroll, rows, each, drawn: shown.drawn, back: shown.back, lit })
  }
  function sayNone(T) {
    const last = lastEnded(records, T)
    none.querySelector('span').textContent = last ? `${last.name} ended ${short(T - last.at)} ago` : ''
  }

  // ── the pointer ──
  const on = pointer(panel, chart.el, see, {
    under: (y) => under(shown.drawn, y, shown.h),
    words: (row) =>
      cardOf(row, {
        T: shown.T,
        live: panel.clock.live(),
        project: records.work.projects[records.work.ids.indexOf(row.project)],
        picks: panel.clock.shared,
      }),
    picks: (row) => panel.clock.shared && !!(row.fleet || row.item),
    pick(row) {
      const picked = pickOf(row, records.items, {
        now: panel.clock.now(),
        live: panel.clock.live(),
        span: panel.timelines.viewSpan,
        fleetRun: panel.selection.now?.fleetRun ?? null,
      })
      if (!picked) return
      if (picked.turn) {
        panel.timelines.look(picked.turn.end)
        panel.clock.seek(picked.turn.at)
      }
      panel.selection.set(picked.what)
    },
  })

  panel.changes((to) => {
    above = to.names === 'above'
    see.dirty = true
  })
  panel.observe(root, () => (see.dirty = true))
  panel.frame(() => {
    const T = panel.clock.now()
    if (isBack(T) !== shown.back) told = true // a clock that was stopped is left behind by now
    if (!told && !see.dirty && Math.abs(T - shown.T) * shown.per < 0.5) return
    draw(T)
    on.look()
  })
}
