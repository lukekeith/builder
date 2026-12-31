// Choosing a view: the metrics down the side, the kinds of chart as tags over the views (schema/metrics.js). Either is
// enough, and both together narrow it. Each view has a picture of itself, a file (views/<name>/thumb.jpg), not the view
// drawn: what it would show here is seen once it is picked.
//
//   const c = chooser({ views, pick })
//     views   [{ v, off }] those that can be had, the ones that suit the panel's shape first
//     pick(view, shown, metric)  one was chosen; shown (how it is set up) and metric are null where none was picked
//   c.el · c.find  the search box, for the dialog's bar
//   c.show(metric, id)  opened, on a metric (or null, all of them), the view with that id marked
//   thumb(name, config)  the picture, as HTML
//
// A view that can be told what to show has a picture for each metric (thumb-<metric>.jpg), and with its kind of chart
// picked it is offered once for each; the KPIs once more, for several at once. Many cards are put under the metrics'
// headings.
import { apart, CHARTS, chartOf, eachOf, GROUPS, METRICS, metricOf, pictureOf } from '../../schema/metrics.js'
import { esc } from '../../lib/text.js'
import { h } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'

export const thumb = (name, config = {}) =>
  `<img src="/views/${name}/${pictureOf(name, config)}.jpg" alt="" loading="lazy" draggable="false">`
