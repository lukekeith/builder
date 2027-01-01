// Run density: where finished runs lie by how long they worked and what they came to (tool calls, tokens, lines…), with
// the ones at work as dots moving over them. How usual a place is: lib/density.js. What is drawn: paint.js.
//
//   · hexagons  stronger the more runs are in one (the shades of the Token heatmap), or contours: lines that hold 20,
//               50, 80 and 95% of the runs
//   · a dot     a run at work. It goes right with time and up with what it does. Amber, with the way it came and its
//               kind: it is outside where 95% of the finished runs of its own kind lie, and past the middle one of them
//   · on a dashboard looking back it shows that moment: what was over by then, and what was at work
//
// Records: the work feed, the measure feed for anything but tool calls, and which agents are at work now (the agents
// feed).
import { feedOf } from '../../schema/datasets.js'
import { canvas } from '../../ui/chart/canvas/canvas.js'
import { INK, colorOf, fade } from '../../lib/palette.js'
import { ALL } from '../../lib/context.js'
import { STEPS } from '../../lib/heat.js'
import { esc, count } from '../../lib/text.js'
import { judge, MEASURES, measured, nOf, runsOf, sOf, split, usualOf, xOf, yOf } from '../../lib/density.js'
import { dots as paintDots, ground } from './paint.js'

const OFF = 0.9 // seconds one that is over takes to go
const span = (s) =>
  s < 60 ? `${Math.round(s)} s` : s < 5400 ? `${+(s / 60).toFixed(s < 600 ? 1 : 0)} min` : `${(s / 3600).toFixed(1)} h`
/** from and to; low: the first of them, said shorter */
const range = (list, say, low = say) => {
  const [a, b] = [say(Math.min(...list)), say(Math.max(...list))]
  return a === b ? a : `${low(Math.min(...list))} – ${b}`
}

