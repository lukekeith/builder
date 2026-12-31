// The list down the side: every view, every ready-made dashboard, or every component — as rows, or as cards with a
// large picture — found
// by words and by whether it is approved.
//   catalogList({ onRecords }) → { el, show(state, { sample }), step(by) → the id beside the one on show, refresh() }
import { LISTED } from '../../lib/views.js'
import { GRIDS } from '../../lib/grids.js'
import { seatView } from '../../lib/seat.js'
import { domainOf } from '../../stores/root.js'
import { grid } from '../grid/index.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { SHOWCASE } from '../../ui/showcase.js'
import { addressOf, kept } from './state.js'
import { h } from '../../ui/el.js'
import { tabs as choices } from '../../ui/primitive/tabs/tabs.js'
import { esc } from '../../lib/text.js'

const GROUPS = { machine: 'Whole machine', fleet: 'A fleet run', project: 'One project', feature: 'One feature' }
const ABOUT = {
  viz: 'Where views are tried, read about and approved before they go on the <a href="/">dashboard</a>. ↑ ↓ to switch.',
  grids: 'Views laid out together, as ready-made dashboards. Drag the line between two to resize them.',
  components: 'What every page is made of, each in every state it can be in.',
}
const PARTS = { primitive: 'Controls', layout: 'Layout', chart: 'Of a chart' }
const FIRST = { viz: LISTED[0].id, grids: GRIDS[0].id, components: Object.keys(SHOWCASE)[0] }
const TABS = [
  ['viz', 'Views'],
  ['grids', 'Dashboards'],
  ['components', 'Components'],
]
const row = (id, picture, title, about, ok = false) =>
  `<a href="#${id}" data-id="${id}">${picture ? '<span></span>' : ''}<b>${esc(title)}${ok ? ' <em title="approved for dashboards">✓</em>' : ''}</b><i>${esc(about)}</i></a>`

const DRAWS = 3000 // ms a preview draws for before it holds still
/** a preview holds still once it has drawn, and moves while its row is pointed at: a dozen views drawing at once would
    take the page's time from the one on the stage */
function holding(box, view) {
  let timer = 0
  const later = (ms) => {
    clearTimeout(timer)
    timer = setTimeout(() => (box.closest('a')?.matches(':hover') ? later(500) : view.pause(true)), ms)
  }
  view.drawn.then(() => later(DRAWS))
  return {
    go() {
      clearTimeout(timer)
      view.pause(false)
    },
    rest: () => later(150),
    dispose() {
      clearTimeout(timer)
      view.dispose()
    },
  }
}

