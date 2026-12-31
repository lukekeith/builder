// Spread: how long each kind of run takes, or what it comes to, as humps standing one behind another. Where a hump is
// says what is usual, how wide it is how much that varies, how large it is how many runs there were (lib/spread.js).
// The humps are Three.js's (scene.js); the words, the lines to them and the dots are drawn over them (words.js).
//
//   · a dot    a run at work, on the hump of its kind. It goes right as it works, and takes the color of the slow tail
//              once it is past where 19 in 20 of them end
//   · drag     turns it; a double click turns it back
//   · on a dashboard looking back it shows that moment: what was over by then, and what was at work
//
// Records: the work feed, the measure feed for anything but working time and tool calls, which agents are at work now
// (the agents feed), and the focus feed, so that a project has the color it has in the Bar view.
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { INK, colorOf } from '../../lib/palette.js'
import { ALL } from '../../lib/context.js'
import { huesOf, ranked, REST } from '../../lib/bars.js'
import { WORK } from '../../lib/work.js'
import { count, esc } from '../../lib/text.js'
import { measured, runsOf, split } from '../../lib/density.js'
import { amount, heightAt, place, spread, SPREADS, STEPS } from '../../lib/spread.js'
import { Nothing } from '../../lib/panel.js'
import { scene } from './scene.js'
import { footOf, inside, outline, words } from './words.js'