export async function mount(panel) {
  const opt = (key) => panel.view.options.find((x) => x.key === key),
    values = (key) => opt(key).values,
    names = (key) => opt(key).names
  let set, hue, of, m, named // its settings, and what goes with them: they may become others while it is up
  const state = {},
    choice = (key) => {
      const o = panel.view.options.find((x) => x.key === key)
      return { values: o.values, names: (o.names ?? o.values).map((n) => n[0].toUpperCase() + n.slice(1)) }
    },
    KIND = choice('kind'),
    DRAWN = choice('drawn'),
    kindName = () => panel.view.options.find((x) => x.key === 'kind').names[KIND.values.indexOf(state.kind)]
  function settle(to) {
    set = to
    hue = colorOf(set.color)
    of = set.measure
    m = MEASURES[of]
    named = names('measure')[values('measure').indexOf(of)]
    Object.assign(state, { drawn: set.drawn, kind: set.kind })
  }
  settle(panel.options)
  panel.el.innerHTML = `<div class=rd style="--hue:${hue}"><div class=rd-top></div><div class=rd-map><canvas></canvas><canvas></canvas><div class=rd-none hidden></div></div><div class=rd-tip role=tooltip hidden></div></div>`
  const $ = (s) => panel.el.querySelector(s),
    root = $('.rd'),
    map = $('.rd-map'),
    top = $('.rd-top'),
    tip = $('.rd-tip'),
    none = $('.rd-none'),
    [under, over] = [...map.querySelectorAll('canvas')].map((el) => canvas(null, { el, look: 'over' })),
    calm = matchMedia('(prefers-reduced-motion: reduce)')

  let work = null,
    reading = false,
    runs = [],
    every = [], // the same, as the work feed has them
    alive = new Map(),
    past = [], // the finished runs shown
    bare = 0, // how many more had none of it
    usual = null,
    say = null, // how usual a run is, among its own kind
    at = null, // where things are as drawn
    globs = new Map(), // id → a dot
    pointer = null,
    moving = false,
    seen = 0,
    told = ''

  /** the moment the dashboard looks back at, or null while it is live */
  const back = () => (panel.clock.shared && panel.clock.live() - panel.clock.now() > 60000 ? panel.clock.now() : null),
    moment = () => back() ?? Date.now(),
    shown = (r) => state.kind === 'all' || r.kind === kindName()

  function now() {
    const project = panel.data.project(),
      p = project && project !== ALL ? work.ids.indexOf(project) : null
    return split(p == null ? runs : runs.filter((r) => r.p === p), moment(), { alive, days: +set.period })
  }
  /** what is over, drawn: when it has changed, not as the dots move */
  function drawGround() {
    if (!work) return
    const { past: all, none: without } = now()
    bare = without.filter(shown).length
    say = judge(all, m)
    past = all.filter(shown)
    usual = usualOf(past)
    const { g, w, h } = under.clear()
    at = ground(g, { w, h, past, m, drawn: state.drawn, totals: set.totals, hue })
    none.hidden = past.length > 0
    none.textContent = reading
      ? 'Still being counted for the first time'
      : `No finished runs of ${kindName()}${of === 'tool-calls' ? '' : ` with ${named}`} in the last ${set.period} days`
    for (const d of globs.values()) d.placed = false
    seat()
  }
  /** the dots, each told where to be */
  function seat() {
    if (!work || !at) return
    const live = set.running ? now().live.filter((l) => shown(l.run)) : [],
      here = new Set()
    for (const { run, s, n, path } of live) {
      if (of === 'spend' && run.session && !n) continue // it says what it cost when it ends
      here.add(run.id)
      const d = globs.get(run.id) ?? { placed: false },
        to = { x: at.left + xOf(s) * at.pw, y: at.up + (1 - yOf(n, m)) * at.ph },
        how = say(run.kind, s, n)
      if (!d.placed || calm.matches || back() != null) Object.assign(d, to)
      Object.assign(d, {
        run,
        kind: run.kind,
        s,
        n,
        path,
        to,
        how,
        odd: !!how?.odd,
        gone: 0,
        over: false,
        placed: true,
      })
      globs.set(run.id, d)
    }
    for (const [id, d] of globs) if (!here.has(id)) d.over = true
    moving = true
    head()
  }

  function head() {
    const live = [...globs.values()].filter((d) => !d.over),
      odd = live.filter((d) => d.odd).length
    const stats = [
      ...(set.running
        ? [
            ['at work', String(live.length)],
            ['unusual', String(odd), odd ? 'var(--amber-soft)' : undefined],
          ]
        : []),
      ...(past.length
        ? [['usually', `${span(usual.s)} · ${of === 'tool-calls' ? count(usual.n, 'call') : m.said(usual.n)}`]]
        : []),
      ['runs', past.length.toLocaleString('en-US')],
      ...(bare && m.whole ? [['had none', bare.toLocaleString('en-US')]] : []),
    ]
    const w = map.clientWidth,
      key = [JSON.stringify(stats), w, state.kind, state.drawn].join()
    if (key === told) return
    told = key
    panel.bar.set({
      controls: [
        { title: 'drawn as', options: DRAWN.names, on: DRAWN.values.indexOf(state.drawn), pick: pick('drawn', DRAWN) },
        {
          title: 'the kind of work',
          options: KIND.names,
          on: KIND.values.indexOf(state.kind),
          pick: pick('kind', KIND),
        },
      ],
      stats,
    })
    top.hidden = panel.el.clientHeight < 180
    top.innerHTML =
      (panel.bar.present
        ? w > 420
          ? `<span>${named}, by working time</span>`
          : ''
        : stats
            .slice(0, w < 420 ? 2 : w < 600 ? 4 : 5)
            .map(([a, b, c]) => `<span>${a} <b${c ? ` style="color:${c}"` : ''}>${esc(b)}</b></span>`)
            .join('')) +
      `<div class=key>${
        state.drawn === 'hexagons'
          ? `<span>fewer</span>${STEPS.slice(1)
              .map((s) => `<i style="opacity:${s}"></i>`)
              .join('')}<span>more</span>`
          : `<span>${w > 460 ? 'lines hold 20, 50, 80 and 95% of runs' : 'outer line: 95%'}</span>`
      }</div>`
  }
  const pick =
    (key, { values }) =>
    (i) => {
      state[key] = values[i]
      globs = new Map()
      drawGround()
    }

  const nearest = () => {
    let best = null,
      far = 14
    for (const d of pointer ? globs.values() : []) {
      const by = Math.hypot(d.x - pointer.x, d.y - pointer.y)
      if (!d.over && by < far) [best, far] = [d, by]
    }
    return best
  }
  function draw() {
    const { g, w } = over.clear()
    if (!at) return
    const near = nearest()
    paintDots(g, at, [...globs.values()], { w, near })
    point(g, near)
  }
  const aboutRun = ({ run, s, n, how, odd }) =>
    [
      `<b>${esc(run.name ?? run.kind)}</b>`,
      esc([work.projects[run.p], run.kind, run.model].filter(Boolean).join(' · ')),
      `at work <b>${span(s)}</b>, <b>${m.said(n)}</b>`,
      !n
        ? ''
        : !how
          ? `too few finished runs of ${run.kind} to say what is usual`
          : s > how.usual.s
            ? `longer than <b>${Math.min(99, Math.floor(how.over * 100))}%</b> of ${run.kind}, usually ${span(how.usual.s)}`
            : `${run.kind}: usually ${span(how.usual.s)}`,
      odd ? '<span class=odd>outside where 95% of its kind lie</span>' : '',
    ].filter(Boolean)
  const aboutCell = ({ runs: of }) => [
    `<b>${count(of.length, 'run')}</b> · ${((of.length / past.length) * 100).toFixed(1)}%`,
    `${range(
      of.map((r) => r.s),
      span,
    )} · ${range(
      of.map((r) => r.n),
      m.said,
      m.tick,
    )}`,
    ...of.slice(-3).map((r) => `<span class=nm>${esc(r.name ?? r.kind)}</span>`),
    of.length > 3 ? `and ${of.length - 3} more` : '',
  ]
  function aboutPlace(x, y) {
    const q = at.field.share(x, y)
    return [
      `${span(sOf(x))} · ${m.said(m.whole ? Math.max(1, nOf(y, m)) : nOf(y, m))}`,
      q ? `among the most usual <b>${q * 100}%</b> of runs` : 'fewer than 1 run in 20 lies out here',
    ]
  }
  function point(g, near) {
    let lines = null
    const x = pointer && pointer.x - at.left,
      y = pointer && pointer.y - at.up
    if (near) lines = aboutRun(near)
    else if (pointer && past.length && x >= 0 && y >= 0 && x <= at.pw && y <= at.ph) {
      if (state.drawn === 'contours') lines = aboutPlace(x / at.pw, 1 - y / at.ph)
      else {
        const c = at.cellAt(x, y)
        if (c) {
          g.save()
          g.translate(at.left, at.up)
          at.outline(g, c)
          g.strokeStyle = fade(INK.bright, 0.7)
          g.lineWidth = 1.5
          g.stroke()
          g.restore()
          lines = aboutCell(c)
        }
      }
    }
    tip.hidden = !lines
    if (!lines) return
    const html = lines.filter(Boolean).join('<br>')
    if (tip.innerHTML !== html) tip.innerHTML = html
    const right = pointer.X + 16 + tip.offsetWidth < root.clientWidth - 4
    tip.style.left = `${Math.max(4, right ? pointer.X + 16 : pointer.X - 16 - tip.offsetWidth)}px`
    tip.style.top = `${Math.max(4, Math.min(root.clientHeight - tip.offsetHeight - 4, pointer.Y + 14))}px`
  }
  panel.on(map, 'pointermove', (e) => {
    const { x, y } = panel.point(e, map),
      on = panel.point(e, root)
    pointer = { x, y, X: on.x, Y: on.y }
    moving = true
  })
  panel.on(map, 'pointerleave', () => {
    pointer = null
    moving = true
  })

  const read = async () => {
    work = await panel.still(panel.data.work())
    every = runsOf(work)
    ;({ runs, reading } = await along(of))
  }
  /** the runs, with how much of a measure each has */
  async function along(of) {
    if (feedOf('runs', of) === 'work') return { runs: every, reading: false }
    const d = await panel.data.read('measure', { of })
    return { runs: measured(every, d), reading: d.reading }
  }
  let asked = 0
  // other settings: drawn as it was until what the runs have of another measure is here
  panel.changes(async (to) => {
    const mine = ++asked,
      got = to.measure === of ? null : await along(to.measure)
    if (mine !== asked) return
    if (got) ({ runs, reading } = got)
    const moved = of !== to.measure || state.kind !== to.kind || state.drawn !== to.drawn
    settle(to)
    root.style.setProperty('--hue', hue)
    if (moved) globs = new Map()
    told = ''
    drawGround()
  })
  await read()
  panel.data.on('work', async () => {
    await read()
    drawGround()
  })
  const heard = panel.data.watch('agents', (d) => {
    alive = new Map(d.agents.map((a) => [a.id, a.a]))
    seat()
  })
  await heard.first
  panel.observe(map, drawGround)
  drawGround()
  panel.react(
    () => panel.context.project,
    () => {
      globs = new Map()
      drawGround()
    },
  )
  panel.every(1000, seat)
  // looking back, the dots go with the clock; what is over is drawn again each ten minutes of it
  let tens = null,
    last = null
  panel.frame((t) => {
    const dt = seen ? Math.min(0.1, (t - seen) / 1000) : 0,
      then = back(),
      ten = then == null ? null : Math.floor(then / 6e5)
    seen = t
    if (ten !== tens) {
      tens = ten
      drawGround()
    } else if (then !== last) seat()
    last = then
    if (!moving) return
    moving = false
    for (const [id, d] of globs) {
      if (d.over) {
        d.gone += calm.matches || then != null ? 1 : dt / OFF
        if (d.gone >= 1) globs.delete(id)
        moving = true
      }
      const by = 1 - Math.exp(-dt * 6)
      if (Math.hypot(d.to.x - d.x, d.to.y - d.y) > 0.2) {
        d.x += (d.to.x - d.x) * by
        d.y += (d.to.y - d.y) * by
        moving = true
      }
    }
    draw()
  })
}
