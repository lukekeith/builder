// Bar: what comes to the most, or how much there was each day.
//
//   · ranked   a bar for each project, feature, kind of work or model, the largest first, as many as there is room for
//              and the rest as a number. The line across a bar: what it came to in the period before
//   · by day   a bar for each day (24 hours: each hour, 90 days: each week), in parts for the same things. The dashed
//              line is the average of those that are over and had any; the last bar is not over, and is fainter
//
// A project has one colour, in both, for every figure and in every period, and a feature has its project's
// (lib/bars.js huesOf).
// Records: the focus feed, which the treemap has too; by day, the days feed.
// ?measure=tokens|active-time|spend|… ; ?drawn=ranked|days ; ?by=project|feature|work|model ; ?period=1|7|30|90 ;
// ?mark=on|off
import { folded, groupsOf, huesOf, ranked, REST, stacked } from '../../lib/bars.js'
import { nameOf, rangeOf } from '../../lib/buckets.js'
import { change, fmt } from '../../lib/kpi.js'
import { esc } from '../../lib/text.js'
import { PERIODS } from '../../schema/units.js'
import { roundValues } from '../../ui/chart/axis.js'

const ROW = 30, // the least height of a ranked bar with its room
  BAR = { hour: 'hour', day: 'day', week: 'week' },
  BEFORE = { 1: 'the 24 hours before', 7: 'the week before', 30: 'the 30 days before', 90: 'the 90 days before' }