const RISE = 700, // ms the humps take to stand up, the first time
  OFF = 900 // ms a dot whose run is over takes to go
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
  const set = panel.options,
    m = SPREADS[set.measure],
    timed = set.measure === 'active-time',
    state = { by: set.by, size: set.size },
    choice = (key) => {
      const o = panel.view.options.find((x) => x.key === key)
      return { values: o.values, names: o.names.map((n) => n[0].toUpperCase() + n.slice(1)), said: o.names }
    },
    BY = choice('by'),
    SIZE = choice('size'),
    named = choice('measure').said[choice('measure').values.indexOf(set.measure)],
    late = colorOf(set.late)
  panel.el.innerHTML = `<div class=sp><div class=sp-top></div><div class=sp-map><canvas></canvas><canvas></canvas><div class=sp-none hidden></div></div><div class=sp-tip role=tooltip hidden></div></div>`
  const $ = (s) => panel.el.querySelector(s),
    root = $('.sp'),
    map = $('.sp-map'),
    top = $('.sp-top'),
    tip = $('.sp-tip'),
    none = $('.sp-none'),
    [below, above] = map.querySelectorAll('canvas'),
    over = canvas(null, { el: above, look: 'over' }),
    calm = matchMedia('(prefers-reduced-motion: reduce)')
  let three
  try {
    three = scene(below)
  } catch {
    throw new Nothing('This browser can’t draw in 3D: WebGL is off or not there.')
  }
  panel.cleanup(() => three.dispose())

  let work = null,
    reading = false,
    runs = [],
    alive = new Map(),
    focus = null,
    drawn = { list: [], sum: 0 }, // the humps, the first at the back
    hues = [], // the color each is told by
    shapes = [], // each as it is on the screen, for the pointer
    pointer = null,
    held = null, // where it was taken hold of, to turn it
    lit = -1,
    since = null, // when the humps began to stand up
    last = 0,
    dirty = true,
    told = '',
    angle = [0, three.start(set.depth)]
  const globs = new Map() // id → a dot

  const back = () => (panel.clock.shared && panel.clock.live() - panel.clock.now() > 60000 ? panel.clock.now() : null)
  function now() {
    const project = panel.data.project(),
      p = project && project !== ALL ? work.ids.indexOf(project) : null
    return split(p == null ? runs : runs.filter((r) => r.p === p), back() ?? Date.now(), { alive, days: +set.period })
  }
  const nameOf = (key) => (state.by === 'project' && key !== REST ? work.projects[key] : null),
    keyOf = (run) => {
      const key = { work: run.kind, project: run.p, model: run.model }[state.by]
      return drawn.list.some((g) => g.key === key) ? key : REST
    }

  /** each hump's own color, and what it is at every place along it */
  function paint(list) {
    const from = colorOf(set.color),
      to = colorOf(set.to),
      names = list.filter((g) => g.key !== REST).sort((a, b) => b.n - a.n),
      all = ranked(focus?.[90]?.rows ?? [], { by: state.by, measure: 'tokens' }).list.map((g) => g.key),
      own = huesOf(
        state.by,
        all,
        names.map((g) => g.name),
      )
    hues = list.map((g) => {
      if (g.key === REST) return INK.queued
      if (set.colors === 'own') return state.by === 'work' && !WORK[g.key] ? INK.sky : own(g.name)
      if (set.colors === 'blend') return mix(from, to, place(m, g.usual))
      // one color, in steps: lighter, the fewer runs
      return mix(from, INK.text, (names.indexOf(g) / Math.max(1, names.length)) * 0.62)
    })
    return list.map((g, i) => {
      const end = set.tail && g.late != null ? place(m, g.late) : 2
      return Array.from({ length: STEPS + 1 }, (_, k) => {
        const x = k / STEPS
        if (x > end) return late
        return set.colors === 'blend' && g.key !== REST ? mix(from, to, x) : hues[i]
      })
    })
  }
  function build() {
    if (!work) return
    const past = now().past
    drawn = spread(past, { by: state.by, measure: set.measure, most: +set.most, size: state.size })
    for (const g of drawn.list) g.name = nameOf(g.key) ?? g.name
    // the tallest at the back, or it would hide the rest
    const tall = (g) => Math.max(...g.curve)
    drawn.list.sort((a, b) => tall(b) - tall(a))
    const colors = paint(drawn.list)
    three.show(
      drawn.list.map((g, i) => ({
        curve: g.curve,
        hues: colors[i],
        tall: tall(g),
        end: set.tail && g.late != null ? place(m, g.late) : 2,
      })),
      { ticks: m.ticks.map((t) => place(m, t)), drawn: set.drawn, depth: set.depth },
    )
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
    three.fit({ w, h, foot: footOf(w, h, set.labels) })
    shape()
  }
  function shape() {
    shapes = drawn.list.map((_, i) => outline(three, drawn.list, i))
    dirty = true
  }

  /** the dots, each told where along its hump to be */
  function seat() {
    if (!work) return
    const live = set.running && drawn.list.length ? now().live : [],
      here = new Set()
    for (const { run, s, n } of live) {
      // it says what it cost when it ends; and one with nothing yet has no place on this scale
      const v = timed ? s : n
      if (!v || (set.measure === 'spend' && run.session)) continue
      const g = drawn.list.find((x) => x.key === keyOf(run))
      if (!g) continue
      here.add(run.id)
      const d = globs.get(run.id) ?? { x: null, gone: 0 },
        to = place(m, v)
      if (d.x == null || calm.matches || back() != null) d.x = to
      Object.assign(d, { run, v, s, to, g, slow: g.late != null && v > g.late, over: false, gone: 0 })
      globs.set(run.id, d)
    }
    for (const [id, d] of globs) {
      if (here.has(id)) continue
      d.over = true
      if (!drawn.list.includes(d.g)) globs.delete(id) // the humps are others now
    }
    dirty = true
    head()
  }

  const pick =
    (key, { values }) =>
    (i) => {
      state[key] = values[i]
      globs.clear()
      build()
    }
  function head() {
    const live = [...globs.values()].filter((d) => !d.over),
      slow = live.filter((d) => d.slow).length,
      stats = [
        ...(set.running
          ? [
              ['at work', String(live.length)],
              ['slow', String(slow), slow ? late : undefined],
            ]
          : []),
        ['runs', drawn.sum.toLocaleString('en-US')],
      ]
    if (!timed && set.running) stats[1][0] = 'past usual'
    const w = map.clientWidth,
      names = set.labels && footOf(w, map.clientHeight, true) > 40,
      key = JSON.stringify([stats, w, names, state, drawn.list.map((g) => g.name), hues])
    if (key === told) return
    told = key
    panel.bar.set({
      controls: [
        { title: 'a hump for each', options: BY.names, on: BY.values.indexOf(state.by), pick: pick('by', BY) },
        { title: 'sized by', options: SIZE.names, on: SIZE.values.indexOf(state.size), pick: pick('size', SIZE) },
      ],
      stats,
    })
    top.hidden = panel.el.clientHeight < 150
    // no room for the names under the humps: they are said here
    const legend =
      names || !set.labels
        ? ''
        : drawn.list.map((g, i) => `<span><i style="background:${hues[i]}"></i>${esc(g.name)}</span>`).join('')
    top.innerHTML =
      (panel.bar.present
        ? `<span>Runs by ${named}</span>`
        : stats.map(([a, b, c]) => `<span>${a} <b${c ? ` style="color:${c}"` : ''}>${esc(b)}</b></span>`).join('')) +
      legend
  }

  const spot = (d) => three.at(drawn.list.indexOf(d.g), d.x, heightAt(d.g, d.x))
  /**
   * what is pointed at: a dot, or the hump in front
   * @returns {{ dot?: any, i?: number, x?: number }}
   */
  function under() {
    if (!pointer || held) return {}
    let dot = null,
      far = 13
    for (const d of globs.values()) {
      if (d.over || !drawn.list.includes(d.g)) continue
      const p = spot(d),
        by = Math.hypot(p.x - pointer.x, p.y - pointer.y)
      if (by < far) [dot, far] = [d, by]
    }
    if (dot) return { dot, i: drawn.list.indexOf(dot.g) }
    for (let i = shapes.length - 1; i >= 0; i--) {
      const x = inside(shapes[i], pointer.x, pointer.y)
      if (x != null) return { i, x }
    }
    return {}
  }
  const often = (v) => `${v < 0.01 ? 'under 1' : Math.round(v * 100)}%`
  const aboutHump = (g, x) => {
    const v = m.whole ? Math.max(1, Math.round(amount(m, x))) : amount(m, x)
    return [
      `<b>${esc(g.name)}</b> · ${count(g.n, 'run')}, ${often(g.share)}`,
      `usually <b>${m.said(g.usual)}</b>`,
      `8 in 10 between ${m.said(g.from)} and ${m.said(g.to)}`,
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
    const lines = dot ? aboutRun(dot) : i != null ? aboutHump(drawn.list[i], x) : null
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
    if ((on.i ?? -1) !== lit) three.lit((lit = on.i ?? -1))
    three.draw()
    if (drawn.list.length)
      words(g, {
        w,
        h,
        three,
        m,
        list: drawn.list,
        hues,
        labels: set.labels,
        dots: [...globs.values()]
          .filter((d) => drawn.list.includes(d.g))
          .map((d) => ({ ...d, ...spot(d), near: d === on.dot })),
        late,
      })
    say(on)
  }

  const place_ = (e) => {
    const { x, y } = panel.point(e, map),
      on = panel.point(e, root)
    return { x, y, X: on.x, Y: on.y }
  }
  panel.on(map, 'pointerdown', (e) => {
    if (e.button || set.depth === 'none') return
    held = { ...place_(e), from: angle }
    map.setPointerCapture(e.pointerId)
  })
  panel.on(map, 'pointermove', (e) => {
    pointer = place_(e)
    if (held) {
      angle = three.turn(held.from[0] - (pointer.x - held.x) * 0.005, held.from[1] + (pointer.y - held.y) * 0.005)
      shape()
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
    angle = three.turn(0, three.start(set.depth))
    shape()
  })
  // the browser may take its drawing away, and give it back with nothing on it
  panel.on(below, 'webglcontextlost', (e) => e.preventDefault())
  panel.on(below, 'webglcontextrestored', () => build())

  const read = async () => {
    work = await panel.still(panel.data.work())
    runs = runsOf(work)
    if (timed || set.measure === 'tool-calls') return
    const d = await panel.data.read('measure', { of: set.measure })
    reading = d.reading
    runs = measured(runs, d)
  }
  await read()
  panel.data.on('work', async () => {
    await read()
    build()
  })
  const heard = panel.data.watch('agents', (d) => {
      alive = new Map(d.agents.map((a) => [a.id, a.a]))
      seat()
    }),
    shares = panel.data.watch('focus', (d) => {
      const first = !focus
      focus = d
      if (first && state.by !== 'work') build()
    })
  await Promise.all([heard.first, shares.first])
  three.turn(...angle)
  build()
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
  // looking back, the dots go with the clock; the humps are made again each ten minutes of it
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
    } else if (at !== then) seat()
    then = at
    if (since !== Infinity) {
      since ??= t
      const k = calm.matches ? 1 : Math.min(1, (t - since) / RISE)
      three.rise(1 - (1 - k) ** 3)
      if (k === 1) since = Infinity
      shape()
    }
    if (!dirty) return
    dirty = false
    for (const [id, d] of globs) {
      if (d.over) {
        d.gone += calm.matches || at != null ? 1 : dt / OFF
        if (d.gone >= 1) globs.delete(id)
        dirty = true
      } else if (Math.abs(d.to - d.x) > 0.0003) {
        d.x += (d.to - d.x) * (1 - Math.exp(-dt * 0.006))
        dirty = true
      }
    }
    draw()
  })
}
