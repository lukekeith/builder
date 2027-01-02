// The Data tab of a KPIs panel: every KPI there is, to tick those it shows. Searched, and by what they are about.
//
//   const f = figures({ pick, under })
//     pick(text)   the tiles it is to show now (schema/tiles.js), after one was ticked or taken off
//     under(id)    what goes under the one that is shown by itself: the other charts for it, or null
//   f.el · f.show(text, fresh)   the tiles it shows; fresh: of another panel, so nothing is searched for
//
// One taken off and ticked again in the same sitting is drawn as it was, last in the list. Their order, and how each is
// drawn, are the panel's own edit mode's (views/kpis/draw.js).
import { describe } from '../../schema/datasets.js'
import { GROUPS, KPIS } from '../../schema/kpi.js'
import { read, toggled } from '../../schema/tiles.js'
import { h } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'

const ON = 'on' // the badge that leaves those on the panel
const ABOUT = new Map(KPIS.map((k) => [k.id, describe(k.id, 'kpis')]))
const TAGS = [...new Set(KPIS.flatMap((k) => ABOUT.get(k.id).tags))]
const TICK =
  '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2.5 6.3 2.4 2.4 4.6-5.2"/></svg>'

export function figures({ pick, under }) {
  const find = h('input', {
      type: 'search',
      class: 'data-find',
      placeholder: `Search ${KPIS.length} KPIs`,
      'aria-label': 'search the KPIs',
      spellcheck: 'false',
      oninput: () => filtered(),
    }),
    badges = h('div', { class: 'tags', role: 'group', 'aria-label': 'subject' }),
    sv = scrollView(),
    list = sv.content,
    el = h('div', { class: 'data' }, find, badges, sv.el)
  list.classList.add('data-list', 'data-figures')
  let text = '', // the tiles on the panel
    tag = null, // a subject, ON, or null for all
    held = new Set() // under ON: those that were on the panel when it was pressed, so one taken off can be put back
  const was = new Map() // KPI → its tile as it was when it was taken off

  const on = () => new Set(read(text).map((t) => t.id))
  function filtered() {
    render()
    sv.viewport.scrollTop = 0
  }
  const badge = (id, words) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': String(tag === id),
        onclick: () => {
          tag = id
          held = on()
          filtered()
          badges.querySelector('[aria-pressed=true]')?.focus()
        },
      },
      words,
    )
  const wanted = (k) => {
    const { title, about, best, tags } = ABOUT.get(k.id),
      said = `${title} ${about} ${best} ${tags.join(' ')} ${GROUPS[k.group]}`.toLowerCase()
    return (
      (!tag || (tag === ON ? held.has(k.id) : tags.includes(tag))) &&
      find.value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((w) => said.includes(w))
    )
  }
  function press(id) {
    const row = () => list.querySelector(`[data-id="${id}"]`),
      top = row().getBoundingClientRect().top,
      tile = read(text).find((t) => t.id === id)
    if (tile && on().size === 1) return // a panel shows one at least
    if (tile) was.set(id, tile)
    pick(toggled(text, id, was.get(id)))
    // it stays where it was pressed, though one over it may be taller or shorter now
    sv.viewport.scrollTop += (row()?.getBoundingClientRect().top ?? top) - top
    row()?.querySelector('.data-pick').focus({ preventScroll: true })
  }
  function row({ id }, ids) {
    const d = ABOUT.get(id),
      is = ids.has(id),
      alone = is && ids.size === 1
    return h(
      'div',
      { class: `data-card${is ? ' on' : ''}`, 'data-id': id },
      h(
        'button',
        {
          type: 'button',
          class: 'data-pick',
          role: 'checkbox',
          'aria-checked': String(is),
          'aria-disabled': alone ? 'true' : null,
          title: alone ? 'A panel shows one KPI at least: tick another first' : null,
          onclick: () => press(id),
        },
        h('i', { class: 'data-tick', html: TICK }),
        h('span', { class: 'data-name' }, h('b', {}, d.title), ...d.tags.map((t) => h('em', {}, t))),
        h('span', { class: 'data-about', title: d.about }, d.about),
      ),
      alone ? under(id) : null,
    )
  }
  function render() {
    const ids = on(),
      found = Object.entries(GROUPS)
        .map(([g, name]) => ({ name, all: KPIS.filter((k) => k.group === g && wanted(k)) }))
        .filter((g) => g.all.length)
    badges.replaceChildren(badge(null, 'All'), badge(ON, `On the panel ${ids.size}`), ...TAGS.map((t) => badge(t, t)))
    list.replaceChildren(
      ...found.flatMap(({ name, all }) => [h('h4', {}, name), ...all.map((k) => row(k, ids))]),
      h(
        'p',
        {},
        found.length
          ? 'To change their order, or how one is drawn, use the grid button in the panel’s title bar.'
          : 'No KPI matches that.',
      ),
    )
  }
  return {
    el,
    show(next, fresh) {
      text = next
      if (fresh) {
        tag = null
        find.value = ''
        was.clear()
      }
      render()
    },
  }
}
