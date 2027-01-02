// Token monitor: the tokens being written, as they land — or over a period, in bars — with the figures that matter and
// a heatmap of when, in one row under the chart; in a panel taller than it is wide, one under the other
// (docs/specs/2026-12-30-treemap-tokens-design.md).
//
//   · Live        tokens a second over the minute before, as the Tokens a second KPI counts them, for five minutes
//   · a period    the last hour by the minute, 24 hours by the hour, 7 and 30 days by the day, 90 days by the week
//   · divided by  project, kind of work or model — or not
//   · figures now · the average · how much was above it · in all. The highest and lowest are the ends of their ranges
//     (of
//                 the bars that are over and had any: a night off is not the lowest)
//   · range in a figure with room for it, under its value: a line for the highest, one for the lowest, and its own
//     between
//   · heatmap     ten minutes a cell for a day or less; an hour a cell for more
//   · chart       a line over a field of dots, as a stock's is; or over a tint, or bars
//   · against the average, or a target for a work day: a line across, one colour above it and another below. Neither
//     is
//                 good or bad. A target is scaled to what a point is (an hour: an eighth of the day's; a week: five
//                 days')
// Output tokens: a reply's are counted when it is finished. The monitor's figures: monitor/reports/tokens.mjs.
//
//   · the line between them and the chart is dragged to give either more room, and the panel keeps it; a double click
//     puts
//                 it back. What they show follows their size (lib/tiles.js)
//   · either can be left out, and the other has the room; without both it is the chart alone
//   · side the figures and the heatmap go under the chart, over it, or to its left or right, one under the other
//     there
//
// ?period=live|hour|1|7|30|90 ; ?by=none|project|work|model ; ?side=bottom|top|left|right ; ?kpis=on|off ;
// ?heatmap=on|off ;
// ?chart=dots|line|bars ; ?base=average|target|none ; ?target=3M ; ?above=<colour> ; ?below=<colour>
import { canvas, ratio } from '../../ui/chart/canvas/canvas.js'
import { fmt } from '../../lib/kpi.js'
import { INK, colorOf as named } from '../../lib/palette.js'
import { rangeOf } from '../../lib/buckets.js'
import { colorOf } from '../../lib/work.js'
import { arrange, held } from '../../lib/tiles.js'
import { esc } from '../../lib/text.js'
import { PERIODS as DAYS } from '../../schema/units.js'
import { charted } from './chart.js'
import { heated } from './heat.js'

