// Rank flow: who came first in each hour, day or week, and how places were traded between them.
//
//   · ribbons  a bar for each day, in parts: the one with the most on top, each as high as what it came to. Between two
//              bars each part runs to its place in the next, so one that overtakes another is seen to cross it
//   · shares   the same with every bar as high as there is room
//   · lines    the places alone, evenly apart. A dot is larger the more it stands for. They are as
//              wide as suits the room, unless a width is set. A line is faint to and from
//              a day with nothing
//
// The names are beside the last bar, which is not over, in the order of their places in it; or, on the left, beside the
// first. Pointing says all there was
// that day, in order; a click keeps one and fades the others, until Escape or a click beside them.
// Colors as in every panel (lib/bars.js huesOf). Records: the days feed.
// ?measure=spend|tokens|… ; ?by=project|work|model ; ?period=1|7|30|90 ; ?most=2…6 ; ?drawn=ribbons|shares|lines ;
// ?width=auto|thin|medium|thick ; ?names=right|left
import { groupsOf, huesOf, ranked } from '../../lib/bars.js'
import { nameOf, NOW, rangeOf } from '../../lib/buckets.js'
import { fmt } from '../../lib/kpi.js'
import { sum } from '../../lib/num.js'
import { INK } from '../../lib/palette.js'
import { bandsOf, rankFlow, spaced } from '../../lib/rank-flow.js'
import { esc } from '../../lib/text.js'
import { frame, INSIDE, lines, ribbons, widthOf } from './plot.js'

const MOVE = 320, // ms to go from one drawing to the next
  REST = '+'
const ease = (q) => 1 - (1 - q) ** 3