export async function mount(panel) {
  let set, of, named, unit // its settings, and what goes with them: they may become others while it is up
  const app = panel.el,
    opt = (key) => panel.view.options.find((o) => o.key === key),
    called = (key, v) => opt(key).names[opt(key).values.indexOf(v)],
    capital = (t) => t[0].toUpperCase() + t.slice(1),
    n = (v) => fmt(unit, unit === 'count' ? Math.round(v) : v),
    share = (v, all) => (v && v / all < 0.005 ? '<1%' : `${Math.round((v / all) * 100)}%`)
  const state = {}
  function settle(to) {
    set = to
    of = set.measure
    named = called('measure', of)
    unit = { spend: 'money', 'active-time': 'hours' }[of] ?? 'count'
    Object.assign(state, { drawn: set.drawn, by: set.by, period: set.period })
  }
  settle(panel.options)
  /** what it is grouped by: what was asked for, where that is known */
  const groups = () => groupsOf(of, state.drawn === 'days'),
    by = () => (groups().includes(state.by) ? state.by : 'project')

  app.innerHTML = `<div class=ba><div class=ba-top hidden></div><div class=ba-map></div><div class=ba-none hidden></div><div class=ba-tip role=tooltip hidden></div></div>`
  const $ = (s) => app.querySelector(s),
    top = $('.ba-top'),
    map = $('.ba-map'),
    none = $('.ba-none'),
    tip = $('.ba-tip')
  let focus = null, // the periods' rows
    days = null, // the bars by day, of the period they are of
    failed = false,
    says = [], // what each thing drawn says when pointed at
    stats = []

  // by what each wrote over 90 days, whatever is shown: one color for a project in every panel
  const hues = (dim, shown) =>
    huesOf(
      dim,
      ranked(focus?.[90]?.rows ?? [], { by: dim, measure: 'tokens' }).list.map((g) => g.key),
      shown,
    )

  function rank() {
    const p = focus?.[state.period],
      dim = by(),
      r = ranked(p?.rows ?? [], { by: dim, measure: of, had: p?.had })
    if (!r.sum) return ''
    const W = map.clientWidth,
      H = map.clientHeight,
      list = folded(r.list, Math.max(1, Math.floor((H - 12) / ROW))),
      marks = set.mark && r.was != null,
      // the rest together can be more than any one of them: it is said, and has no bar
      ones = list.filter((g) => g.key !== REST),
      most = Math.max(...(ones.length ? ones : list).map((g) => Math.max(g.value, marks ? g.prev : 0))),
      // a feature is told by its project
      whose = (g) => (dim === 'feature' ? g.project : g.key),
      hue = hues(dim === 'feature' ? 'project' : dim, [...new Set(r.list.map(whose))])
    stats = [
      [named, n(r.sum)],
      ...(r.was ? [[BEFORE[state.period], n(r.was)]] : []),
      ['largest', `${r.list[0].name} · ${share(r.list[0].value, r.sum)}`],
    ]
    says = list.map((g) => {
      const c = marks && g.prev != null ? change(g.value, g.prev, unit) : null
      return [
        `<b>${esc(g.name)}</b>${dim === 'feature' && g.project ? ` · ${esc(g.project)}` : ''}`,
        `<b>${n(g.value)}</b> · ${share(g.value, r.sum)} of all`,
        c &&
          `${n(g.prev)} in ${BEFORE[state.period]}${c.dir === 'flat' ? '' : ` · ${c.pctText === 'new' ? '' : c.dir === 'up' ? '+' : c.dir === 'down' ? '−' : ''}${c.pctText}`}`,
      ]
    })
    const wide = (v) => `${((v / most) * 100).toFixed(2)}%`
    return `<div class="ba-rank${W < 380 ? ' small' : ''}" style="--rows:${list.length}">${list
      .map(
        (g, i) =>
          `<div class=ba-row data-i=${i}><span class=ba-name>${esc(g.name)}</span>${
            g.key === REST && ones.length
              ? '<span></span>'
              : `<span class=ba-track><i style="width:${wide(g.value)};background:${hue(whose(g))}"></i>${
                  marks && g.prev ? `<u style="left:${wide(g.prev)}"></u>` : ''
                }</span>`
          }<b>${n(g.value)}</b><span class=ba-share>${share(g.value, r.sum)}</span></div>`,
      )
      .join('')}</div>`
  }

  function byDay() {
    if (!days) return ''
    const dim = by(),
      // the kinds of work are few, and each has a colour of its own
      parts = stacked(days.rows[dim], dim === 'work' ? Infinity : 6),
      sums = days.at.map((_, i) => parts.reduce((s, r) => s + r.v[i], 0)),
      sum = sums.reduce((a, b) => a + b, 0)
    if (!sum) return ''
    const W = map.clientWidth,
      H = map.clientHeight,
      hue = hues(
        dim,
        parts.map((r) => r.key).filter((k) => k !== REST),
      ),
      over = sums.slice(0, -1).filter(Boolean),
      average = over.length > 1 ? over.reduce((a, b) => a + b, 0) / over.length : null,
      best = sums.indexOf(Math.max(...sums))
    const ticks = roundValues(0, Math.max(...sums), Math.max(1, Math.min(4, Math.floor(H / 50)))),
      step = ticks[1] ?? Math.max(...sums),
      high = Math.ceil(Math.max(...sums) / step - 1e-9) * step
    const left = W < 260 ? 8 : 52,
      right = 12,
      up = 8,
      foot = H < 90 ? 6 : 24,
      ph = Math.max(1, H - up - foot),
      cw = (W - left - right) / sums.length,
      gap = cw > 14 ? cw * 0.24 : cw > 5 ? 1.5 : 0.5,
      y = (v) => up + ph * (1 - v / high),
      f = (v) => v.toFixed(1)
    const tick = (v) =>
      !v
        ? '0'
        : unit === 'hours'
          ? `${+v.toFixed(2)} h`
          : unit === 'money' && v % 1 === 0
            ? `$${fmt('count', v)}`
            : n(v)
    stats = [
      ...(of === 'files-changed' ? [] : [[named, n(sum)]]), // one changed on two days is one of each
      ...(average ? [[`average ${BAR[days.by]}`, n(average)]] : []),
      [
        `most in ${days.by === 'hour' ? 'an' : 'a'} ${BAR[days.by]}`,
        `${nameOf(days.by, days.at[best])} · ${n(sums[best])}`,
      ],
    ]
    says = []
    const say = (...lines) => says.push(lines) - 1
    const lines = ticks
      .concat(high)
      .filter((v, i, all) => all.indexOf(v) === i)
      .map(
        (v) =>
          `<line class=grid x1=${left} x2=${f(W - right)} y1=${f(y(v))} y2=${f(y(v))} />${left > 8 ? `<text x=${left - 8} y=${f(y(v) + 4)} text-anchor=end>${tick(v)}</text>` : ''}`,
      )
    const bars = days.at.map((_, i) => {
      let at = 0
      const x = left + i * cw + gap / 2,
        when = rangeOf(days, i, days.now)
      return (
        `<g${i === sums.length - 1 ? ' class=going' : ''}>` +
        parts
          .map((r) => {
            const v = r.v[i]
            if (!v) return ''
            const from = y(at),
              to = y((at += v)),
              h = Math.max(0.5, from - to - (from - to > 3 ? 1 : 0))
            return `<rect data-k="${esc(r.key)}" data-i=${say(`<b>${esc(r.name)}</b> · <b>${n(v)}</b> of ${n(sums[i])}`, when)} x=${f(x)} y=${f(to)} width=${f(cw - gap)} height=${f(h)} fill="${r.key === REST ? hue(null) : hue(r.key)}" />`
          })
          .join('') +
        '</g>'
      )
    })
    // the names under the bars: as many as there is room for, counted back from the last
    const every = Math.max(1, Math.ceil((days.by === 'hour' ? 44 : 52) / cw)),
      names =
        foot > 10
          ? days.at.map((t, i) =>
              (sums.length - 1 - i) % every
                ? ''
                : `<text x=${f(Math.min(W - 24, left + (i + 0.5) * cw))} y=${H - 8} text-anchor=middle>${esc(nameOf(days.by, t))}</text>`,
            )
          : []
    const mean =
      set.mark && average
        ? `<line class=mean x1=${left} x2=${f(W - right)} y1=${f(y(average))} y2=${f(y(average))} />`
        : ''
    return `<svg width=${W} height=${H} role=img aria-label="${esc(named)} by ${BAR[days.by]}">${lines.join('')}${bars.join('')}${mean}${names.join('')}</svg><div class=ba-key>${parts
      .map(
        (r) =>
          `<span data-k="${esc(r.key)}" data-i=${say(`<b>${esc(r.name)}</b> · <b>${n(r.sum)}</b>`, of === 'files-changed' ? null : `${share(r.sum, sum)} of all`)}><i style="background:${r.key === REST ? hue(null) : hue(r.key)}"></i>${esc(r.name)}</span>`,
      )
      .join('')}</div>`
  }

  function draw() {
    const daily = state.drawn === 'days'
    stats = []
    says = []
    const low = app.clientHeight < 180
    // the key of the parts is over the bars, and the bars are as high as what it leaves
    map.classList.toggle('keyed', daily && !low && app.clientWidth >= 260)
    map.innerHTML = daily ? byDay() : rank()
    const reading = daily ? days?.reading : focus?.reading?.includes(of),
      there = daily ? days : focus
    none.hidden = !!map.innerHTML
    none.textContent = failed
      ? 'The records could not be read.'
      : !there
        ? 'Reading the records…'
        : reading
          ? 'Still being counted for the first time.'
          : `No ${named} on record in this period.`
    top.hidden = panel.bar.present || low || !stats.length
    if (!top.hidden)
      top.innerHTML = stats
        .slice(0, app.clientWidth < 420 ? 1 : app.clientWidth < 640 ? 2 : 3)
        .map(([a, b]) => `<span>${esc(a)} <b>${esc(b)}</b></span>`)
        .join('')
    const choice = (key, title, values, names, then = draw) => ({
      title,
      options: names,
      on: values.indexOf(key === 'by' ? by() : state[key]),
      pick: (i) => {
        state[key] = values[i]
        then()
      },
    })
    const can = groups()
    panel.bar.set({
      controls: [
        choice('drawn', 'bars are', opt('drawn').values, opt('drawn').names.map(capital), read),
        ...(can.length > 1
          ? [
              choice(
                'by',
                'grouped by',
                can,
                can.map((g) => `By ${called('by', g)}`),
              ),
            ]
          : []),
        choice(
          'period',
          'the period',
          PERIODS.map(([d]) => String(d)),
          PERIODS.map(([, t]) => t),
          read,
        ),
      ],
      stats,
    })
    point()
  }

  /** the bars of the period asked for; an answer that is late for another is let go */
  let asked = 0
  async function read() {
    draw()
    if (state.drawn !== 'days') return
    const mine = ++asked,
      period = state.period
    const d = await panel.still(panel.data.read('days', { of, days: +period })).catch(() => null)
    if (mine !== asked) return
    failed = !d
    days = d ?? days
    draw()
  }

  let pointer = null // where it is, on the page: what is under it is asked again when it is drawn again
  function point() {
    const under = pointer && document.elementFromPoint(pointer.clientX, pointer.clientY),
      el = under && map.contains(under) ? under.closest('[data-i]') : null,
      lines = el && says[+el.getAttribute('data-i')]
    // a name in the key pointed at: its part of every bar
    const k = el?.closest('.ba-key') ? el.getAttribute('data-k') : null
    for (const x of map.querySelectorAll('[data-k]'))
      x.classList.toggle('lit', k != null && x.getAttribute('data-k') === k)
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

  // other settings: drawn as it was until the bars they ask for are here
  panel.changes(async (to) => {
    const mine = ++asked
    if (to.drawn === 'days' && (state.drawn !== 'days' || of !== to.measure || state.period !== to.period)) {
      const d = await panel.still(panel.data.read('days', { of: to.measure, days: +to.period })).catch(() => null)
      if (mine !== asked) return
      failed = !d
      days = d ?? days
    }
    settle(to)
    draw()
  })

  let ready = false
  const heard = panel.data.watch('focus', (d) => {
    focus = d
    if (ready) draw()
  })
  await heard.first
  failed = !focus
  await read()
  ready = true
  panel.data.on('work', () => read())
  panel.observe(map, () => draw())
}
