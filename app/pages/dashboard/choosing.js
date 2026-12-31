// Choosing a view by what one wants to know: the subjects down the side (schema/subjects.js), and the questions the
// views can answer about the one picked, each with a picture of its view. The picture is a file (views/<name>/
// thumb.jpg), not the view drawn: what it would show here is seen once it is picked.
//
//   const c = chooser({ views, note, pick })
//     views   [{ v, off }] those that can be had, the ones that suit the panel's shape first · note  what the find box
//             has beside it · pick(view, ask, subject)  one was chosen; ask and subject are null under All views
//   c.el · c.show(subject, id)  opened, on a subject (or null, all of them), the view with that id marked
//   thumb(name)  the picture, as HTML · fitSays(off)  how well a view suits the shape, in words
import { GROUPS, SUBJECTS } from '../../schema/subjects.js'
import { esc } from '../../lib/text.js'
import { h } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'

export const thumb = (name) => `<img src="/views/${name}/thumb.jpg" alt="" loading="lazy" draggable="false">`
export const fitSays = (o) =>
  o === 0
    ? 'Fits this panel'
    : Math.abs(o) < 0.5
      ? 'Close fit'
      : o < 0
        ? 'Better in a wider panel'
        : 'Better in a taller panel'

export function chooser({ views, note, pick }) {
  const byName = new Map(views.map((x, i) => [x.v.name, { ...x, i }])),
    /** what can be asked of a subject with the views there are, the best suited to the panel first */
    asks = (s) =>
      s.asks
        .filter((a) => byName.has(a.view))
        .sort((p, n) => Math.abs(byName.get(p.view).off) - Math.abs(byName.get(n.view).off)),
    subjects = SUBJECTS.filter((s) => asks(s).length)
  let on = null, // the subject picked
    open = 'things', // the group whose subjects are shown
    marked = null // the view the panel has
  const find = h('input', {
      type: 'text',
      placeholder: 'What do you want to know? Try lines, cost, waiting',
      'aria-label': 'search views',
      spellcheck: 'false',
      oninput: () => {
        on = find.value.trim() ? (hits()[0] ?? null) : null
        draw()
      },
    }),
    side = scrollView(),
    main = scrollView(),
    rail = side.content,
    list = main.content
  rail.classList.add('rail')
  rail.setAttribute('role', 'navigation')
  rail.setAttribute('aria-label', 'what you want to know')
  list.classList.add('list')
  const el = h(
    'div',
    { class: 'vl' },
    h('div', { class: 'find' }, find, h('small', {}, note)),
    h('div', { class: 'two' }, side.el, main.el),
  )
  const words = (s) =>
    `${s.title} ${s.about} ${GROUPS[s.group]} ${asks(s)
      .map((a) => `${a.ask} ${byName.get(a.view).v.title}`)
      .join(' ')}`.toLowerCase()
  function hits() {
    const want = find.value.trim().toLowerCase()
    if (!want) return subjects
    const named = (s) => (s.title.toLowerCase().includes(want) ? 0 : 1)
    return subjects.filter((s) => words(s).includes(want)).sort((a, b) => named(a) - named(b))
  }
  function drawRail() {
    const all = hits(),
      looking = !!find.value.trim(),
      row = (cls, data, text, more = '') =>
        `<button type=button class="${cls}" ${data}>${esc(text)}${more ? `<em>${more}</em>` : ''}</button>`
    rail.innerHTML =
      (looking ? '' : row(on ? 'g' : 'g on', 'data-all', 'All views')) +
      Object.entries(GROUPS)
        .map(([g, name]) => {
          const mine = all.filter((s) => s.group === g),
            is = looking || open === g
          if (!mine.length) return ''
          return (
            row('g', `data-g="${g}" aria-expanded=${is}`, name, String(mine.length)) +
            (is ? mine.map((s) => row(s === on ? 's on' : 's', `data-s="${s.id}"`, s.title)).join('') : '')
          )
        })
        .join('')
  }
  const card = ({ v, off }, title, at) =>
    `<button type=button class="vc${v.id === marked ? ' on' : ''}" data-at="${at}"><span class=shot>${thumb(v.name)}</span><b>${esc(title)}</b><span class=by><span>${esc(v.title)}</span><span class="fit${off === 0 ? ' ok' : ''}">${fitSays(off)}</span></span></button>`
  function drawList() {
    main.el.scrollTop = 0
    if (on)
      list.innerHTML = `<header><h2>${esc(on.title)}</h2><p>${esc(on.about)}</p></header>${asks(on)
        .map((a, i) => card(byName.get(a.view), a.ask, i))
        .join('')}`
    else if (find.value.trim()) list.innerHTML = '<p class=none>Nothing matches that.</p>'
    else
      list.innerHTML = `<header><h2>All views</h2><p>Pick something at the left to see only the views that can show it.</p></header>${views
        .map((x, i) => card(x, x.v.question, i))
        .join('')}`
  }
  const draw = () => {
    drawRail()
    drawList()
  }
  rail.addEventListener('click', (e) => {
    const b = e.target.closest('button'),
      { g, s } = b?.dataset ?? {}
    if (!b) return
    if (g) {
      open = open === g ? null : g
      if (!find.value.trim()) drawRail()
      return rail.querySelector(`[data-g="${g}"]`)?.focus()
    }
    on = s ? subjects.find((x) => x.id === s) : null
    draw()
    rail.querySelector('.on')?.focus()
  })
  list.addEventListener('click', (e) => {
    const at = e.target.closest('.vc')?.dataset.at
    if (at == null) return
    const a = on && asks(on)[+at]
    pick(a ? byName.get(a.view).v : views[+at].v, a || null, on)
  })
  return {
    el,
    show(subject, id) {
      on = subjects.find((s) => s.id === subject?.id) ?? null
      marked = id
      find.value = ''
      if (on) open = on.group
      draw()
      find.focus()
    },
  }
}