export async function mount(panel) {
  const app = panel.el
  app.innerHTML = `<div class=rf tabindex=-1><div class=rf-top hidden></div><div class=rf-map></div><div class=rf-none hidden></div><div class=rf-tip role=tooltip hidden></div></div>`
  const $ = (s) => app.querySelector(s),
    root = $('.rf'),
    top = $('.rf-top'),
    map = $('.rf-map'),
    none = $('.rf-none'),
    tip = $('.rf-tip'),
    still = matchMedia('(prefers-reduced-motion: reduce)')
  const opt = (key) => panel.view.options.find((o) => o.key === key),
    called = (key, v) => opt(key).names[opt(key).values.indexOf(v)],
    capital = (t) => t[0].toUpperCase() + t.slice(1)
  let set = { ...panel.options },
    days = null, // the feed, and the settings it was read with
    got = null,
    failed = false,
    focus = null,
    flow = null,
    fr = null,
    hue = (_) => INK.queued,
    kept = null, // the one that was clicked, by name
    pointer = null,
    shown = null, // where everything is now: { names, drawn, bars, at: [[…]…] }
    off = () => {} // stops what is under way
  const unit = () => ({ spend: 'money', 'active-time': 'hours' })[got?.measure] ?? 'count',
    n = (v) => fmt(unit(), unit() === 'count' ? Math.round(v) : v),
    share = (v, all) => (v / all < 0.005 ? '<1%' : `${Math.round((v / all) * 100)}%`),
    /** in the card: of a share the percentage first, and the amount after it */
    told = (v, d) => (set.drawn === 'shares' ? `<b>${share(v, flow.sums[d])}</b><s>${n(v)}</s>` : `<b>${n(v)}</b>`),
    groups = () => groupsOf(set.measure, true),
    by = () => (groups().includes(set.by) ? set.by : 'project')

  /** the numbers, out of what was read and the settings */
  function work() {
    flow = days ? rankFlow(days.rows[by()] ?? [], set.most) : null
    if (!flow) return
    const dim = by(),
      all = ranked(focus?.[90]?.rows ?? [], { by: dim, measure: 'tokens' }).list.map((g) => g.key),
      of = huesOf(
        dim,
        all,
        flow.list.map((p) => p.name),
      )
    hue = (name) => (name === REST ? INK.grey34 : of(name))
    if (!flow.list.some((p) => p.name === kept)) kept = null
  }
  const names = () => [...flow.list.map((p) => p.name), ...(flow.rest && set.drawn !== 'lines' ? [REST] : [])]

  function render(at) {
    const flat = set.drawn === 'lines',
      W = fr.W,
      H = fr.H,
      last = fr.bars - 1,
      hover = lit()
    const w = flat ? widthOf(set.width, fr, flow.list.length) : 0
    const parts = flat ? lines(flow, at, fr, w) : ribbons(at, fr),
      group = (name, html) =>
        `<g data-k="${esc(name)}" class="${kept && kept !== name ? 'off' : ''}${hover === name ? ' lit' : ''}" style="--c:${hue(name)}">${html}</g>`
    const all = names()
    const every = Math.max(1, Math.ceil((days.by === 'hour' ? 50 : 58) / fr.step)),
      marks = days.at.map((_, d) =>
        (last - d) % every ? '' : `<path class=day d="M${fr.mid(d).toFixed(1)} ${fr.top}V${fr.low}"/>`,
      )
    const body = flat
      ? all.map((name, i) =>
          group(
            name,
            ['hit', 'under', 'faint', 'line', 'thread', 'dots', 'empty']
              .map((part) => `<path class=${part} d="${parts[i][part] ?? parts[i].hit}"/>`)
              .join(''),
          ),
        )
      : // the smaller of two that cross is over the larger, and the bars are over all that runs between them
        [...all.map((name, i) => [name, i]).sort((a, b) => (b[0] === REST ? 1 : a[0] === REST ? -1 : a[1] - b[1]))].map(
          ([name, i]) => group(name, `<path class=flow d="${parts[i].flow}"/>`),
        )
    // what the one that is kept came to, over its dots
    const much = (name, i) =>
      fr.step < 48 || (fr.low - fr.top) / flow.list.length < w + 26
        ? ''
        : flow.list[i].v
            .map((v, d) =>
              v
                ? `<text class=main x=${Math.min(W - 24, Math.max(24, fr.mid(d))).toFixed(1)} y=${(parts[i].at[d] - w / 2 - 7).toFixed(1)} text-anchor=middle>${n(v)}</text>`
                : '',
            )
            .join('')
    const solid = flat
      ? all.map((name, i) => `<g data-v="${esc(name)}" class="much${kept === name ? ' on' : ''}">${much(name, i)}</g>`)
      : all.map((name, i) => group(name, `<path class=bar d="${parts[i].bars}"/>`))
    // the names under the bars, counted back from the last
    const under =
      fr.foot > 10
        ? days.at.map((t, d) =>
            (last - d) % every
              ? ''
              : `<text x=${Math.min(W - 2, fr.mid(d) + (d === last && fr.right === W && fr.wide < 40 ? fr.wide / 2 : 0)).toFixed(1)} y=${H - 9} text-anchor=${!d && !fr.left && fr.wide < 40 ? 'start' : d === last && fr.right === W && fr.wide < 40 ? 'end' : 'middle'}${d === last ? ' class=main' : ''}>${esc(d === last ? NOW[days.by] : nameOf(days.by, t))}</text>`,
          )
        : []
    map.innerHTML = `<svg class="${flat && w >= INSIDE ? 'inside' : ''}" width=${W} height=${H} style="--w:${w.toFixed(1)}px" role=img aria-label="${esc(said())}"><line class=guide y1=${fr.top} y2=${fr.low} visibility=hidden />${flat ? marks.join('') : ''}${body.join('')}${solid.join('')}${under.join('')}${beside(at, parts)}</svg>`
  }
  /** the names beside the last bar, or the first, each with a line to its part */
  function beside(at, parts) {
    if (!fr.names) return ''
    const left = set.names === 'left',
      end = left ? 0 : fr.bars - 1,
      flat = set.drawn === 'lines',
      order = [...flow.list].sort((a, b) => a.slots[end] - b.slots[end]),
      room = (fr.low - fr.top) / order.length,
      tall = room >= 34,
      centre = (i) => (flat ? parts[i].at[end] : fr.top + ((at[i][end][0] + at[i][end][1]) / 2) * (fr.low - fr.top)),
      is = order.map((p) => centre(flow.list.indexOf(p))),
      half = tall ? 16 : 8,
      y = flat ? is : spaced(is, Math.min(room, tall ? 38 : 18), fr.top + half, fr.low - half),
      out = left ? -1 : 1, // away from the bars
      from = left ? fr.left : fr.right,
      x = from + 18 * out,
      long = fr.names < 100 ? 11 : tall ? 18 : 11,
      short = (t) => (t.length > long ? `${t.slice(0, long - 1)}…` : t),
      text = (x, y, t, { main = false, far = false } = {}) =>
        `<text${main ? ' class=main' : ''} x=${x} y=${y.toFixed(1)} text-anchor=${left === far ? 'start' : 'end'}>${t}</text>`
    return order
      .map((p, i) => {
        const v = p.v[end],
          much = v
            ? set.drawn === 'shares'
              ? `${share(v, flow.sums[end])}${fr.names > 100 && tall ? ` · ${n(v)}` : ''}`
              : n(v)
            : left
              ? 'nothing'
              : 'nothing yet',
          name = esc(short(p.name)),
          lead = `M${from} ${is[i].toFixed(1)}C${from + 8 * out} ${is[i].toFixed(1)} ${x - 10 * out} ${y[i].toFixed(1)} ${x - 4 * out} ${y[i].toFixed(1)}`
        return (
          `<g data-k="${esc(p.name)}" class="name${kept && kept !== p.name ? ' off' : ''}" style="--c:${hue(p.name)}">` +
          (v && !flat ? `<path class=lead d="${lead}"/>` : '') +
          `<rect class=hit x=${left ? 0 : x - 4} y=${(y[i] - Math.min(room / 2, half + 2)).toFixed(1)} width=${fr.names + 4} height=${Math.min(room, 2 * half + 4).toFixed(1)} />` +
          (tall
            ? text(x, y[i] - 3, name, { main: true }) + text(x, y[i] + 12, much)
            : text(x, y[i] + 4, name, { main: true }) +
              (v && fr.names > 100 ? text(left ? 10 : fr.W - 10, y[i] + 4, much, { far: true }) : '')) +
          '</g>'
        )
      })
      .join('')
  }
  const said = () =>
    `${capital(called('measure', got.measure))}, ${called('by', by())} ranked: ${flow.list.map((p) => `${p.name} ${n(p.total)}`).join(', ')}`

  /** to where all of it belongs: each from where it is, where there is something to come from */
  function go(moves) {
    off()
    const at = set.drawn === 'lines' ? flow.list.map((p) => p.slots) : bandsOf(flow, set.drawn === 'shares'),
      kind = set.drawn === 'lines',
      next = { names: names(), kind, bars: fr.bars, at },
      was = shown,
      can = moves && was && was.kind === kind && was.bars === fr.bars && !still.matches
    if (!can) {
      shown = next
      render(at)
      return
    }
    const old = next.names.map(
        (name, i) => was.at[was.names.indexOf(name)] ?? at[i].map((p) => (kind ? p : [p[1], p[1]])),
      ),
      mix = (a, b, q) => (kind ? a + (b - a) * q : [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]),
      start = performance.now()
    const step = (now) => {
      const q = ease(Math.min(1, Math.max(0, now - start) / MOVE)),
        here = at.map((list, i) => list.map((b, d) => mix(old[i][d], b, q)))
      shown = { ...next, at: here }
      render(here)
      point()
      if (q === 1) off()
    }
    step(start)
    off = panel.frame(step)
  }

  function draw(moves = false) {
    const low = app.clientHeight < 180,
      any = flow?.list.length
    const last = flow ? flow.sums.length - 1 : 0,
      stats = any
        ? [
            ...(got.measure === 'files-changed' ? [] : [[called('measure', got.measure), n(sum(flow.sums))]]),
            ...(flow.leader ? [[`leads ${NOW[days.by]}`, `${flow.leader.name} · ${n(flow.leader.v[last])}`]] : []),
            ['lead changes', String(flow.changes)],
            ...(flow.mover ? [['biggest climb', `${flow.mover.name} ↑${flow.climb}`]] : []),
          ]
        : []
    top.hidden = panel.bar.present || low || !any
    if (!top.hidden)
      top.innerHTML = stats
        .slice(0, app.clientWidth < 420 ? 1 : app.clientWidth < 640 ? 2 : 4)
        .map(([a, b]) => `<span>${esc(a)} <b>${esc(b)}</b></span>`)
        .join('')
    const choice = (key, as, values, on = set[key]) => ({
      title: as,
      options: values.map((v) => capital(called(key, v))),
      on: values.indexOf(on),
      pick: (i) => change({ ...set, [key]: values[i] }),
    })
    panel.bar.set({
      controls: [
        ...(groups().length > 1 ? [choice('by', 'who is ranked', opt('by').values, by())] : []),
        choice('period', 'the period', opt('period').values),
        choice('drawn', 'what it shows', opt('drawn').values),
      ],
      stats,
    })
    const W = map.clientWidth,
      H = map.clientHeight,
      room = W >= 120 && H >= 60
    none.hidden = !!any && room
    none.textContent = failed
      ? 'The records could not be read.'
      : !days
        ? 'Reading the records…'
        : any
          ? 'Too small to show this.'
          : days.reading
            ? 'Still being counted for the first time.'
            : `No ${called('measure', got.measure)} on record in this period.`
    if (!none.hidden) {
      off()
      shown = null
      map.innerHTML = ''
      tip.hidden = true
      return
    }
    fr = frame(W, H, days.at.length, set.names)
    go(moves)
    point()
  }

  // ── pointing, and keeping one
  const under = () => {
    const el = pointer && document.elementFromPoint(pointer.clientX, pointer.clientY)
    return el && map.contains(el) ? (el.closest('[data-k]')?.getAttribute('data-k') ?? null) : null
  }
  const lit = () => (pointer ? under() : null)
  function mark() {
    const on = lit()
    for (const g of map.querySelectorAll('[data-k]')) {
      const k = g.getAttribute('data-k')
      g.classList.toggle('lit', k === on)
      g.classList.toggle('off', !!kept && k !== kept)
    }
    for (const g of map.querySelectorAll('.much')) g.classList.toggle('on', g.getAttribute('data-v') === kept)
    return on
  }
  function point() {
    const on = mark(),
      guide = map.querySelector('.guide')
    tip.hidden = !pointer || !shown
    if (tip.hidden) return void guide?.setAttribute('visibility', 'hidden')
    const { x, y } = panel.point(pointer),
      d = fr.nearest(x)
    guide?.setAttribute('visibility', 'visible')
    for (const end of ['x1', 'x2']) guide?.setAttribute(end, fr.mid(d).toFixed(1))
    const had = [...flow.list].filter((p) => p.v[d]).sort((a, b) => a.slots[d] - b.slots[d]),
      moved = (p) => {
        const by = d && p.ranks[d - 1] ? p.ranks[d - 1] - p.ranks[d] : 0
        return by ? `<em>${by > 0 ? '↑' : '↓'}${Math.abs(by)}</em>` : '<em></em>'
      }
    tip.classList.toggle('shares', set.drawn === 'shares')
    tip.innerHTML =
      `<p>${esc(rangeOf(days, d, days.now))}</p>` +
      (had.length
        ? had
            .map(
              (p) =>
                `<div${p.name === on ? ' class=on' : ''}><i style="background:${hue(p.name)}"></i><span>${esc(p.name)}</span>${moved(p)}${told(p.v[d], d)}</div>`,
            )
            .join('') +
          (flow.rest?.[d]
            ? `<div${on === REST ? ' class=on' : ''}><i style="background:${hue(REST)}"></i><span>${flow.count - flow.list.length} more</span><em></em>${told(flow.rest[d], d)}</div>`
            : '')
        : '<p>nothing</p>')
    const w = tip.offsetWidth
    tip.style.left = `${Math.max(4, x + 16 + w < app.clientWidth ? x + 16 : x - 16 - w)}px`
    tip.style.top = `${Math.max(4, Math.min(app.clientHeight - tip.offsetHeight - 4, y + 14))}px`
  }
  function keep(name) {
    kept = name === kept || name === REST ? null : name
    point()
  }
  map.addEventListener('pointermove', (e) => {
    pointer = { clientX: e.clientX, clientY: e.clientY }
    if (shown) point()
  })
  map.addEventListener('pointerleave', () => {
    pointer = null
    point()
  })
  // by where it was pressed and let go, and not by a click: there is none if it was drawn again between the two
  let pressed = null
  map.addEventListener('pointerdown', (e) => {
    pressed = e.button ? null : { x: e.clientX, y: e.clientY }
  })
  map.addEventListener('pointerup', (e) => {
    const near = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6
    pressed = null
    if (!near || !shown) return
    pointer = { clientX: e.clientX, clientY: e.clientY }
    keep(under())
    root.focus({ preventScroll: true })
  })
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !kept) return
    e.stopPropagation()
    keep(null)
  })

  // ── the records: it stays as it was until what other settings ask for is here
  let asked = 0
  async function read(to = set) {
    const mine = ++asked,
      d = await panel.still(panel.data.read('days', { of: to.measure, days: +to.period })).catch(() => null)
    if (mine !== asked) return
    failed = !d && !days
    days = d ?? days
    if (d) got = { measure: to.measure, period: to.period }
    set = to
    work()
    draw(true)
  }
  function change(to) {
    to = { ...to }
    if (to.measure !== got?.measure || to.period !== got?.period) return read(to)
    asked++ // one on its way was for settings that are no more
    set = to
    work()
    draw(true)
  }
  panel.changes(change)
  const heard = panel.data.watch('focus', (d) => {
    focus = d
    if (!days) return
    work()
    draw()
  })
  await heard.first
  await read()
  panel.data.on('work', () => read())
  panel.observe(map, () => draw())
}
