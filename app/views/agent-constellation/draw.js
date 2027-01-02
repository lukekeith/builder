// Agent constellation: the agents that were sent out, by feature, session or agent run, and how far each feature is.
// Three ways to draw the same: closing.js, and bloom and hive in teams.js. The records are everything.js's (all that is
// running, where nothing is picked) or chosen.js's (what is picked, or one fleet run), and how each stands at a moment
// model.js's. Here are the pointer, and when it is drawn. What goes where is lib/constellation.js's.
//
// How far a feature is, is what Fleet run and Running now say of it (lib/climb.js).
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { usually } from '../../lib/constellation.js'
import { ALL, pickAll } from '../../lib/context.js'
import { page } from '../../lib/flat.js'
import { KIND } from '../../lib/fleet.js'
import { pickOf } from '../../lib/items.js'
import { clamp, median } from '../../lib/num.js'
import { INK } from '../../lib/palette.js'
import { projectColors } from '../../lib/projects.js'
import { clock, duration, esc, monthDay } from '../../lib/text.js'
import { MINUTE, SECOND } from '../../schema/units.js'
import { agentCard, featureCard } from './card.js'
import { chosen } from './chosen.js'
import { closing } from './closing.js'
import { everything } from './everything.js'
import { glide, ink } from './ink.js'
import { standing } from './model.js'
import { sizesOf } from './sizes.js'
import { bloom, hive } from './teams.js'

const LAYOUTS = { closing, bloom, hive }
const COLOR = {
  audit: KIND.audit,
  implement: KIND.implement,
  review: KIND['task-review'],
  fix: KIND.fix,
  walk: KIND.walk,
}
const colorOf = (role) => COLOR[role] ?? INK.grey76
const LENGTH = { audit: 5, implement: 10, review: 5, fix: 5, walk: 18 } // minutes, until the records say what is usual
const TRIP = 900 // ms a call takes along its line, however fast the clock goes
const APART = 180 // ms between two of them
const CLOSES = 900 // ms the slice of what has gone takes to close, and a little
const TWICE = 250 // ms a pick waits for a second click: two open the settings of a panel with no title bar
const JUMP = 10 * MINUTE // the clock moved this far at once: it was set, and nothing in between is shown

