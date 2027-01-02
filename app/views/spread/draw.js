// Spread: how long each kind of run takes, or what it comes to, as peaks rising from one sheet. Where a peak stands
// along the scale is what is usual, how broad it is how much that varies, how high it is how many runs there were
// (lib/spread.js). The land is Three.js's (scene.js); the scale and the dots are drawn over it (words.js), and a
// tile for each peak is on one side of it (tiles.js), or its name and figure over its summit.
//
//   · a dot    a run at work, on the peak of its kind. It climbs as it works, and goes down the far side. It changes
//              color once it is past where 19 in 20 of them end
//   · turning  it goes round slowly, and stands still while something is pointed at. A button in the title bar stops
//              it. Drag turns it too, and a double click turns it back. It is only ever turned: how it is framed is
//              worked out for the whole way round, and stays
//   · live     the heights may follow what is going on now instead: tokens a second, or runs at work (pulse.js)
//   · on a dashboard looking back it shows that moment: what was over by then, and what was at work. However fast it is
//     played, only the peaks go faster: what flows over them keeps to its own speed
//
// Records: the work feed, the measure feed for anything but working time and tool calls, the tokensNow feed (and the
// measure feed's tokens, for looking back) where something follows what is written, which agents are at work now (the
// agents feed), and the focus feed, so that a project has the color it has in the Bar view.
import { feedOf } from '../../schema/datasets.js'
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { TURN } from '../../ui/icons.js'
import { INK, colorOf } from '../../lib/palette.js'
import { ALL } from '../../lib/context.js'
import { huesOf, ranked } from '../../lib/bars.js'
import { WORK } from '../../lib/work.js'
import { count, esc } from '../../lib/text.js'
import { measured, runsOf, split } from '../../lib/density.js'
import { amount, keyOf, place, spread, SPREADS } from '../../lib/spread.js'
import { Nothing } from '../../lib/panel.js'
import { heightOf, pulse, speedOf, topOf } from './pulse.js'
import { scene } from './scene.js'
import { roomOf, words } from './words.js'
import { tiles } from './tiles.js'
import { turnOf } from './view.js'

const RISE = 700, // ms the peaks take to stand up, the first time
  OFF = 900, // ms a dot whose run is over takes to go
  PACE = [0.05, 0.1, 0.2] // how far a stream runs in a ms: the scale is 1000 long
