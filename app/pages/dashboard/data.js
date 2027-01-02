// The Data tab of a panel's settings: every dataset its chart can show (schema/datasets.js), each with what it is and
// what it is best for. One that is picked is shown in the same chart; under it are the other charts that can show it.
//
//   const d = dataTab({ pick, draw, tiles })
//     pick(dataset id, set)   one was picked; set: the options that have the chart show it
//     draw(shown)             another chart was, for the dataset that is on: one of `ways`
//     tiles(text)             the KPIs of a KPIs panel are others now, which has a list of its own (figures.js)
//   d.el · d.show({ view, on, ways, way, tiles })   view: its name · on: the id of the dataset it shows, or null
//     ways: [{ view, config, title }] the charts that can show that one, way: the one of them it is in
//   Few are all in sight. Of more than FEW, badges over them leave those of one subject.
import { datasetsOf, describe } from '../../schema/datasets.js'
import { toldBy } from '../../schema/metrics.js'
import { h } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { thumb } from './choosing.js'
import { figures } from './figures.js'

const FEW = 8
export function dataTab({ pick, draw, tiles }) {
  const sv = scrollView(),
    badges = h('div', { class: 'tags', role: 'group', 'aria-label': 'subject' }),
    one = h('div', { class: 'data' }, badges, sv.el),
    list = sv.content,
    many = figures({ pick: tiles, under: () => (now.ways.length > 1 ? ways() : null) }),
    el = h('div', { class: 'data' }, one, many.el)
  let now = { view: null, on: null, ways: [], way: null },
    tag = null
  list.classList.add('data-list')

  const badge = (id, text) =>
    h('button', { type: 'button', 'aria-pressed': String(tag === id), onclick: () => only(id) }, text)
  function only(id) {
    tag = id
    render()
    sv.viewport.scrollTop = 0
    badges.querySelector('[aria-pressed=true]')?.focus()
  }
  const ways = () =>
    h(
      'div',
      { class: 'ways', role: 'group', 'aria-label': 'shown as' },
      ...now.ways.map((w) =>
        h('button', {
          type: 'button',
          title: w.title,
          'aria-label': w.title,
          'aria-pressed': String(w === now.way),
          html: thumb(w.view, w.config),
          onclick: () => w !== now.way && draw(w),
        }),
      ),
    )
  /** can: there are others to pick, so it is a button. A chart that cannot be told shows all it has at once */
  function card({ id, config }, can) {
    const d = describe(id, now.view),
      on = id === now.on,
      says = [
        h('span', { class: 'data-name' }, h('b', {}, d.title), ...d.tags.map((t) => h('em', {}, t))),
        h('span', { class: 'data-about' }, d.about),
        h('span', { class: 'data-best' }, h('i', {}, 'Best for: '), d.best),
      ],
      press = () => id !== now.on && pick(id, config)
    return h(
      'div',
      { class: `data-card${on && can ? ' on' : ''}`, 'data-id': id },
      can
        ? h('button', { type: 'button', class: 'data-pick', 'aria-pressed': String(on), onclick: press }, ...says)
        : h('div', { class: 'data-pick' }, ...says),
      on && now.ways.length > 1 ? ways() : null,
    )
  }
  function render() {
    const told = !!toldBy(now.view),
      all = datasetsOf(now.view).filter((d) => !told || Object.keys(d.config).length),
      tags = all.length > FEW ? [...new Set(all.flatMap((d) => describe(d.id, now.view).tags))] : []
    if (!tags.includes(tag)) tag = null
    badges.hidden = !tags.length
    badges.replaceChildren(badge(null, 'All'), ...tags.map((t) => badge(t, t)))
    list.replaceChildren(
      ...all.filter((d) => !tag || describe(d.id, now.view).tags.includes(tag)).map((d) => card(d, told)),
    )
  }
  return {
    el,
    /** is there anything to say of a view? */
    has: (view) => datasetsOf(view).length > 0,
    show(next) {
      const kpis = next.view === 'kpis'
      one.hidden = kpis
      many.el.hidden = !kpis
      const fresh = next.view !== now.view,
        find = () => list.querySelector(`[data-id="${next.on}"]`),
        was = find()?.getBoundingClientRect().top,
        held = list.contains(document.activeElement)
      now = next
      if (kpis) return many.show(next.tiles, fresh)
      if (fresh) tag = null
      render()
      const card = find()
      // the one just picked stays where it was, though the one over it is shorter now
      if (!fresh && was != null && card) sv.viewport.scrollTop += card.getBoundingClientRect().top - was
      else if (card) queueMicrotask(() => card.scrollIntoView({ block: 'nearest' }))
      if (held) card?.querySelector('.data-pick').focus({ preventScroll: true })
    },
    /** it is in sight now: so is the one that is on */
    seen: () => list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }),
  }
}