const ICONS = {
  number: '<path d="M5.5 2 4 14M11 2 9.5 14M2 5.5h12M1.5 10.5h12"/>',
  line: '<path d="m1.5 12 4-5 3 3 6-7"/>',
  timeline: '<path d="M1.5 4h7M5 8h9M3 12h6"/>',
  heatmap: '<path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z"/>',
  bar: '<path d="M2 3h11M2 8h7M2 13h4"/>',
  treemap: '<path d="M2 2h12v12H2zM8.5 2v12M8.5 8H14"/>',
  density: '<path d="M8 1.5 13.6 4.8v6.4L8 14.5l-5.6-3.3V4.8z"/>',
  radial: '<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.5"/>',
  board: '<path d="M2 2h3v12H2zM6.5 2h3v8h-3zM11 2h3v5h-3z"/>',
  list: '<path d="M2 4h12M2 8h12M2 12h12"/>',
}
const icon = (kind) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[kind]}</svg>`
const MANY = 16 // more cards than this are put under headings
const fits = (off) => (Math.abs(off) < 0.5 ? '' : off < 0 ? 'Better in a wider panel' : 'Better in a taller panel')

export function chooser({ views, pick }) {
  const byName = new Map(views.map((x, i) => [x.v.name, { ...x, i }])),
    /** the ways a metric can be shown with the views there are, the best suited to the panel first */
    ways = (m) => m.shown.filter((s) => byName.has(s.view)).sort((p, n) => byName.get(p.view).i - byName.get(n.view).i),
    kindsOf = (m) => new Set(ways(m).map((s) => chartOf[s.view])),
    metrics = METRICS.filter((m) => ways(m).length)
  let on = null, // the metric picked
    kind = null, // the kind of chart picked
    marked = null, // the view the panel has
    had = null // and the metric it shows
  const find = h('input', {
      type: 'text',
      class: 'find',
      placeholder: 'Search metrics and charts',
      'aria-label': 'search views',
      spellcheck: 'false',
      oninput: () => {
        // a metric by its name first, then a view by its own, then what a metric is about
        on = want() && (metrics.find((m) => has(m.title)) ?? (views.some(named) ? null : (hits()[0] ?? null)))
        on ||= null
        kind = null
        draw()
      },
    }),
    side = scrollView(),
    main = scrollView(),
    rail = side.content,
    list = main.content,
    tags = h('div', { class: 'tags', role: 'group', 'aria-label': 'chart type' })
  rail.classList.add('rail')
  rail.setAttribute('role', 'navigation')
  rail.setAttribute('aria-label', 'metrics')
  list.classList.add('list')
  const el = h('div', { class: 'vl' }, side.el, h('div', { class: 'views' }, tags, main.el))

  const want = () => find.value.trim().toLowerCase(),
    has = (text) => text.toLowerCase().includes(want()),
    named = ({ v }) => has(v.title) || has(CHARTS[chartOf[v.name]] ?? ''),
    hits = () => metrics.filter((m) => has(`${m.title} ${m.about} ${GROUPS[m.group]}`))
  /** the heading a card is under, or none for one that shows many metrics */
  const headOf = ({ x, m }) => (m ?? metricOf(x.v.name, {}))?.group ?? ''
  const under = (cards) => {
    const order = ['', ...Object.keys(GROUPS)]
    return [...cards].sort((p, n) => order.indexOf(headOf(p)) - order.indexOf(headOf(n)))
  }
  /** what is offered now: [{ x: a view, s: how it is set up, or null, m: the metric it is offered for, or null }] */
  const offered = () => {
    const all = on
      ? ways(on).map((s) => ({ x: byName.get(s.view), s, m: null }))
      : views
          .filter((x) => !want() || named(x))
          .flatMap((x) =>
            kind && apart(x.v.name)
              ? [
                  ...(x.v.name === 'kpis' ? [{ x, s: null, m: null }] : []),
                  ...eachOf(x.v.name).map((e) => ({ x, s: e.shown, m: e.metric })),
                ]
              : [{ x, s: null, m: null }],
          )
    const mine = all.filter(({ x }) => !kind || chartOf[x.v.name] === kind)
    return kind && mine.length > MANY ? under(mine) : mine
  }
  function draw() {
    const found = hits(),
      row = (cls, id, text) =>
        `<button type=button class="${cls}" data-m="${id}"${cls === 'on' ? ' aria-current=true' : ''}>${esc(text)}</button>`
    rail.innerHTML =
      (want() ? '' : row(on ? '' : 'on', '', 'All')) +
      Object.entries(GROUPS)
        .map(([g, name]) => {
          const mine = found.filter((m) => m.group === g)
          return mine.length
            ? `<h4>${esc(name)}</h4>${mine
                .map((m) => row(m === on ? 'on' : kind && !kindsOf(m).has(kind) ? 'no' : '', m.id, m.title))
                .join('')}`
            : ''
        })
        .join('') +
      (found.length ? '' : '<p class=none>No metric matches</p>')
    const can = on ? kindsOf(on) : new Set(views.map((x) => chartOf[x.v.name])),
      tag = (id, text, off) =>
        `<button type=button data-t="${id}" aria-pressed=${(kind ?? '') === id}${off ? ' disabled' : ''}>${text}</button>`
    tags.innerHTML =
      tag('', 'All types') +
      Object.entries(CHARTS)
        .map(([id, name]) => tag(id, icon(id) + name, !can.has(id)))
        .join('')
    const now = offered()
    main.viewport.scrollTop = 0
    const headed = now.length > MANY && !!kind
    list.innerHTML = now.length
      ? now
          .map(({ x: { v, off }, s, m }, i) => {
            const c = chartOf[v.name],
              name = CHARTS[c] ?? ''
            const g = headOf(now[i]),
              head = headed && g && (!i || headOf(now[i - 1]) !== g) ? `<h4>${esc(GROUPS[g])}</h4>` : ''
            return `${head}<button type=button class="vc${v.id === marked && (m ? m === had : !had || !kind) ? ' on' : ''}" data-at=${i} title="${fits(off)}">${thumb(v.name, s?.config)}<span><b>${esc(m?.title ?? v.title)}</b><em>${c ? icon(c) : ''}${name === (m?.title ?? v.title) ? '' : name}</em></span></button>`
          })
          .join('')
      : '<p class=none>Nothing matches that.</p>'
  }
  const see = () => rail.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
  rail.addEventListener('click', (e) => {
    const id = e.target.closest('button')?.dataset.m
    if (id == null) return
    on = metrics.find((m) => m.id === id) ?? null
    if (on && kind && !kindsOf(on).has(kind)) kind = null // it has no such chart: all it has are shown
    draw()
    rail.querySelector('.on')?.focus({ preventScroll: true })
  })
  tags.addEventListener('click', (e) => {
    const id = e.target.closest('button')?.dataset.t
    if (id == null) return
    kind = id && id !== kind ? id : null
    draw()
    tags.querySelector(`[data-t="${id}"]`)?.focus()
  })
  list.addEventListener('click', (e) => {
    const at = e.target.closest('.vc')?.dataset.at
    if (at == null) return
    const { x, s, m } = offered()[+at]
    pick(x.v, s, on ?? m)
  })
  return {
    el,
    find,
    show(metric, id) {
      on = metrics.find((m) => m.id === metric?.id) ?? null
      kind = null
      marked = id
      had = on
      find.value = ''
      draw()
      see()
      find.focus()
    },
  }
}