export function catalogList({ onRecords, sample }) {
  const sv = scrollView(),
    el = h('nav', { class: 'list', 'aria-label': 'views' }, sv.el),
    rows = h('div', { class: 'list-rows' }),
    none = h('p', { class: 'list-none', hidden: true }, 'Nothing matches.'),
    about = h('p')
  const form = kept('form', 'list'),
    approved = kept('state', 'all')
  let state = null,
    tab = null,
    records = sample
  const tabs = choices(null, {
    items: TABS,
    value: 'viz',
    label: 'what is listed',
    onPick: (to) => {
      location.hash = '#' + addressOf(to, FIRST[to])
    },
  })
  const whose = choices(null, {
    items: [
      ['sample', 'Sample data'],
      ['mine', 'This machine'],
    ],
    value: records ? 'sample' : 'mine',
    label: 'which records the views are drawn from',
    onPick: (to) => {
      records = to === 'sample'
      pictures(true)
      onRecords(records)
    },
  })
  const words = h('input', {
    type: 'search',
    placeholder: 'Filter by name or question…',
    'aria-label': 'filter the list',
    autocomplete: 'off',
    spellcheck: 'false',
  })
  const states = choices(null, {
    items: [
      ['all', 'All'],
      ['yes', 'Approved'],
      ['no', 'Not approved'],
    ],
    value: approved.get(),
    label: 'approved or not',
    group: 'state',
    onPick: (to) => {
      approved.set(to)
      filter()
    },
  })
  const forms = choices(null, {
    items: [
      ['list', 'List'],
      ['cards', 'Grid'],
    ],
    value: form.get(),
    label: 'how the list is drawn',
    onPick: (to) => {
      form.set(to)
      shape()
    },
  })
  sv.content.append(
    h('div', { class: 'list-head' }, h('h1', {}, 'Builder viz catalog'), about, h('div', {}, tabs.el, whose.el)),
    h('div', { class: 'list-find' }, words, h('div', {}, states.el, forms.el)),
    rows,
    none,
  )

  // a picture is loaded when it comes into sight and dropped when it leaves, so only a few views run at once
  const drawn = new Map(),
    boxes = () => rows.querySelectorAll(':scope > a > span') // the box of a picture → the view in it
  const drop = (box) => {
    drawn.get(box)?.dispose()
    drawn.delete(box)
    box.replaceChildren()
  }
  const draw = (box, on) => {
    if (!on) return drop(box)
    if (drawn.has(box)) return
    const el = h('div', { 'aria-hidden': 'true' }),
      id = box.parentElement.dataset.id,
      domain = domainOf(window, records),
      g = GRIDS.find((x) => addressOf('grids', x.id) === id)
    el.inert = true
    box.append(el)
    drawn.set(box, holding(box, g ? grid(el, g, { domain }) : seatView(el, { view: id, form: 'embed', domain })))
  }
  for (const [ev, what] of [
    ['mouseover', 'go'],
    ['mouseout', 'rest'],
  ])
    rows.addEventListener(ev, (e) => {
      const a = e.target.closest('a')
      if (a && !a.contains(e.relatedTarget)) drawn.get(a.querySelector(':scope > span'))?.[what]()
    })
  const seen = new Set(),
    sight = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (e.isIntersecting) seen.add(e.target)
          else seen.delete(e.target)
          draw(e.target, e.isIntersecting)
        }
      },
      { rootMargin: '120px' },
    )
  const fit = new ResizeObserver((es) => {
    for (const e of es) e.target.style.setProperty('--k', (e.contentRect.width / 960).toFixed(4))
  })
  function pictures(again = false) {
    if (again) for (const b of [...drawn.keys()]) drop(b)
    sight.disconnect()
    fit.disconnect()
    seen.clear()
    for (const b of boxes()) {
      sight.observe(b)
      fit.observe(b)
    }
  }
  const shape = () => {
    rows.classList.toggle('cards', form.get() === 'cards')
    pictures(true)
    rows.querySelector(':scope > .on')?.scrollIntoView({ block: 'nearest' })
  }
  /** the words of a row, and none of its picture's */
  const said = (x) =>
    [...x.children]
      .filter((c) => c.tagName !== 'SPAN')
      .map((c) => c.textContent)
      .join('')
  /** every word typed has to be in a row's name, question, number or group; and it is approved, or not */
  function filter() {
    const q = words.value.toLowerCase().split(/\s+/).filter(Boolean),
      n = { all: 0, yes: 0, no: 0 },
      want = approved.get()
    let head = null,
      any = false
    for (const x of rows.children) {
      if (x.tagName === 'H2') {
        head = x
        head.hidden = true
        continue
      }
      const s = LISTED.find((v) => v.id === x.dataset.id),
        text = `${s?.n ?? ''} ${said(x)} ${head?.textContent ?? ''}`.toLowerCase(),
        hit = q.every((w) => text.includes(w)),
        is = s?.approved ? 'yes' : 'no'
      if (hit) {
        n.all++
        n[is]++
      }
      x.hidden = !hit || (!!s && want !== 'all' && want !== is) // a dashboard is neither: only the words count for it
      if (!x.hidden) {
        any = true
        if (head) head.hidden = false
      }
    }
    states.el.hidden = tab !== 'viz'
    whose.el.hidden = forms.el.hidden = tab === 'components'
    states.set({ counts: n })
    none.hidden = any
  }
  words.addEventListener('input', filter)
  words.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      words.value = ''
      filter()
    }
  })
  function fill() {
    for (const b of [...drawn.keys()]) drop(b)
    rows.innerHTML =
      tab === 'components'
        ? Object.entries(PARTS)
            .map(
              ([group, name]) =>
                `<h2>${name}</h2>` +
                Object.entries(SHOWCASE)
                  .filter(([, c]) => c.group === group)
                  .map(([id, c]) => row(addressOf(tab, id), null, id, c.about))
                  .join(''),
            )
            .join('')
        : tab === 'grids'
          ? '<h2>Ready-made</h2>' + GRIDS.map((g) => row('grid:' + g.id, true, g.title, g.about)).join('')
          : Object.entries(GROUPS)
              .map(
                ([scope, name]) =>
                  `<h2>${name}</h2>` +
                  LISTED.filter((s) => s.scope === scope)
                    .map((s) => row(s.id, true, s.title, s.question, s.approved))
                    .join(''),
              )
              .join('')
    about.innerHTML = ABOUT[tab]
    rows.classList.toggle('words', tab === 'components')
    rows.classList.toggle('cards', tab !== 'components' && form.get() === 'cards')
    filter()
    pictures()
  }
  const mark = () => {
    const id = addressOf(state.tab, state.id)
    for (const a of rows.querySelectorAll(':scope > a')) {
      a.classList.toggle('on', a.dataset.id === id)
      if (a.dataset.id === id) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
  }
  return {
    el,
    show(s) {
      const first = !state
      state = s
      if (tab !== s.tab) {
        tab = s.tab
        tabs.set({ value: tab })
        fill()
      }
      mark()
      if (first) rows.querySelector(':scope > .on')?.scrollIntoView({ block: 'nearest' })
    },
    /** the row before or after the one on show, among those that are not filtered out */
    step(by) {
      const all = [...rows.querySelectorAll(':scope > a:not([hidden])')],
        i = all.findIndex((a) => a.classList.contains('on'))
      if (!all.length) return null
      const to = all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length]
      to.scrollIntoView({ block: 'nearest' })
      return to.dataset.id
    },
    refresh() {
      fill()
      mark()
    },
  }
}