const mix = (a, b, k) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [from, to] = [a, b].map((c) => parseInt(c.slice(i, i + 2), 16))
      return Math.round(from + (to - from) * k)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`

export async function mount(panel) {
  // its settings, and what goes with them: they may become others while it is up (take)
  let set = panel.options,
    m,
    timed,
    named,
    late,
    labels
  const state = { by: set.by, size: set.size },
    choice = (key) => {
      const o = panel.view.options.find((x) => x.key === key)
      return { values: o.values, names: o.names.map((n) => n[0].toUpperCase() + n.slice(1)), said: o.names }
    },
    BY = choice('by'),
    SIZE = choice('size'),
    ALONG = choice('measure'),
    side = () => (set.legend === 'kpis' || set.legend === 'both' ? set.side : null)
  function settle() {
    m = SPREADS[set.measure]
    timed = set.measure === 'active-time'
    named = ALONG.said[ALONG.values.indexOf(set.measure)]
    late = colorOf(set.late)
    labels = set.legend === 'peaks' || set.legend === 'both'
  }
  settle()
  panel.el.innerHTML = `<div class=sp><div class=sp-body><div class=sp-land><div class=sp-top></div><div class=sp-map><canvas></canvas><canvas></canvas><div class=sp-none hidden></div></div></div><div class=sp-grip role=separator tabindex=0 aria-label="the size of the KPIs" title="drag to resize · double click to put it back"></div><div class=sp-row></div></div><div class=sp-tip role=tooltip hidden></div></div>`
  const $ = (s) => panel.el.querySelector(s),
    root = $('.sp'),
    map = $('.sp-map'),
    top = $('.sp-top'),
    tip = $('.sp-tip'),
    none = $('.sp-none'),
    [below, above] = map.querySelectorAll('canvas'),
    over = canvas(null, { el: above, look: 'over' }),
    calm = matchMedia('(prefers-reduced-motion: reduce)'),
    /** nothing is to move by itself: it is asked for, or there is no graphics card to draw it with */
    still = () => calm.matches || three.slow
  let three
  try {
    three = scene(below)
  } catch {
    throw new Nothing('This browser can’t draw in 3D: WebGL is off or not there.')
  }
  panel.cleanup(() => three.dispose())
  three.zoom(set.zoom / 10, true)
  const keys = tiles(panel, {
    root,
    body: $('.sp-body'),
    row: $('.sp-row'),
    grip: $('.sp-grip'),
    side: side(),
    lit: (i) => {
      if (i === tile) return
      tile = i
      dirty = true
    },
  })

  let work = null,
    reading = false,
    runs = [],
    every = [], // the same, as the work feed has them
    flows = 0, // how fast, on its way to how fast it is to
    busy = new Map(), // what goes on now, key → { now, most }
    alive = new Map(),
    agents = [], // at work now, as their feed has them
    focus = null,
    drawn = { list: [], sum: 0 }, // the peaks, the first at the back
    hues = [], // the color each is told by
    pointer = null,
    held = null, // where it was taken hold of, to turn it
    lit = -1, // the peak that is brighter
    pointed = false, // at something: it stands still to be read
    tile = -1, // the tile pointed at
    since = null, // when the peaks began to stand up
    last = 0,
    dirty = true,
    gliding = false, // something is on its way to its place: drawn again as time goes on
    told = '',
    angle = null, // the side it is seen from
    pace = 0, // how fast it turns, 0 to 1: it starts and stops gently
    // what its button was last left at: applying its settings puts an end to that (schema/picks.js)
    turning = panel.memory.value?.turning ?? (set.turning && !still())
  const beat = pulse(panel, { heard: () => lift() }),
    seen = new Map(), // key → when something last went on there
    globs = new Map(), // id → a dot
    kept = new Map() // where the names over the peaks are

  const often = (v) => `${v < 0.01 ? 'under 1' : Math.round(v * 100)}%`
  const back = () => (panel.clock.shared && panel.clock.live() - panel.clock.now() > 60000 ? panel.clock.now() : null)
  function now() {
    const p = only()
    return split(p == null ? runs : runs.filter((r) => r.p === p), back() ?? Date.now(), { alive, days: +set.period })
  }
  const figure = (g) => (m.figure ?? m.tick)(g.usual)
  /** the project it is held to, by its place, or null. A peak for each project is all of them, unless it is pinned */
  function only() {
    const project = panel.data.project()
    if (!project || project === ALL || (state.by === 'project' && !panel.pinned)) return null
    return work.ids.indexOf(project)
  }
  const live = () => state.size === 'tokens' || state.size === 'agents'
  // tokens come and go by the second: one that wrote some lately is not idle
  const idle = (g) => live() && !(state.size === 'tokens' ? seen.has(g.key) : busy.get(g.key)?.now)
  /** what goes on at each peak, by what the heights follow */
  function goingOn() {
    const at = back(),
      i = only()
    if (state.size === 'agents') {
      const out = new Map(),
        those =
          at == null
            ? agents
                .map((a) => ({ kind: a.run, p: work.projects.indexOf(a.project), model: a.model }))
                .filter((r) => i == null || r.p === i)
            : now().live.map((x) => x.run)
      for (const run of those) {
        const key = keyOf(run, state.by),
          n = (out.get(key)?.now ?? 0) + 1
        out.set(key, { now: n, most: n })
      }
      return out
    }
    return beat.tokens({
      at,
      runs: every,
      project: i == null ? null : at == null ? work.projects[i] : i,
      // looking back a project is told by its place, and live by its name
      keyOf: (it) =>
        state.by === 'project' && typeof it.project === 'string' ? work.projects.indexOf(it.project) : it[state.by],
    })
  }
  const most = () => topOf(busy, state.size === 'agents' ? 4 : undefined)
  const heights = () => {
    const top = most()
    return drawn.list.map((g) => heightOf(busy.get(g.key)?.now ?? 0, top))
  }
  /** which something has gone on in lately */
  function saw() {
    const t = Date.now()
    for (const [key, x] of busy) if (x.now) seen.set(key, t)
    for (const [key, at] of seen) if (t - at > 6e5) seen.delete(key)
  }
  /** the peaks, as high as what goes on now makes them */
  function lift() {
    if (!work || !(live() || set.stirs === 'live')) return
    busy = goingOn()
    if (live()) {
      saw()
      const shown = new Set(drawn.list.map((g) => g.key))
      // one that is not shown takes the place of one where nothing goes on
      if (
        [...seen.keys()].some((k) => !shown.has(k) && drawn.could?.has(k)) &&
        (drawn.list.length < +set.most || drawn.list.some((g) => !seen.has(g.key)))
      )
        return build()
      three.heights(heights())
    }
    dirty = true
    head()
  }

  /** the color each is told by, and what it is along the scale */
  function paint(list) {
    const from = colorOf(set.color),
      to = colorOf(set.to),
      all = ranked(focus?.[90]?.rows ?? [], { by: state.by, measure: 'tokens' }).list.map((g) => g.key),
      own = huesOf(
        state.by,
        all,
        list.map((g) => g.name),
      )
    hues = list.map((g) => {
      if (set.colors === 'own') return state.by === 'work' && !WORK[g.key] ? INK.sky : own(g.name)
      if (set.colors === 'blend') return mix(from, to, place(m, g.usual))
      // one color, in steps: lighter, the fewer runs
      return mix(from, INK.text, (list.indexOf(g) / list.length) * 0.62)
    })
    return list.map((g, i) => (set.colors === 'blend' ? (x) => mix(from, to, x) : () => hues[i]))
  }
  function build() {
    if (!work) return
    const { past, live: going } = now(),
      had = new Set(past.map((r) => keyOf(r, state.by))),
      // a kind of which none has finished yet stands where those at work have got to
      begun = live() ? going.filter((x) => !had.has(keyOf(x.run, state.by))) : [],
      counted = [...past, ...begun.map(({ run, s, n }) => ({ ...run, s, n }))]
    if (state.size === 'tokens' || set.stirs === 'live') beat.want()
    if (live()) {
      busy = goingOn()
      saw()
    }
    drawn = {
      ...spread(counted, {
        by: state.by,
        measure: set.measure,
        most: +set.most,
        first: live() ? new Set(seen.keys()) : undefined,
      }),
      could: new Set(counted.map((r) => keyOf(r, state.by)).filter((k) => k != null && k !== 'other')),
    }
    if (state.by === 'project') for (const g of drawn.list) g.name = work.projects[g.key]
    const colors = paint(drawn.list),
      many = drawn.list[0]?.n ?? 1,
      high = live() ? heights() : null
    three.show(
      // the most runs first, so the tallest is at the back, where it hides none
      drawn.list.map((g, i) => ({
        x: place(m, g.usual),
        left: place(m, g.usual) - place(m, g.from),
        right: place(m, g.to) - place(m, g.usual),
        id: `${state.by} ${g.key}`,
        // the smallest is still a peak
        ...(high ? high[i] : { tall: state.size === 'alike' ? 0.7 : 0.1 + (0.9 * g.n) / many, warm: 1 }),
        // any of them may come to be the tallest, and it is framed for that
        most: high ? 1 : state.size === 'alike' ? 0.7 : 0.1 + (0.9 * g.n) / many,
        hue: colors[i],
      })),
      {
        drawn: set.drawn,
        density: +set.density,
        grain: +set.grain,
        tails: set.tails,
        sheet: colorOf(set.sheet),
        ticks: m.ticks.map((t) => place(m, t)),
      },
    )
    if (angle == null && drawn.list.length) three.turn((angle = three.start()))
    lit = -1
    none.hidden = drawn.list.length > 0
    none.textContent = reading
      ? 'Still being counted for the first time'
      : `Too few finished runs${timed ? '' : ` with ${named}`} in the last ${set.period} days`
    seat()
    fit()
  }
  function fit() {
    const w = map.clientWidth,
      h = map.clientHeight
    if (w < 20 || h < 20) return
    three.fit({ w, h, ...roomOf(w, h, labels) })
    dirty = true
  }
  /** the dots, each told where along its peak to be */
  function seat() {
    if (!work) return
    const live = drawn.list.length ? now().live : [],
      here = new Set()
    for (const { run, s, n } of live) {
      // it says what it cost when it ends; and one with nothing yet has no place on this scale
      const v = timed ? s : n
      if (!v || (set.measure === 'spend' && run.session)) continue
      const g = drawn.list.find((x) => x.key === keyOf(run, state.by))
      if (!g) continue
      here.add(run.id)
      const d = globs.get(run.id) ?? { x: null, gone: 0 },
        to = place(m, v)
      if (d.x == null || still() || back() != null) d.x = to
      Object.assign(d, { run, v, s, to, g, slow: g.late != null && v > g.late, over: false, gone: 0 })
      globs.set(run.id, d)
    }
    for (const [id, d] of globs) {
      if (here.has(id)) continue
      d.over = true
      if (!drawn.list.includes(d.g)) globs.delete(id) // the peaks are others now
    }
    dirty = true
    head()
  }

  const pick =
    (key, { values }) =>
    (i) => {
      state[key] = values[i]
      seen.clear()
      globs.clear()
      build()
    }
  /** a tile for each peak: what is usual, and how many there are or are at work */
  const rate = (v) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v)} tok/s`
  /** the figure a peak is told by: what its height says, where that is live */
  const toldBy = (g) => {
    const n = busy.get(g.key)?.now ?? 0
    return state.size === 'tokens' ? rate(n) : state.size === 'agents' ? `${n} at work` : figure(g)
  }
  function legend() {
    keys.set(
      drawn.list.map((g, i) => {
        const on = [...globs.values()].filter((d) => !d.over && d.g === g),
          slow = on.some((d) => d.slow)
        return {
          name: g.name,
          value: toldBy(g),
          says: slow
            ? `${on.length} at work, slow`
            : live()
              ? `usually ${figure(g)}`
              : on.length
                ? `${on.length} at work`
                : `${count(g.n, 'run')} · ${often(g.share)}`,
          hue: hues[i],
          late: slow ? late : null,
          idle: idle(g),
        }
      }),
    )
  }
  const total = () => [...busy.values()].reduce((n, x) => n + x.now, 0)
  function turn() {
    turning = !turning
    panel.memory.save({ ...panel.memory.value, turning })
    head()
  }
  function head() {
    const live = [...globs.values()].filter((d) => !d.over),
      slow = live.filter((d) => d.slow).length,
      stats = [
        ['at work', String(state.size === 'agents' ? total() : live.length)],
        ['slow', String(slow), slow ? late : undefined],
        ...(state.size === 'tokens' ? [['writing', rate(total())]] : []),
        ['runs', drawn.sum.toLocaleString('en-US')],
      ]
    if (!timed) stats[1][0] = 'past usual'
    legend()
    const w = map.clientWidth,
      key = JSON.stringify([stats, w, state, turning, drawn.list.map((g) => g.name), hues])
    if (key === told) return
    told = key
    const i = work ? only() : null
    // it says whose they are, where it goes by what is selected
    panel.bar.scope(i == null ? 'all projects' : (work?.projects[i] ?? ''))
    panel.bar.set({
      controls: [
        { title: 'a peak for each', options: BY.names, on: BY.values.indexOf(state.by), pick: pick('by', BY) },
        { title: 'sized by', options: SIZE.names, on: SIZE.values.indexOf(state.size), pick: pick('size', SIZE) },
      ],
      stats,
      tools: [{ icon: TURN, title: 'turn slowly', on: turning, run: turn }],
    })
    panel.actions([{ name: 'Turn', title: 'turn slowly', on: turning, run: turn }])
    top.hidden = panel.el.clientHeight < 150
    top.innerHTML = panel.bar.present
      ? `<span>Runs by ${named}</span>`
      : stats.map(([a, b, c]) => `<span>${a} <b${c ? ` style="color:${c}"` : ''}>${esc(b)}</b></span>`).join('')
  }

  const spot = (d) => three.on(drawn.list.indexOf(d.g), d.x)
  /**
   * what is pointed at: a dot, or the peak in front
   * @returns {{ dot?: any, i?: number, x?: number }}
   */
  function under() {
    if (!pointer || held) return {}
    let dot = null,
      far = 13
    for (const d of set.running ? globs.values() : []) {
      if (d.over || !drawn.list.includes(d.g)) continue
      const p = spot(d),
        by = Math.hypot(p.x - pointer.x, p.y - pointer.y)
      if (by < far) [dot, far] = [d, by]
    }
    if (dot) return { dot, i: drawn.list.indexOf(dot.g) }
    return three.pick(pointer.x, pointer.y) ?? {}
  }
  const aboutPeak = (g, x) => {
    const v = m.whole ? Math.max(1, Math.round(amount(m, x))) : amount(m, x)
    return [
      `<b>${esc(g.name)}</b> · ${count(g.n, 'run')}, ${often(g.share)}`,
      `usually <b>${m.said(g.usual)}</b>`,
      `8 in 10 between ${m.said(g.from)} and ${m.said(g.to)}`,
      live() ? `now <b>${toldBy(g)}</b>` : '',
      g.late == null ? '' : `1 in 20 over ${m.said(g.late)}`,
      `${often(g.over(v))} ${timed ? 'took' : 'came to'} less than ${m.said(v)}`,
    ]
  }
  const aboutRun = ({ run, v, g, slow }) => [
    `<b>${esc(run.name ?? run.kind)}</b>`,
    esc([work.projects[run.p], run.kind, run.model].filter(Boolean).join(' · ')),
    `at work, <b>${m.said(v)}</b> so far`,
    `more than ${often(g.over(v))} of ${esc(g.name)}, usually ${m.said(g.usual)}`,
    slow ? `<span style="color:${late}">past where 19 in 20 end</span>` : '',
  ]
  /** @param {{ dot?: any, i?: number, x?: number }} on */
  function say({ dot, i, x }) {
    const lines = dot ? aboutRun(dot) : i != null ? aboutPeak(drawn.list[i], x) : null
    tip.hidden = !lines
    if (!lines) return
    const html = lines.filter(Boolean).join('<br>')
    if (tip.innerHTML !== html) tip.innerHTML = html
    const right = pointer.X + 16 + tip.offsetWidth < root.clientWidth - 4
    tip.style.left = `${Math.max(4, right ? pointer.X + 16 : pointer.X - 16 - tip.offsetWidth)}px`
    tip.style.top = `${Math.max(4, Math.min(root.clientHeight - tip.offsetHeight - 4, pointer.Y + 14))}px`
  }
  function draw() {
    const on = under(),
      { g, w, h } = over.clear()
    const i = on.i ?? tile
    if (i !== lit) {
      three.lit((lit = i))
      keys.light(i)
    }
    three.draw()
    if (drawn.list.length) {
      const moving = words(g, {
        w,
        h,
        three,
        m,
        scaled: set.scale,
        names: labels
          ? drawn.list.map((g, i) => ({ name: g.name, value: toldBy(g), hue: hues[i], idle: idle(g) }))
          : [],
        kept,
        solid: set.drawn === 'surface',
        dots: (set.running ? [...globs.values()] : [])
          .filter((d) => drawn.list.includes(d.g))
          .map((d) => ({ ...d, ...spot(d), near: d === on.dot })),
        late,
      })
      if (moving) gliding = true
    }
    pointed = !!on.dot || on.i != null
    say(on)
  }

  const place_ = (e) => {
    const { x, y } = panel.point(e, map),
      on = panel.point(e, root)
    return { x, y, X: on.x, Y: on.y }
  }
  panel.on(map, 'pointerdown', (e) => {
    if (e.button) return
    held = { ...place_(e), from: angle }
    map.setPointerCapture(e.pointerId)
  })
  panel.on(map, 'pointermove', (e) => {
    pointer = place_(e)
    if (held) {
      three.turn((angle = held.from - (pointer.x - held.x) * 0.006))
    }
    dirty = true
  })
  const release = () => {
    held = null
    dirty = true
  }
  panel.on(map, 'pointerup', release)
  panel.on(map, 'pointercancel', release)
  panel.on(map, 'pointerleave', () => {
    pointer = null
    dirty = true
  })
  panel.on(map, 'dblclick', () => {
    three.turn((angle = three.start()))
    dirty = true
  })
  // the browser may take its drawing away, and give it back with nothing on it
  panel.on(below, 'webglcontextlost', (e) => e.preventDefault())
  panel.on(below, 'webglcontextrestored', () => build())

  const read = async () => {
    work = await panel.still(panel.data.work())
    every = runsOf(work)
    ;({ runs, reading } = await along(set.measure))
  }
  /** the runs, with how much of a measure each has */
  async function along(measure) {
    if (feedOf('runs', measure) === 'work') return { runs: every, reading: false }
    const d = await panel.data.read('measure', { of: measure })
    return { runs: measured(every, d), reading: d.reading }
  }
  await read()
  panel.data.on('work', async () => {
    await read()
    build()
  })
  const heard = panel.data.watch('agents', (d) => {
      agents = d.agents
      alive = new Map(d.agents.map((a) => [a.id, a.a]))
      seat()
      if (state.size === 'agents') lift()
    }),
    shares = panel.data.watch('focus', (d) => {
      const first = !focus
      focus = d
      if (first && state.by !== 'work') build()
    })
  await Promise.all([heard.first, shares.first])
  build()
  panel.observe($('.sp-body'), () => keys.layout())
  panel.observe(map, () => {
    told = ''
    head()
    fit()
  })
  panel.react(
    () => panel.context.project,
    () => {
      globs.clear()
      build()
    },
  )
  panel.every(1000, seat)
  // looking back, the dots go with the clock; the peaks are made again each ten minutes of it
  let tens = null,
    then = null
  panel.frame((t) => {
    const dt = last ? Math.min(100, t - last) : 0,
      at = back(),
      ten = at == null ? null : Math.floor(at / 6e5)
    last = t
    if (ten !== tens) {
      tens = ten
      build()
    } else if (at !== then) {
      seat()
      lift()
    }
    then = at
    if (since !== Infinity) {
      since ??= t
      const k = still() ? 1 : Math.min(1, (t - since) / RISE)
      three.rise(1 - (1 - k) ** 3)
      if (k === 1) since = Infinity
      gliding = true
    }
    pace += ((turning && !held && !pointed ? 1 : 0) - pace) * (1 - Math.exp(-dt * 0.004))
    if (pace > 0.01 && angle != null) {
      three.turn((angle = (angle + (dt / (turnOf(set.speed) * 1000)) * 2 * Math.PI * pace) % (2 * Math.PI)))
      gliding = true
    }
    if (set.drawn === 'flow' && !still()) {
      // with what is written, all of it at once: by degrees, so it never starts forward
      const to = set.stirs === 'live' ? speedOf(total()) : 1
      flows += (to - flows) * (flows ? 1 - Math.exp(-dt * 0.001) : 1)
      three.run(dt * PACE[+set.pace - 1] * flows)
      gliding = true
    }
    if (!dirty && !(gliding && dt)) return
    dirty = gliding = false
    if (three.move(still() ? Infinity : dt)) gliding = true
    for (const [id, d] of globs) {
      if (d.over) {
        d.gone += still() || at != null ? 1 : dt / OFF
        if (d.gone >= 1) globs.delete(id)
        gliding = true
      } else if (Math.abs(d.to - d.x) > 0.0003) {
        d.x += (d.to - d.x) * (1 - Math.exp(-dt * 0.006))
        gliding = true
      }
    }
    draw()
  })

  /** other settings, with all that is up staying as it is: it turns on, and the peaks go on from where they are */
  function take(to, got) {
    const was = set,
      other = (...keys) => keys.some((k) => was[k] !== to[k])
    set = to
    settle()
    if (got) ({ runs, reading } = got)
    if (other('by')) state.by = set.by
    if (other('size')) state.size = set.size
    if (other('by', 'size', 'measure')) {
      seen.clear()
      globs.clear()
    }
    if (other('turning')) turning = set.turning && !still()
    three.zoom(set.zoom / 10)
    keys.side(side())
    told = ''
    dirty = true
    if (Object.keys(to).some((k) => !['zoom', 'speed', 'turning', 'pace'].includes(k) && other(k))) build()
    else head()
  }
  let asked = 0
  panel.changes((to) => {
    const mine = ++asked
    if (to.measure === set.measure) return take(to)
    // drawn as it was until what the runs have of the other measure is here
    along(to.measure).then((got) => {
      if (mine === asked) take(to, got)
    })
  })
}
