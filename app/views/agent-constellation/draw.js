// Agent constellation: the agents each feature of a fleet run sent out, and how far each feature is. Three ways to draw
// the same records: closing.js, and bloom and hive in teams.js. Here are the records, how things stand at a moment, the
// pointer, and when it is drawn. What goes where, and what is still to come, is lib/constellation.js's.
//
// How far a feature is, is what Fleet run and Running now say of it (lib/climb.js).
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { climb, levelAt } from '../../lib/climb.js'
import { agentsOf, aheadOf, aliveAt, callsBy, stopAt, usually } from '../../lib/constellation.js'
import { page } from '../../lib/flat.js'
import { KIND } from '../../lib/fleet.js'
import { label } from '../../lib/forecast.js'
import { clamp } from '../../lib/num.js'
import { INK } from '../../lib/palette.js'
import { Nothing } from '../../lib/panel.js'
import { projectColors } from '../../lib/projects.js'
import { clock, duration, esc, monthDay } from '../../lib/text.js'
import { DAY, MINUTE, SECOND } from '../../schema/units.js'
import { agentCard, featureCard } from './card.js'
import { closing } from './closing.js'
import { glide, ink } from './ink.js'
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
const JUMP = 10 * MINUTE // the clock moved this far at once: it was set, and nothing in between is shown

