// Clock: at which hours of the day most of something happens, round a clock of 24 hours with midnight at the top.
//
//   · clock   every day of the period together: a wedge for each hour, its area as large as what the hour comes to, the
//             busiest at full strength and named in the middle. The dashed circle is an average hour of
//             those with any
//   · rings   a ring for each day, the newest outermost, a cell for each hour in the shades of the Heatmap. As many
//             days as there is room for rings
//   · the short line in the middle is the hour it is. On a dashboard looking back it is that moment's, and what came
//     later is faint and in no total
//   · against the average or a target for a work day, as the Heatmap has it (heldTo, lib/heat.js): the circle is what
//     an hour of the day is held to, and a wedge is one colour up to it and another past it. In rings a cell is one or
//     the other. Neither is good or bad
//
// Records: the hours the Heatmap has (monitor/reports/hours.mjs), and tokens from their own feed.
// ?measure=tokens|active-time|spend|… ; ?drawn=clock|rings ; ?period=7|30|90 ; ?hours= how they are written
// (lib/when.js) ; ?color=<colour> ;
// ?base=none|average|target ; ?target=3M ; ?above=<colour> ; ?below=<colour>
import { feedOf } from '../../schema/datasets.js'
import { busiest, heldBy, heldTo, linesOf, shade, STEPS } from '../../lib/heat.js'
import { fmt } from '../../lib/kpi.js'
import { INK, colorOf } from '../../lib/palette.js'
import { esc } from '../../lib/text.js'
import { hourAs } from '../../lib/when.js'
import { PERIODS } from '../../schema/units.js'

const LEAST = 2.5, // the thinnest a ring can be
  LONG = 8 // hours in the busiest stretch that is said
const angle = (h) => (h / 24) * 2 * Math.PI,
  f = (v) => v.toFixed(2)