export async function mount(panel) {
  const S = {} // what changes while it is on show, and more than one of its files reads
  const app = panel.el
  /** @type {any[][]} */
  const PERIODS = [
    ['live', 'Live', 'the last five minutes'],
    ['hour', '1 hour', 'the last hour'],
    ...DAYS.map(([days, name]) => [String(days), name, `the last ${name}`]),
  ]
  const BY = [
    ['none', 'all'],
    ['project', 'project'],
    ['work', 'type of work'],
    ['model', 'model'],
  ]
  const stateOf = (set) => ({ ...set, above: named(set.above), below: named(set.below) }),
    state = stateOf(panel.options)
  // what a point is of a work day of eight hours
  const SHARE = { live: 1 / 28800, minute: 1 / 480, hour: 1 / 8, day: 1, week: 5 }
  const ONE = INK.blue,
    REST = INK.edge,
    TOP = 6,
    SPAN = 5 * 60000,
    BEHIND = 6000 // the chart is drawn this far behind, so its next point is known by the time it slides in

  app.innerHTML = `<div class=tk><div class=tk-body>
  <div class=tk-chart><div class=tk-names></div><canvas></canvas><div class=tk-none hidden></div></div><div class=tk-grip role=separator tabindex=0 aria-label="the size of the KPIs and the heatmap" title="drag to resize · double click to put it back"></div>
  <div class=tk-row><div class=tk-figs></div><div class=tk-heat><canvas></canvas></div></div></div><div class=tk-tip role=tooltip hidden></div></div>`
  const $ = (s) => app.querySelector(s),
    root = $('.tk'),
    body = $('.tk-body'),
    chart = $('.tk-chart'),
    names = $('.tk-names'),
    none = $('.tk-none'),
    row = $('.tk-row'),
    grip = $('.tk-grip'),
    figs = $('.tk-figs'),
    heat = $('.tk-heat'),
    tip = $('.tk-tip')
  const onChart = canvas(null, { el: chart.querySelector('canvas'), look: 'over' }),
    onHeat = canvas(null, { el: heat.querySelector('canvas'), look: 'over' })

  S.past = null

  S.now = null
  const n = (v) => fmt('count', v),
    rate = (v) => `${v > 0 && v < 10 ? v.toFixed(1) : n(Math.round(v))}/s`,
    clock = (t, s = false) =>
      new Date(t).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        ...(s ? { second: '2-digit' } : null),
      })
  const live = () => state.period === 'live',
    added = (rows, len) => {
      const out = new Array(len).fill(0)
      for (const r of rows)
        r.v.forEach((v, i) => {
          out[i] += v
        })
      return out
    }
  /** what is drawn: each thing with its colour, the largest first, those past the sixth as one */
  function series() {
    const from = live() ? S.now?.rows : S.past?.periods[state.period]?.rows
    if (!from) return null
    const len = live()
      ? Math.max(
          0,
          ...Object.values(from)
            .flat()
            .map((r) => r.v.length),
        )
      : S.past.periods[state.period].at.length
    if (state.by === 'none') return [{ name: 'all', c: ONE, v: added(from.project, len) }]
    const all = from[state.by],
      out = all.slice(0, TOP).map((r, i) => ({ ...r, c: colorOf(state.by, r.name, i) }))
    if (all.length > TOP) out.push({ name: `${all.length - TOP} more`, c: REST, v: added(all.slice(TOP), len) })
    return out
  }
  /** the bars that are over and had any: [value, when it was] */
  const whole = (p) =>
    added(p.rows.project, p.at.length)
      .slice(0, -1)
      .map((v, i) => [v, p.at[i]])
      .filter(([v]) => v > 0)
  const recent = () => {
    const xs = added(S.now.rows.project, 184).slice(-SPAN / S.now.step)
    return xs.map((v, i) => [v, S.now.end - (xs.length - 1 - i) * S.now.step]).filter(([v]) => v > 0)
  }
  const mean = (some) => (some.length ? some.reduce((a, [v]) => a + v, 0) / some.length : null)
  /** what the chart is held against: { v, name } — or null. A target not set yet is the average */
  function against() {
    if (state.base === 'none' || (live() ? !S.now : !S.past)) return null
    if (state.base === 'target' && state.target)
      return { v: state.target * SHARE[live() ? 'live' : S.past.periods[state.period].by], name: 'target' }
    const v = mean(live() ? recent() : whole(S.past.periods[state.period]))
    return v ? { v, name: 'average' } : null
  }
  /** the colour of a value: by the side it is on of what it is held against */
  const sideOf = (v, b) => (b == null ? ONE : v >= b ? state.above : state.below)
  /** how much of it was above that: a tile, after the average */
  function above(some, unit) {
    const b = against()
    return b
      ? [
          [
            `Above ${b.name}`,
            !some.length
              ? '—'
              : live()
                ? `${Math.round((some.filter(([v]) => v >= b.v).length / some.length) * 100)}%`
                : `${some.filter(([v]) => v >= b.v).length} of ${some.length}`,
            b.name === 'target'
              ? `${live() ? rate(b.v) : n(Math.round(b.v))} ${live() ? '' : `a ${unit}`}`
              : live()
                ? 'of the time'
                : `${unit}s`,
            !some.length
              ? null
              : live()
                ? within(
                    some.filter(([v]) => v >= b.v).length / some.length,
                    0,
                    1,
                    (v) => `${Math.round(v * 100)}%`,
                    state.above,
                  )
                : within(some.filter(([v]) => v >= b.v).length, 0, some.length, String, state.above),
          ],
        ]
      : []
  }
  /** where a figure is between the least and the most it could have been: what its scale shows */
  const within = (v, lo, hi, say, c) =>
    hi > lo ? { at: Math.max(0, Math.min(1, (v - lo) / (hi - lo))), lo: say(lo), hi: say(hi), v: say(v), c } : null
  /** the figures: [name, value, what is said under it, where it is in its range — if it has one] */
  function figures() {
    const cur = S.now ? added(S.now.rows.project, 184).at(-1) : null,
      lately = S.now ? recent().map(([v]) => v) : [],
      out = [
        [
          'Now',
          cur == null ? '—' : rate(cur),
          'last minute',
          cur != null && lately.length
            ? within(
                cur,
                Math.min(cur, ...lately),
                Math.max(cur, ...lately),
                rate,
                sideOf(
                  cur,
                  state.base === 'none'
                    ? null
                    : state.base === 'target' && state.target
                      ? state.target * SHARE.live
                      : mean(recent()),
                ),
              )
            : null,
        ],
      ]
    if (live()) {
      if (!S.now) return out
      const some = recent(),
        hi = some.reduce((a, b) => (b[0] > a[0] ? b : a), [0]),
        lo = some.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity])
      return [
        ...out,
        [
          'Average',
          some.length ? rate(mean(some)) : '—',
          'while at work',
          some.length ? within(mean(some), lo[0], hi[0], rate, sideOf(mean(some), against()?.v)) : null,
        ],
        ...above(some),
        ['In all', n(S.now.landed), 'in five minutes'],
      ]
    }
    const p = S.past?.periods[state.period]
    if (!p) return out
    const xs = added(p.rows.project, p.at.length),
      over = whole(p),
      hi = over.reduce((a, b) => (b[0] > a[0] ? b : a), [0]),
      lo = over.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity])
    return [
      ...out,
      [
        `Average ${p.by}`,
        over.length ? n(Math.round(over.reduce((a, [v]) => a + v, 0) / over.length)) : '—',
        `of ${over.length} with any`,
        over.length
          ? within(mean(over), lo[0], hi[0], (v) => n(Math.round(v)), sideOf(mean(over), against()?.v))
          : null,
      ],
      ...above(over, p.by),
      ['In all', n(xs.reduce((a, b) => a + b, 0)), PERIODS.find(([k]) => k === state.period)[2].replace('the ', '')],
    ]
  }

  /** a canvas as big as its box, with nothing on it */
  const cleared = (c) => {
    const at = c.clear()
    at.g.font = '11px system-ui, sans-serif'
    return at
  }
  /**
   * a column of the dots, drawn once for each colour and size: thousands of them a frame would be too many to draw one
   * by one
   */
  const strips = new Map()
  function strip(c, GAP, rows, far) {
    const k = `${c}|${GAP}|${rows}|${Math.round(far)}`,
      had = strips.get(k)
    if (had) return had
    if (strips.size > 60) strips.clear()
    const d = ratio(),
      el = document.createElement('canvas'),
      g = el.getContext('2d')
    el.width = GAP * d
    el.height = Math.max(1, rows) * GAP * d
    g.scale(d, d)
    g.fillStyle = c
    for (let i = 0; i < rows; i++) {
      const near = 1 - Math.min(1, (i * GAP) / Math.max(40, far)),
        r = 1.05 * near ** 0.9
      if (r < 0.18) break
      g.globalAlpha = 0.2 + 0.6 * near
      g.beginPath()
      g.arc(GAP / 2, (i + 0.5) * GAP, r, 0, 6.2832)
      g.fill()
    }
    strips.set(k, el)
    return el
  }
  S.pointer = null
  S.plot = null

  S.C = null

  S.high = 0 // what is divided how · the chart as drawn · the top of the live scale, which eases to where it should be
  const { drawChart } = charted(S, {
    state,
    ONE,
    SPAN,
    BEHIND,
    onChart,
    n,
    rate,
    clock,
    live,
    added,
    against,
    cleared,
    strip,
  })

  S.H = null // the heatmap as drawn: a cell → its moment and its tokens
  const { drawHeat } = heated(S, { state, ONE, onHeat, cleared })

  // how big the bar has been dragged to be, as a share of the panel: under or over the chart (high), and beside it
  // (wide). A panel keeps it (panel.memory)
  const share = { high: null, wide: null, ...(panel.memory.value?.share ?? null) }
  let B0 = null // the bar as laid out: { axis, total, size }
  /** the size of the bar, and what there is room for in it (lib/tiles.js) → how many figures */
  function layout() {
    const W = body.clientWidth,
      Hh = body.clientHeight,
      beside = (state.side === 'left' || state.side === 'right') && W >= 420,
      small = Hh < (beside ? 110 : 170) || W < 200 || (!state.kpis && !state.heatmap)
    row.hidden = grip.hidden = small
    root.classList.toggle('beside', beside)
    for (const s of ['top', 'left', 'right']) root.classList.toggle(s, state.side === s && (s === 'top' || beside))
    if (small) return 0
    const both = state.kpis && state.heatmap,
      axis = beside ? 'wide' : 'high',
      total = beside ? W : Hh
    // until it is dragged: beside the chart a column; under it a band, higher in a panel that is taller than it is
    // wide, for the two one over the other
    const usual = beside
      ? Math.max(Math.min(240, W * 0.45), Math.min(340, W * 0.3))
      : Hh > W
        ? both
          ? Hh >= 520
            ? Math.max(316, Hh * 0.42)
            : Hh * 0.46
          : Math.max(76, Math.min(200, Hh * 0.28))
        : Math.max(Hh >= 440 ? 157 : Hh >= 240 ? 94 : 77, Math.min(190, Hh * 0.3))
    const size = held(share[axis] == null ? usual : share[axis] * total, total, beside),
      a = arrange({
        w: beside ? size : W,
        h: beside ? Hh : size - 1,
        count: figures().length,
        figures: state.kpis,
        map: state.heatmap,
      })
    B0 = { axis, total, size }
    row.style.width = beside ? `${size}px` : ''
    row.style.height = beside ? '' : `${size}px`
    grip.setAttribute('aria-orientation', beside ? 'vertical' : 'horizontal')
    grip.setAttribute('aria-valuenow', Math.round((size / total) * 100))
    root.classList.toggle('stacked', a.stacked)
    root.classList.toggle('both', !!a.figures && !!a.map)
    figs.hidden = !a.figures
    heat.hidden = !a.map
    if (!a.figures) return 0
    const { cols, rows, n: many, tile, form } = a.figures,
      val = form === 'name' ? 19 : Math.round(Math.max(21, Math.min(34, tile * 0.15, (a.figures.w / cols) * 0.17)))
    for (const f of ['range', 'words', 'name']) figs.classList.toggle(f === 'range' ? 'ranged' : f, f === form)
    figs.style.setProperty('--n', cols)
    figs.style.setProperty('--val', `${val}px`)
    figs.style.setProperty('--gap', `${Math.max(0, Math.min(16, tile - 48 - val * 1.28))}px`)
    figs.grid = { cols, rows }
    return many
  }
  /** the bar, dragged by the line between it and the chart */
  const resize = (px) => {
    share[B0.axis] = px == null ? null : held(px, B0.total, B0.axis === 'wide') / B0.total
    draw()
  }
  const keep = () => panel.memory.save({ ...panel.memory.value, share: { ...share } })
  const sizeAt = (e) => {
    const { x, y } = panel.point(e, body)
    return !root.classList.contains('beside')
      ? state.side === 'top'
        ? y
        : body.offsetHeight - y
      : state.side === 'left'
        ? x
        : body.offsetWidth - x
  }
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !B0) return
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    grip.classList.add('on')
    S.pointer = null
    tip.hidden = true
    const off = B0.size - sizeAt(e)
    let moved = false
    const move = (e) => {
        moved = true
        resize(sizeAt(e) + off)
      },
      done = () => {
        grip.classList.remove('on')
        grip.removeEventListener('pointermove', move)
        grip.removeEventListener('lostpointercapture', done)
        if (moved) keep()
      }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('lostpointercapture', done)
  })
  grip.addEventListener('dblclick', () => {
    resize(null)
    keep()
  })
  grip.addEventListener('keydown', (e) => {
    const beside = root.classList.contains('beside'),
      way = beside ? { ArrowLeft: -1, ArrowRight: 1 }[e.key] : { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!way || !B0) return
    e.preventDefault()
    e.stopPropagation()
    resize(B0.size + way * 16 * (state.side === 'top' || state.side === 'left' ? 1 : -1))
    keep() // the line goes the way of the arrow
  })
  function drawFigures(many) {
    const all = figures(),
      some = all.slice(0, many),
      key = some.map(([a, , , r]) => a + !!r).join('|')
    // built once for the figures there are, and after that only filled in, so a mark in its range slides to where it
    // goes
    if (figs.said !== key) {
      figs.said = key
      figs.innerHTML = some
        .map(
          ([a, , , r]) =>
            `<div><small>${esc(a)}</small><b></b>${r ? '<span class=rg><i class=hi></i><q></q><i class=lo></i><q></q><u><q></q></u></span>' : ''}<em></em></div>`,
        )
        .join('')
    }
    some.forEach(([, v, says, r], i) => {
      const el = figs.children[i],
        put = (e, t) => {
          if (e.textContent !== t) e.textContent = t
        }
      put(el.children[1], v)
      put(el.lastChild, says)
      const { cols, rows } = figs.grid,
        last = Math.floor(i / cols) === rows - 1
      el.classList.toggle('over', !last)
      el.classList.toggle('end', i % cols === cols - 1 || i === some.length - 1)
      if (!r) return
      const g = el.children[2],
        [hi, lo, own] = g.querySelectorAll('q')
      put(hi, `max ${r.hi}`)
      put(lo, `min ${r.lo}`)
      put(own, r.v)
      const tall = g.clientHeight
      g.classList.toggle('low', r.at * tall < 17) // no room for its name under its line: over it
      g.style.setProperty('--at', r.at)
      g.style.setProperty('--c', r.c)
      g.title = `${r.lo} to ${r.hi}`
    })
    panel.bar.set({
      controls: [
        {
          title: 'the period',
          options: PERIODS.map(([, t]) => t),
          on: PERIODS.findIndex(([k]) => k === state.period),
          pick: (i) => {
            state.period = PERIODS[i][0]
            S.high = 0
            draw()
          },
        },
        {
          label: 'by',
          title: 'what the tokens are divided by',
          options: BY.map(([, t]) => t),
          on: BY.findIndex(([k]) => k === state.by),
          pick: (i) => {
            state.by = BY[i][0]
            draw()
          },
        },
      ],
      stats: [['tokens now', all[0][1]], ...(all[1] ? [[all[1][0].toLowerCase(), all[1][1]]] : [])],
    })
  }
  function draw() {
    S.plot = series()
    const many = layout(),
      list =
        state.by === 'none'
          ? ''
          : (S.plot ?? []).map((s) => `<span style="--c:${s.c}"><i></i>${esc(s.name)}</span>`).join('')
    if (names.said !== list) names.innerHTML = names.said = list
    const empty = S.plot && !S.plot.some((s) => s.v.some(Boolean)),
      why =
        failed && !S.plot
          ? 'The tokens could not be read.'
          : !S.plot
            ? 'Reading the records…'
            : !empty
              ? ''
              : live()
                ? 'No tokens in the last five minutes.'
                : S.past.todo
                  ? `Reading ${S.past.todo.toLocaleString()} transcripts for their tokens…`
                  : 'No tokens on record in this period.'
    none.hidden = !why
    none.textContent = why
    drawFigures(many)
    drawChart()
    if (!row.hidden && !heat.hidden) drawHeat()
    if (S.pointer) point()
  }

  function point() {
    const { on, x, y, X, Y } = S.pointer
    let html = ''
    if (on === 'chart' && S.C) {
      const i = S.C.i(x),
        len = S.plot[0].v.length
      if (i >= 0 && i < len && x >= S.C.box.x && x <= S.C.box.x + S.C.box.w) {
        const p = S.past?.periods[state.period],
          said = live() ? rate : n,
          when = live() ? clock(S.C.at(i), true) : p.by === 'minute' ? clock(p.at[i]) : rangeOf(p, i),
          sum = S.plot.reduce((a, s) => a + s.v[i], 0)
        html = `${esc(when)} · <b>${said(sum)}</b>${live() ? '' : ' tokens'}${S.C.B && sum ? ` · ${Math.abs(Math.round((sum / S.C.B.v - 1) * 100))}% ${sum >= S.C.B.v ? 'above' : 'below'} ${S.C.B.name}` : ''}${
          state.by === 'none'
            ? ''
            : S.plot
                .filter((s) => s.v[i] > 0)
                .map((s) => `<p style="--c:${s.c}"><i></i>${esc(s.name)}<b>${said(s.v[i])}</b></p>`)
                .join('')
        }`
      }
    } else if (on === 'heat' && S.H) {
      const c = S.H.at(x, y)
      if (c)
        html = `${esc(new Date(c.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}, ${esc(clock(c.t))} – ${esc(clock(c.t + c.len))} · <b>${n(c.v)}</b> tokens`
    }
    tip.hidden = !html
    if (!html) return
    if (tip.said !== html) tip.innerHTML = tip.said = html
    tip.style.left = `${Math.max(4, Math.min(app.clientWidth - tip.offsetWidth - 4, X + 12))}px`
    tip.style.top = `${Y + 16 + tip.offsetHeight > app.clientHeight ? Math.max(4, Y - tip.offsetHeight - 8) : Y + 16}px`
  }
  for (const [on, el] of [
    ['chart', chart],
    ['heat', heat],
  ]) {
    el.addEventListener('pointermove', (e) => {
      const { x, y } = panel.point(e, el),
        p = panel.point(e)
      S.pointer = { on, x, y, X: p.x, Y: p.y }
      if (on === 'chart' && !live()) drawChart()
      point()
    })
    el.addEventListener('pointerleave', () => {
      S.pointer = null
      tip.hidden = true
      if (on === 'chart' && S.plot) drawChart()
    })
  }

  let ready = false,
    failed = false
  const offs = [
    panel.data.watch('tokens', (d) => {
      S.past = d
      if (ready) draw()
    }),
    panel.data.watch('tokensNow', (d) => {
      S.now = d
      if (!ready) return
      if (live()) draw()
      else drawFigures(layout())
    }),
  ]
  await Promise.all(offs.map((o) => o.first))
  ready = true
  failed = !S.past && !S.now
  draw()
  panel.changes((to) => {
    Object.assign(state, stateOf(to))
    S.high = 0
    draw()
  })
  panel.observe(body, () => draw())
  panel.frame(() => {
    if (live() && S.now && !document.hidden) {
      drawChart()
      if (S.pointer?.on === 'chart') point()
    }
  })
}