export async function mount(panel) {
  const { data, clock: time } = panel,
    follows = time.shared && !data.pinned,
    picks = follows ? panel.context.runs.filter((r) => r.kind === 'fleet') : [],
    both = async () => {
      const [fleet, activity] = await Promise.all([data.fleet(), data.activity()])
      return { fleet, activity }
    },
    read = async () => (picks.length && (await data.selection(picks))) || null
  const picked = await read(),
    { fleet, activity } = picked ?? (await both())
  if (!fleet?.sessions.length || !activity) throw new Nothing('No fleet has run in this project yet.')
  const runAt = (sessions) =>
    Math.max(
      0,
      sessions.findLastIndex((s) => s.a <= time.now()),
    )
  const id = picked
      ? 0
      : time.shared
        ? runAt(fleet.sessions)
        : fleet.sessions[panel.options.s]
          ? panel.options.s
          : fleet.default,
    start = fleet.sessions[id].a,
    work = await data.work(),
    colors = projectColors(work),
    nameOf = (project) => work?.projects?.[work.ids?.indexOf(project)] ?? project

  // ── the records, and what is worked out from them once ──
  let features = [],
    others = [], // every agent there is, for what is usual
    stops = []
  function take({ fleet, activity }) {
    const read = Date.parse(activity.exported),
      rows = activity.sessions[id] ?? []
    stops = activity.stops ?? []
    others = Object.values(activity.sessions).flatMap((l) => l.filter((x) => x.parent))
    features = fleet.sessions[id].features.map((f) => {
      const climbed = structuredClone(f)
      label(climbed)
      climb(climbed, {
        A: f.a,
        end: (Math.max(read, time.live()) - f.a + 30 * DAY) / MINUTE,
        off: fleet.off ?? [],
      })
      const level = (t) => (t <= f.a ? 0 : clamp(levelAt(climbed, (t - f.a) / MINUTE), 0, 1)),
        project = nameOf(f.project ?? fleet.project)
      return {
        f,
        climbed,
        level,
        project,
        color: colors.of(project),
        agents: agentsOf(rows, f, read).map((x) => ({ ...x, p: level(x.a) })),
      }
    })
  }
  take({ fleet, activity })

  // ── how things stand at a moment ──
  const usual = { at: NaN, of: {} }
  const usualOf = (role) => usual.of[role] ?? (LENGTH[role] ?? 10) * MINUTE
  function teamsAt(t) {
    if (!(Math.abs(t - usual.at) < MINUTE)) Object.assign(usual, { at: t, of: usually(others, t) })
    return features.map(({ f, climbed, level, project, color, agents }) => {
      const merged = !f.open && f.b <= t,
        begun = f.a <= t,
        now = merged ? 1 : Math.min(level(t), 0.99),
        sent = agents
          .filter((x) => x.a <= t)
          .map((x) => {
            const n = callsBy(x, t),
              live = aliveAt(x, t) && !merged
            return {
              ...x,
              n,
              live,
              rate: n - callsBy(x, t - MINUTE),
              took: Math.min(x.b, t) - x.a,
            }
          }),
        m = (t - f.a) / MINUTE
      return {
        id: `feature ${f.name}`,
        team: true,
        name: f.name,
        project,
        color,
        merged,
        begun,
        level: now,
        known: m >= climbed.planned,
        going: f.runs.some((r) => r.a <= t && (r.open || t < r.b)),
        stop: begun ? stopAt(f, stops, t) : null,
        agents: sent,
        ahead: merged || !begun ? [] : aheadOf(climbed, sent, now, m),
        word: merged ? 'merged' : begun ? `${Math.round(now * 100)}%` : 'queued',
      }
    })
  }

  // ── the page ──
  /** where a page of its own opens, in seconds: the most agents at work, with the features about half way */
  function opening() {
    const good = (t) => {
      const on = teamsAt(t).filter((f) => f.begun)
      if (!on.length) return -1
      const live = on.reduce((n, f) => n + f.agents.filter((x) => x.live).length, 0),
        far = on.reduce((n, f) => n + f.level, 0) / features.length
      return live - 4 * Math.abs(far - 0.5)
    }
    const at = Array.from({ length: 120 }, (_, i) => (end * i) / 120),
      score = at.map((s) => good(start + s * SECOND))
    return at[score.indexOf(Math.max(...score))]
  }
  const end = Math.max(1, (Math.max(fleet.sessions[id].b, start + 1) - start) / SECOND)
  const pg = page(panel, {
    source: 'the fleet’s records and its agents’ tool calls',
    real: esc(nameOf(fleet.project)),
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
        `${monthDay(start + s * SECOND)} · ${clock(start + s * SECOND)} · ${duration((s * SECOND) / MINUTE)} in`,
    },
  })
  pg.span.hidden = true
  let layout = panel.options.layout,
    dirty = true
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
  panel.changes((to) => show(to.layout))
  if (panel.form === 'widget') pg.put(choice)
  else {
    const runs = document.createElement('select')
    runs.setAttribute('aria-label', 'fleet run')
    fleet.sessions.forEach((s, i) =>
      runs.prepend(
        new Option(`${monthDay(s.a)} · ${s.features.map((f) => f.name).join(', ')}`.slice(0, 70), String(i)),
      ),
    )
    runs.value = String(id)
    runs.addEventListener('change', () => {
      panel.choose('s', runs.value)
      panel.restart('another fleet run')
    })
    pg.put(runs, choice)
  }
  const card = document.createElement('div'),
    chart = canvas(pg.chart)
  card.className = 'ac-card'
  pg.chart.append(card)

  // ── the pointer ──
  let mouse = null,
    hits = [],
    kept = null, // the id of what was clicked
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
  })
  panel.keys((e) => {
    if (e.key !== 'Escape' || !kept) return
    kept = null
    dirty = true
  })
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
    const html = lit.team
      ? featureCard(lit)
      : agentCard(lit, {
          usual: usual.of[lit.role],
          along: along.size,
          own: teams.find((f) => f.name === lit.feature).agents.filter((x) => along.has(x.id)).length,
        })
    if (card.innerHTML !== html) card.innerHTML = html
    const { clientWidth: w, clientHeight: h } = pg.chart,
      { offsetWidth: cw, offsetHeight: ch } = card,
      x = at.x + 18 + cw > w - 4 ? at.x - cw - 18 : at.x + 18
    card.style.transform = `translate(${Math.round(clamp(x, 4, Math.max(4, w - cw - 4)))}px, ${Math.round(clamp(at.y - ch / 2, 4, Math.max(4, h - ch - 4)))}px)`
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
      ease = glides.ease
    dirty = false
    busy = sendOff(teams, t, now)
    look(teams, t)
    const focus = kept ? lit : null // only what was clicked dims the rest
    glides.start(now - drawn, calm.matches)
    const pen = ink(chart.clear())
    hits = []
    const tints = (x) =>
      !focus || focus.id === x.id || (focus.team && focus.name === x.feature) ? 1 : along.has(x.id) ? 0.9 : 0.16
    LAYOUTS[layout](pen, {
      teams,
      ease,
      colorOf,
      usual: usualOf,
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
        ['agents at work', agents.filter((x) => x.live).length],
        ...(stuck ? [['needs you', stuck, INK.redHot]] : []),
        ['calls / min', agents.reduce((n, x) => n + (x.live ? x.rate : 0), 0)],
        ['merged', `${teams.filter((f) => f.merged).length} of ${teams.length}`],
      ],
      said = JSON.stringify(rows)
    if (said !== figures) pg.stats(rows)
    figures = said
    shown = t
    drawn = now
  }

  // ── when ──
  let asked = 0
  data.on(picked ? 'work' : 'project', async () => {
    const mine = ++asked,
      next = picked ? await read() : await both()
    if (mine !== asked || !next?.fleet || !next.activity) return
    if (next.fleet.sessions[id]?.a !== start) return panel.restart('the fleet runs have changed')
    fleet.sessions = next.fleet.sessions
    take(next)
    dirty = true
  })
  if (follows)
    panel.react(
      () => JSON.stringify(panel.context.runs.filter((r) => r.kind === 'fleet')),
      () => panel.restart('another selection'),
    )
  panel.observe(pg.chart, () => (dirty = true))
  let strayed = 0
  pg.onFrame((s) => {
    const now = performance.now()
    if (time.shared && !picked && runAt(fleet.sessions) !== id) {
      strayed ||= now
      if (now - strayed > 300) return panel.restart('another fleet run')
    } else strayed = 0
    const t = time.shared ? time.now() : start + s * SECOND
    if (dirty || busy || glides.moving || Math.abs(t - shown) >= SECOND || Number.isNaN(shown)) draw(t, now)
  })
}