export async function mount(panel) {
  const { data, clock: time } = panel,
    follows = time.shared && !data.pinned,
    // the id of what was picked out of everything, here or in another of these: everything stays on show round it
    among = () => (panel.context.run && panel.selection.now?.among) || null,
    contextOf = () => JSON.stringify(among() ? [[], ALL] : [panel.context.runs, panel.context.project]),
    context = contextOf(),
    picks = follows && !among() ? panel.context.runs : [],
    project = follows && among() ? ALL : data.project(),
    all = !project || project === ALL,
    // nothing is picked: all that is running, in every project
    every = all && !picks.length && panel.options.s == null
  if (follows) panel.react(contextOf, (to) => to !== context && panel.restart('another selection'))
  const work = await data.work(),
    colors = projectColors(work),
    paint = (id) => {
      const name = work?.projects?.[work.ids?.indexOf(id)] ?? id
      return { project: name, color: colors.of(name) }
    }
  let dirty = true
  const about = { paint, changed: () => (dirty = true) },
    records = every ? await everything(panel, about) : await chosen(panel, { ...about, picks, all }),
    { start, until } = records

  // ── how things stand at a moment ──
  const usual = { at: NaN, of: {}, amount: {}, typical: 1 }
  /** how much of what they are sized by is usual for a kind: where most of it has none, what is for all of them */
  const usualOf = (role) => usual.amount[role] || (sizes.said ? usual.typical : (LENGTH[role] ?? 10) * MINUTE)
  const stale = () => {
    usual.at = NaN
    dirty = true
  }
  let set = { ...panel.options },
    sizes = await sizesOf(panel, set.measure, () => stale())
  function useUsual(t) {
    if (Math.abs(t - usual.at) < MINUTE) return
    const agents = records.agents().filter((x) => x.b <= t),
      all = agents.map(sizes.whole).filter((n) => n > 0)
    Object.assign(usual, {
      at: t,
      of: usually(agents, t),
      amount: usually(agents, t, sizes.whole),
      typical: median(all) || (sizes.said ? 1 : 10 * MINUTE),
    })
  }
  const gone = new Map() // name → { team, at }: what has just left the list, while its slice closes
  let were = []
  function teamsAt(t) {
    useUsual(t)
    const there = records
        .at(t)
        .filter(({ model }) => set.kinds === 'all' || model.alone === (set.kinds === 'sessions')),
      several = every || new Set(there.map(({ model }) => model.project)).size > 1
    return there.map(({ model, row }) => {
      const f = standing(model, t, { stops: records.stops, row, several }),
        agents = f.agents.map((x) => ({ ...x, amount: sizes.by(x, t) }))
      return {
        ...f,
        row,
        agents,
        ahead: set.ahead ? f.ahead : [],
        amount: agents.reduce((n, x) => n + x.amount, 0) + sizes.own(model, t),
      }
    })
  }
  /** and what has just gone, where it was */
  function withGone(teams, now) {
    const here = new Set(teams.map((f) => f.name))
    for (const f of were) if (!here.has(f.name) && !gone.has(f.name)) gone.set(f.name, { team: f, at: now })
    for (const [name, x] of gone) if (here.has(name) || now - x.at > CLOSES || calm.matches) gone.delete(name)
    const out = [...teams]
    for (const { team } of gone.values()) {
      const after = were.findIndex((f) => f.name === team.name) - 1,
        i = out.findIndex((f) => f.name === were[after]?.name)
      out.splice(i + 1, 0, { ...team, gone: true })
    }
    were = out.map((f) => (f.gone ? gone.get(f.name).team : f))
    return out
  }

  // ── the page ──
  /** where a page of its own opens, in seconds: the most agents at work, with the features about half way */
  function opening() {
    if (every) return busiest()
    const good = (t) => {
      const on = teamsAt(t).filter((f) => f.begun)
      if (!on.length) return -1
      const live = on.reduce((n, f) => n + f.agents.filter((x) => x.live).length, 0),
        far = on.reduce((n, f) => n + f.level, 0) / on.length
      return live - 4 * Math.abs(far - 0.5)
    }
    const at = Array.from({ length: 120 }, (_, i) => (end * i) / 120),
      score = at.map((s) => good(start + s * SECOND))
    return at[score.indexOf(Math.max(...score))]
  }
  /** of the last day, the latest moment with the most at work, in the most projects */
  function busiest() {
    const at = Array.from({ length: 288 }, (_, i) => (end * i) / 288),
      n = records.busy(at.map((s) => start + s * SECOND)),
      most = Math.max(...n)
    return most ? at[n.lastIndexOf(most)] : Math.max(0, end - 600)
  }
  const end = Math.max(1, (Math.max(until, start + 1) - start) / SECOND)
  const pg = page(panel, {
    source: every
      ? 'all that is running, and its agents’ tool calls'
      : 'the fleet’s records and its agents’ tool calls',
    real: every ? 'every project' : esc(records.project),
    encoding:
      'bright: at work · faded: ended · hollow: still to come · point at one for its card, click to keep it and dim the rest',
    legend: [
      { c: COLOR.audit, label: 'audit' },
      { c: COLOR.implement, label: 'implement' },
      { c: COLOR.review, label: 'review' },
      { c: COLOR.fix, label: 'fix' },
      { c: COLOR.walk, label: 'walk' },
      { c: colorOf(''), label: 'other' },
      { c: INK.silver, label: 'still to come', shape: 'ring' },
    ],
    time: {
      end,
      start: opening(),
      rate: 1,
      speeds: [1, 10, 60, 600, 3600],
      speed: 2,
      ms: (ms) => (ms - start) / SECOND,
      label: (s) =>
        `${monthDay(start + s * SECOND)} · ${clock(start + s * SECOND)}${every ? '' : ` · ${duration((s * SECOND) / MINUTE)} in`}`,
    },
  })
  pg.span.hidden = true
  let layout = panel.options.layout
  const choice = pg.choice({
    title: 'agent layout',
    options: [
      ['closing', 'Closing in'],
      ['bloom', 'Bloom'],
      ['hive', 'Hive'],
    ],
    value: layout,
    pick(v) {
      panel.choose('layout', v)
      show(v)
    },
  })
  function show(v) {
    layout = v
    choice.set({ value: v })
    dirty = true
  }
  panel.changes(async (to) => {
    const other = to.measure !== set.measure
    set = { ...to }
    show(to.layout)
    if (!other) return
    const next = await sizesOf(panel, to.measure, () => stale())
    if (next.id !== set.measure) return next.stop() // it was changed again since
    sizes.stop()
    sizes = next
    stale()
  })
  if (panel.form === 'widget') pg.put(choice)
  else {
    const runs = document.createElement('select')
    runs.setAttribute('aria-label', 'fleet run')
    const sessions = every ? ((await data.read('fleet', { project: ALL }))?.sessions ?? []) : records.sessions
    sessions.forEach((s, i) =>
      runs.prepend(
        new Option(`${monthDay(s.a)} · ${s.features.map((f) => f.name).join(', ')}`.slice(0, 70), String(i)),
      ),
    )
    if (all) runs.prepend(new Option('All running', ''))
    runs.value = every ? '' : String(records.id)
    runs.addEventListener('change', () => {
      panel.choose('s', runs.value)
      panel.restart('another fleet run')
    })
    pg.put(runs, choice)
  }
  const none = document.createElement('div')
  none.className = 'ac-none'
  none.hidden = true
  const card = document.createElement('div'),
    chart = canvas(pg.chart)
  card.className = 'ac-card'
  pg.chart.append(none, card)

  // ── the pointer ──
  let mouse = null,
    hits = [],
    kept = null, // the id of what was clicked
    wanted = null, // what was picked before the page was opened, or in another of these: to be kept once it is there
    waiting = null, // takes back the pick that waits for a second click
    lit = null, // what is pointed at or kept, as it stands
    along = new Set() // of the agents, who was at work at the same time as it
  const under = () => {
    let best = null,
      near = 7
    for (const h of mouse ? hits : []) {
      const d = Math.hypot(h.x - mouse.x, h.y - mouse.y) - h.r
      if (d < near) [near, best] = [d, h.id]
    }
    return best
  }
  const move = (e) => {
    mouse = e && panel.point(e, pg.chart)
    dirty = true
  }
  panel.on(pg.chart, 'pointermove', move)
  panel.on(pg.chart, 'pointerleave', () => move(null))
  panel.on(pg.chart, 'click', (e) => {
    move(e)
    const on = under()
    kept = on === kept ? null : on
    waiting?.()
    if (picking) waiting = panel.after(TWICE, pick)
  })
  panel.keys((e) => {
    if (e.key !== 'Escape' || !(kept || (picking && among()))) return
    kept = null
    dirty = true
    waiting?.()
    if (picking) pick()
  })

  // ── what is picked, for the other panels ──
  const picking = time.shared && every,
    teamOf = (id) => id && were.find((f) => f.id === id || f.agents.some((x) => x.id === id)),
    /** what a click on one picks: { what, turn }, or null where there is no run of it on record */
    runOf = (team) =>
      team?.row
        ? pickOf(team.row, records.items(), {
            now: time.now(),
            live: time.live(),
            span: panel.timelines.viewSpan,
            fleetRun: panel.selection.now?.fleetRun ?? null,
          })
        : null
  /** the run of what is kept is picked, and with nothing kept, all */
  function pick() {
    waiting = null
    const to = runOf(teamOf(kept))
    if (!to) return among() ? pickAll(panel) : undefined
    if (among() === kept) return
    if (to.turn) {
      panel.timelines.look(to.turn.end)
      time.seek(to.turn.at)
    }
    panel.selection.set({ ...to.what, among: kept })
  }
  if (picking) {
    wanted = among()
    panel.react(among, (id) => {
      wanted = id
      if (!id && runOf(teamOf(kept))) kept = null // all was picked
      dirty = true
    })
  }
  function keep(teams) {
    if (!wanted || !teams.length) return
    kept = wanted // look() lets go of it where it is no longer there
    wanted = null
  }
  function look(teams, t) {
    const agents = teams.flatMap((f) => f.agents),
      find = (id) => id && (teams.find((f) => f.id === id) ?? agents.find((x) => x.id === id))
    if (kept && !find(kept)) kept = null // the clock has gone back to before it
    lit = find(kept ?? under()) ?? null
    along = new Set()
    if (!lit || lit.team) return
    const till = Math.min(lit.b, t)
    for (const x of agents) if (x.id !== lit.id && x.a < till && Math.min(x.b, t) > lit.a) along.add(x.id)
  }
  function say(teams) {
    card.classList.toggle('on', !!lit)
    pg.chart.classList.toggle('over', !!under())
    const at = lit && hits.findLast((h) => h.id === lit.id)
    if (!at) return
    const team = lit.team ? lit : teams.find((f) => f.name === lit.feature),
      click = !picking || !runOf(team) ? '' : kept === lit.id ? 'Click: back to all running' : 'Click: opens it in full'
    const html = lit.team
      ? featureCard(lit, sizes, click)
      : agentCard(lit, {
          usual: usual.of[lit.role],
          amount: usual.amount[lit.role],
          sizes,
          click,
          along: along.size,
          of: team,
          own: team.agents.filter((x) => along.has(x.id)).length,
        })
    if (card.innerHTML !== html) card.innerHTML = html
    const { clientWidth: w, clientHeight: h } = pg.chart,
      { offsetWidth: cw, offsetHeight: ch } = card,
      x = at.x + 18 + cw > w - 4 ? at.x - cw - 18 : at.x + 18
    card.style.transform = `translate(${Math.round(clamp(x, 4, Math.max(4, w - cw - 4)))}px, ${Math.round(clamp(at.y - ch / 2, 4, Math.max(4, h - ch - 4)))}px)`
  }

  function sayNone(is, t) {
    if (none.hidden === !is && !is) return
    none.hidden = !is
    if (!is) return
    const last = records.last(t),
      html = `<b>Nothing is running</b><span>${last ? `${esc(last.name)} ended ${duration((t - last.at) / MINUTE)} ago` : ''}</span>`
    if (none.innerHTML !== html) none.innerHTML = html
  }

  // ── a drawing ──
  const calm = matchMedia('(prefers-reduced-motion: reduce)'),
    glides = glide(),
    trips = new Map() // agent → { n: its calls when it was last drawn, at: when each call on its way set out }
  let shown = NaN,
    drawn = 0,
    figures = ''
  /** how far along its line each call of an agent is: 0…1 */
  const callsOf = (now) => (x) => (trips.get(x.id)?.at ?? []).map((at) => (now - at) / TRIP)
  function sendOff(teams, t, now) {
    const set = calm.matches || !(t >= shown && t - shown < JUMP)
    let any = false
    for (const { agents } of teams)
      for (const x of agents) {
        const had = trips.get(x.id)
        if (!x.live || !had || set) {
          trips.set(x.id, { n: x.n, at: [] })
          continue
        }
        had.at = had.at.filter((at) => now - at < TRIP)
        if (x.n > had.n && now - (had.at.at(-1) ?? 0) > APART) had.at.push(now)
        had.n = x.n
        any ||= had.at.length > 0
      }
    return any
  }
  let busy = false // something is on its way
  function draw(t, now) {
    const teams = teamsAt(t),
      ease = glides.ease,
      shownNow = withGone(teams, now)
    dirty = false
    busy = sendOff(teams, t, now) || gone.size > 0
    keep(teams)
    look(teams, t)
    const focus = kept ? lit : null // only what was clicked dims the rest
    glides.start(now - drawn, calm.matches)
    const pen = ink(chart.clear())
    hits = []
    const tints = (x) =>
      !focus || focus.id === x.id || (focus.team && focus.name === x.feature) ? 1 : along.has(x.id) ? 0.9 : 0.16
    const merged = every ? records.mergedToday(t) : teams.filter((f) => f.merged).length,
      drawing = layout === 'closing' ? shownNow : teams
    sayNone(!drawing.length, t)
    if (drawing.length)
      LAYOUTS[layout](pen, {
        teams: drawing,
        merged,
        mergedIs: (n) => (every ? `${n} today` : `${n} merged`),
        ease,
        colorOf,
        usual: usualOf,
        typical: usual.typical,
        notch: sizes.notch,
        names: set.names,
        calls: callsOf(now),
        tint: (x) => ease(`${x.id} tint`, tints(x), 1),
        ring: (x) => ease(`${x.id} ring`, lit?.id === x.id ? 1 : 0, 0),
        dimmed: (f) =>
          glides.ease(`${f.id} dim`, focus && f.name !== (focus.team ? focus.name : focus.feature) ? 0.35 : 1, 1),
        hit: ({ id }, x, y, r) => hits.push({ id, x, y, r }),
      })
    glides.end()
    say(teams)
    const agents = teams.flatMap((f) => f.agents),
      stuck = teams.filter((f) => f.stop).length,
      rows = [
        ...(every ? [['running', teams.filter((f) => !f.over && !f.merged).length]] : []),
        ['agents at work', agents.filter((x) => x.live).length],
        ...(stuck ? [['needs you', stuck, INK.redHot]] : []),
        ['calls / min', agents.reduce((n, x) => n + (x.live ? x.rate : 0), 0) + teams.reduce((n, f) => n + f.rate, 0)],
        ...(sizes.said && sizes.id !== 'tool-calls'
          ? [[sizes.title, sizes.short(teams.reduce((n, f) => n + f.amount, 0))]]
          : []),
        every ? ['merged today', merged] : ['merged', `${merged} of ${teams.filter((f) => !f.alone).length}`],
      ],
      said = JSON.stringify(rows)
    if (said !== figures) pg.stats(rows)
    figures = said
    shown = t
    drawn = now
  }

  // ── when ──
  panel.observe(pg.chart, () => (dirty = true))
  let strayed = 0
  pg.onFrame((s) => {
    const now = performance.now()
    if (records.strayed?.()) {
      strayed ||= now
      if (now - strayed > 300) return panel.restart('another fleet run')
    } else strayed = 0
    const t = time.shared ? time.now() : start + s * SECOND
    if (dirty || busy || glides.moving || Math.abs(t - shown) >= SECOND || Number.isNaN(shown)) draw(t, now)
  })
}