export async function mount(panel) {
  let set, of, named, unit, hue, above, below // its settings, and what goes with them: they may become others
  const app = panel.el,
    opt = (key) => panel.view.options.find((o) => o.key === key),
    n = (v) => fmt(unit, unit === 'count' && v >= 10 ? Math.round(v) : v),
    state = {},
    LENGTHS = PERIODS.filter(([d]) => opt('period').values.includes(String(d)))
  function settle(to) {
    set = to
    of = set.measure
    named = opt('measure').names[opt('measure').values.indexOf(of)]
    unit = { spend: 'money', 'active-time': 'hours' }[of] ?? 'count'
    hue = colorOf(set.color)
    above = colorOf(set.above)
    below = colorOf(set.below)
    Object.assign(state, { drawn: set.drawn, period: set.period })
  }
  settle(panel.options)
  app.innerHTML = `<div class=ck><div class=ck-top hidden></div><div class=ck-map></div><div class=ck-none hidden></div><div class=ck-tip role=tooltip hidden></div></div>`
  const $ = (s) => app.querySelector(s),
    top = $('.ck-top'),
    map = $('.ck-map'),
    none = $('.ck-none'),
    tip = $('.ck-tip')

  const hour = (h) => hourAs(set.hours, new Date(2000, 0, 1, h % 24)),
    span = (h, long = 1) => `${hour(h)} – ${hour(h + long)}`,
    date = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    day = (t) => `${new Date(t).toLocaleDateString('en-US', { weekday: 'short' })}, ${date(t)}`,
    share = (v, all) => (v && v / all < 0.005 ? '<1%' : `${Math.round((v / all) * 100)}%`)
  /** the moment the dashboard looks back at, or null while it is live */
  const back = () => (panel.clock.shared && panel.clock.live() - panel.clock.now() > 60000 ? panel.clock.now() : null)

  let d = null,
    B = null, // what they are held to
    failed = false,
    says = []
  const say = (...lines) => says.push(lines) - 1

  /** where things go: the middle, how far out the hours reach, and the hole */
  function place(hole) {
    const w = map.clientWidth,
      h = map.clientHeight,
      words = Math.min(w, h) >= 190, // room for the hours' names round it
      R = Math.max(10, Math.min(w / 2 - (words ? 56 : 6), h / 2 - (words ? 26 : 6)))
    return { w, h, words, R, r0: R * hole, cx: w / 2, cy: h / 2 }
  }
  const wedge = ({ cx, cy }, r0, r1, h, gap) => {
    const a = angle(h) + gap,
      b = angle(h + 1) - gap,
      p = (r, t) => `${f(cx + r * Math.sin(t))} ${f(cy - r * Math.cos(t))}`
    return `M${p(r0, a)}L${p(r1, a)}A${f(r1)} ${f(r1)} 0 0 1 ${p(r1, b)}L${p(r0, b)}A${f(r0)} ${f(r0)} 0 0 0 ${p(r0, a)}Z`
  }
  function face(P) {
    const now = new Date(back() ?? d.now),
      t = angle(now.getHours() + now.getMinutes() / 60),
      at = (r) => `${f(P.cx + r * Math.sin(t))} ${f(P.cy - r * Math.cos(t))}`,
      every = P.R > 90 ? 3 : 6
    const names = P.words
      ? Array.from({ length: 24 / every }, (_, i) => i * every).map((h) => {
          const x = P.cx + (P.R + 10) * Math.sin(angle(h)),
            y = P.cy - (P.R + 13) * Math.cos(angle(h)) + 4
          return `<text${h % 6 ? '' : ' class=main'} x=${f(x)} y=${f(y)} text-anchor=${h % 12 ? (h < 12 ? 'start' : 'end') : 'middle'}>${hour(h)}</text>`
        })
      : []
    return `${names.join('')}<path class=hand d="M${at(P.r0 * 0.78)}L${at(P.r0 - 1)}" />`
  }
  const middle = (P, lines) => {
    const size = Math.max(12, Math.min(22, P.r0 * 0.32))
    if (P.r0 < 32) return ''
    return lines
      .map(([text, large], i) => {
        const y = P.cy + 4 + (i - (lines.length - 1) / 2) * (size * 0.5 + 10)
        return `<text${large ? ` class=main style="font-size:${size}px"` : ''} x=${f(P.cx)} y=${f(y + (large ? size * 0.12 : 0))} text-anchor=middle>${esc(text)}</text>`
      })
      .join('')
  }

  const held = (v, b) => {
    const said = heldBy(B, v, b)
    return said && ` · ${said}`
  }

  function clock(L) {
    const P = place(0.36),
      v = L.bySlot,
      most = Math.max(...v),
      best = v.indexOf(most),
      line = (B ?? heldTo(L, 'average', null, back() ?? d.now)).slot,
      far = Math.max(most, B ? line : 0), // a target nothing has come to is in sight too
      // of the days there have been, up to the moment shown
      many = L.lines.filter((t) => t <= (back() ?? d.now)).length,
      // by area, or an hour with twice as much would look four times as large
      reach = (x) => Math.sqrt(P.r0 ** 2 + (x / far) * (P.R ** 2 - P.r0 ** 2))
    const strong = (h) => (h === best ? '' : ' fill-opacity=0.62'),
      piece = (from, to, h, color) =>
        `<path class=on fill="${color}"${strong(h)} d="${wedge(P, from, Math.max(from + 1, to), h, 0.008)}" />`,
      part = (x, h) =>
        !B
          ? piece(P.r0, reach(x), h, hue)
          : piece(P.r0, reach(Math.min(x, line)), h, below) + (x > line ? piece(reach(line), reach(x), h, above) : '')
    const wedges = v.map((x, h) => {
      const i = say(
        `<b>${span(h)}</b>`,
        `<b>${n(x)}</b> · ${share(x, L.sum)} of all${held(x, line)}`,
        x && `${n(x / many)} a day`,
      )
      return `<g data-i=${i}><path class=room d="${wedge(P, P.r0, P.R, h, 0)}" />${x ? part(x, h) : ''}</g>`
    })
    return `<circle class=ground cx=${f(P.cx)} cy=${f(P.cy)} r=${f(P.R)} />${wedges.join('')}<circle class=mean cx=${f(P.cx)} cy=${f(P.cy)} r=${f(reach(line))} />${face(P)}${middle(P, [['busiest'], [hour(best), true], [`${share(most, L.sum)} of all`]])}`
  }

  let first = null // the oldest day there is a ring for, where not all have one
  function rings(L) {
    const P = place(0.26),
      many = Math.min(L.lines.length, Math.max(1, Math.floor((P.R - P.r0) / LEAST))),
      from = L.lines.length - many,
      thick = (P.R - P.r0) / many,
      gap = thick > 5 ? 1 : 0.4
    first = from ? L.lines[from] : null
    const cells = L.cells
      .filter((c) => c.line >= from)
      .map((c) => {
        const s = shade(c.v, L.top),
          r = P.r0 + (c.line - from) * thick,
          i = say(
            `${day(L.lines[c.line])}, ${span(c.slot)}`,
            `<b>${n(c.v)}</b>${held(c.v, B?.cell)}${c.later ? ' · later than the moment shown' : ''}`,
          )
        return `<path data-i=${i}${s ? '' : ' class=bare'} fill="${s ? (!B ? hue : c.v >= B.cell ? above : below) : INK.bright}" fill-opacity=${(STEPS[s] * (c.later && s ? 0.22 : 1)).toFixed(3)} d="${wedge(P, r, r + thick - gap, c.slot, 0.006)}" />`
      })
    return `${cells.join('')}${face(P)}${middle(P, [[`${date(L.lines[from])} in,`], [`${date(L.lines.at(-1))} out`]])}`
  }

  /** how many are above what they are held to: hours of the day, or in rings the hours of each day */
  const over = (L) => {
    const all = state.drawn === 'rings' ? L.cells.filter((c) => c.v && !c.later).map((c) => c.v) : L.bySlot,
      b = state.drawn === 'rings' ? B.cell : B.slot
    return `${all.filter((v) => v && v >= b).length} of ${all.length} hours`
  }

  function draw() {
    const L = d ? linesOf(d, +state.period, back() ?? d.now) : null,
      any = L?.sum > 0 && map.clientWidth > 40 && map.clientHeight > 40
    B = any ? heldTo(L, set.base, set.target, back() ?? d.now) : null
    says = []
    first = null
    map.innerHTML = any
      ? `<svg width=${map.clientWidth} height=${map.clientHeight} role=img aria-label="${esc(named)} by the hour of the day">${state.drawn === 'rings' ? rings(L) : clock(L)}</svg>`
      : ''
    none.hidden = !!any
    none.textContent = failed
      ? 'The records could not be read.'
      : !d
        ? 'Reading the records…'
        : d.reading
          ? 'Still being counted for the first time.'
          : d.todo
            ? `Reading ${d.todo.toLocaleString()} transcripts for their tokens…`
            : `No ${named} on record in this period.`
    const long = any && busiest(L.bySlot, LONG),
      stats = any
        ? [
            [named, n(L.sum)],
            [`busiest ${LONG} hours`, `${span(long.from, LONG)} · ${share(long.sum, L.sum)}`],
            ...(B ? [[`above ${B.name}`, over(L)]] : []),
            ...(first ? [['rings', `from ${date(first)}`]] : []),
          ]
        : []
    top.hidden = panel.bar.present || app.clientHeight < 220 || !stats.length
    if (!top.hidden)
      top.innerHTML =
        stats
          .slice(app.clientWidth < 420 ? 1 : 0, app.clientWidth < 640 ? 2 : 4)
          .map(([a, b]) => `<span>${esc(a)} <b>${esc(b)}</b></span>`)
          .join('') +
        (B && app.clientWidth >= 420
          ? `<div class=key><i style="background:${below}"></i><span>below</span><i style="background:${above}"></i><span>above ${B.name}</span></div>`
          : '')
    panel.bar.set({
      controls: [
        {
          title: 'drawn as',
          options: ['Clock', 'Rings'],
          on: opt('drawn').values.indexOf(state.drawn),
          pick: (i) => {
            state.drawn = opt('drawn').values[i]
            draw()
          },
        },
        {
          title: 'the period',
          options: LENGTHS.map(([, t]) => t),
          on: LENGTHS.findIndex(([k]) => String(k) === state.period),
          pick: (i) => {
            state.period = String(LENGTHS[i][0])
            draw()
          },
        },
      ],
      stats,
    })
    point()
  }

  let pointer = null // where it is, on the page: what is under it is asked again when it is drawn again
  function point() {
    const under = pointer && document.elementFromPoint(pointer.clientX, pointer.clientY),
      el = under && map.contains(under) ? under.closest('[data-i]') : null,
      lines = el && says[+el.getAttribute('data-i')]
    tip.hidden = !lines
    if (!lines) return
    tip.innerHTML = lines.filter(Boolean).join('<br>')
    const { x, y } = panel.point(pointer)
    tip.style.left = `${Math.max(4, x + 14 + tip.offsetWidth < app.clientWidth ? x + 14 : x - 14 - tip.offsetWidth)}px`
    tip.style.top = `${Math.max(4, Math.min(app.clientHeight - tip.offsetHeight - 4, y + 14))}px`
  }
  map.addEventListener('pointermove', (e) => {
    pointer = { clientX: e.clientX, clientY: e.clientY }
    point()
  })
  map.addEventListener('pointerleave', () => {
    pointer = null
    point()
  })

  // what is heard of: the tokens have a feed of their own, and every other measure is in one with the rest
  const heardOn = (measure) => feedOf('hours', measure),
    heard = {}
  let ready = false,
    on = null,
    off = null
  function hear(measure) {
    const feed = heardOn(measure)
    if (on !== feed) {
      off?.()
      on = feed
      off = panel.data.watch(feed, (got) => {
        heard[feed] = got
        if (!ready || heardOn(of) !== feed) return
        gather()
        draw()
      })
    }
    return off.first
  }
  /** the one figure of all those the hours have, in the shape the tokens come in */
  function gather() {
    const got = heard[heardOn(of)]
    d =
      !got || of === 'tokens'
        ? (got ?? null)
        : { now: got.now, reading: got.reading.includes(of), hours: { at: got.hours.at, v: got.hours.v[of] } }
    failed = !d
  }
  let asked = 0
  // other settings: drawn as it was until what they ask for is here
  panel.changes((to) => {
    const mine = ++asked,
      go = () => {
        if (mine !== asked) return
        settle(to)
        gather()
        draw()
      }
    if (on === heardOn(to.measure) && heard[on]) go()
    else hear(to.measure).then(go)
  })
  await hear(of)
  gather()
  ready = true
  draw()
  // the bar over it comes and goes with the height, and the room with that
  panel.observe(map, () => draw())
  let seen = null
  const follow = () => {
    const t = back(),
      k = t == null ? null : Math.floor(t / 6e5)
    if (k !== seen) {
      seen = k
      draw()
    }
  }
  if (panel.clock.shared) panel.frame(follow)
}
