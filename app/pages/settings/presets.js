// A view's presets — ready-made ones to pick from, the person's own first — and the form that sets it up
// (form.js). A dashboard's panel settings have them as tabs; the catalog's Configure has the presets as a
// list down its left side and the form in a panel of its own (split). A preset is made from what is set, saved again
// after a change, and renamed, copied and deleted from the menu under its three dots. The ones that come with a view
// are its docs' examples (views/<view>/docs.js); the person's own are in the monitor's database, never in a file
// (monitor/dashboards/presets.mjs).
//
//   const p = presets({ read, use, shot, onPick, split }) p.el: the tabs, or (split) the form alone and p.list the
//   list · p.form: where the form goes · p.tab('presets' | 'configure')
//     read()          how the view is set up now: { config, look: { bar, live }, memory }  (lib/setup.js)
//     use(preset)     one was picked: set the view up so, and draw the form
//     shot(box, preset)   draw the view set up so in the box
//     data            { el, seen() it is in sight now }, for a tab of its own between the two
//     onPick(id)      the one of the person's own that is being worked on now, or null
//   p.open(view, { on, was, fresh }) show a view's · on: the one being worked on · was: the set-up of the panel, to go
//   back to
//   p.offer(has)      whether the tab of data is there, for the view that is open
//   p.changed()       the set-up is another one now
//   presetsOf(view, fresh) → { builtin, mine } · known(viz, id) → one of the person's own, once they are read
import { h, nothing } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { button } from '../../ui/primitive/button/button.js'
import { menu as menuOf } from '../../ui/primitive/menu/menu.js'
import { tabs as tabsOf } from '../../ui/primitive/tabs/tabs.js'
import { match, same } from '../../lib/setup.js'
import { domainOf } from '../../stores/root.js'

const icon = (d) =>
  `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const DOTS =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>',
  PLUS = icon('M8 3.5v9M3.5 8h9')
const el = (tag, cls = '', ...inside) => h(tag, cls ? { class: cls } : {}, ...inside)
/** a button of the presets' own: a card's picture, its dots, New */
const own = (cls, html, run, title = null) =>
  h('button', {
    type: 'button',
    class: cls,
    title,
    'aria-label': title,
    html,
    onclick: (e) => {
      e.stopPropagation()
      run()
    },
  })
/** a small one, in the foot and in a question */
const small = (text, onPress, tone = null) =>
  button(null, {
    text,
    tone,
    look: 'small',
    onPress: (e) => {
      e.stopPropagation()
      onPress()
    },
  }).el

const store = domainOf(window).presets,
  asked = new Map() // by view: what was asked for
export function presetsOf({ id: viz, name }, fresh = false) {
  if (fresh || !asked.has(viz)) {
    const docs = import(`../../views/${name}/docs.js`).then(
        (m) => m.default.examples,
        () => [],
      ),
      own = store.mine(viz, fresh)
    asked.set(
      viz,
      Promise.all([docs, own]).then(([examples, mine]) => ({
        builtin: (examples.length ? examples : [{ name: 'As it comes', params: {} }]).map((e) => ({
          name: e.name,
          about: e.about,
          config: e.params,
        })),
        mine,
      })),
    )
  }
  return asked.get(viz)
}
export const known = (viz, id) => store.known(viz, id)

/** the menu under the three dots: [name, run] each; shut by a press elsewhere, Escape, or one being chosen */
function menu(dots, items) {
  if (dots.getAttribute('aria-expanded') === 'true') return
  const { el: m } = menuOf(document.body, {
      look: 'card',
      items: items.map(([name], id) => ({ id, name, danger: name === 'Delete' })),
      onPick: (id) => {
        shut()
        items[id][1]()
      },
    }),
    r = dots.getBoundingClientRect()
  const away = (e) => {
      if (!m.contains(e.target) && !dots.contains(e.target)) shut()
    },
    blur = () => shut()
  const key = (e) => {
    const all = [...m.children],
      by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (e.key === 'Escape') {
      shut()
      dots.focus()
    } else if (by) all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  function shut() {
    m.remove()
    dots.removeAttribute('aria-expanded')
    removeEventListener('pointerdown', away, true)
    removeEventListener('keydown', key, true)
    removeEventListener('blur', blur)
    removeEventListener('wheel', away, true)
  }
  dots.setAttribute('aria-expanded', 'true')
  m.style.left = `${Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth))}px`
  m.style.top = `${r.bottom + 4 + m.offsetHeight > innerHeight ? r.top - 4 - m.offsetHeight : r.bottom + 4}px`
  addEventListener('pointerdown', away, true)
  addEventListener('keydown', key, true)
  addEventListener('blur', blur)
  addEventListener('wheel', away, true)
  m.firstChild.focus()
}
const TABS = [
  ['presets', 'Presets'],
  ['data', 'Data'],
  ['configure', 'Configure'],
]
export function presets({ read, use, shot, onPick = nothing, split = false, data = null }) {
  const list = scrollView(),
    sv = scrollView(),
    foot = el('div', 'prs-foot'),
    tabs = tabsOf(null, {
      look: 'pill',
      paged: true,
      items: TABS.filter(([id]) => id !== 'data'),
      onPick: (id) => tab(id),
    }),
    panes = {
      presets: el('div', 'prs-pane', list.el),
      ...(data && { data: el('div', 'prs-pane', data.el) }),
      configure: el('div', 'prs-pane', sv.el, foot),
    },
    root = split ? el('div', 'prs', panes.configure) : el('div', 'prs', tabs.el, ...Object.values(panes)),
    side = split ? el('div', 'prs', panes.presets) : null
  list.content.classList.add('prs-list')
  list.content.classList.toggle('rows', split)
  sv.content.classList.add('pform')
  for (const [id, name] of TABS) {
    if (!panes[id]) continue
    panes[id].setAttribute('role', 'tabpanel')
    panes[id].setAttribute('aria-label', name)
  }
  let view = null,
    all = { builtin: [], mine: [] },
    on = null,
    was = null,
    at = 'configure',
    stale = true,
    naming = false,
    renaming = null,
    cards = []
  const pick = (id) => {
    if (on !== id) {
      on = id
      onPick(id)
    }
  }

  function tab(id) {
    if (split) {
      if (stale && view) draw()
      return
    }
    at = id
    tabs.set({ value: id })
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== id
    if (id === 'presets' && stale) draw()
    else mark()
    if (id === 'data') data.seen()
  }
  const now = () => match(view, all, read(), on)
  /** which card is on, and what the foot says */
  function mark() {
    if (!view) return
    const it = now(),
      set = all.mine.find((p) => p.id === on) ?? it ?? (was && same(view, was, read()) ? was : null)
    for (const { card, p } of cards) {
      card.classList.toggle('on', p === set)
      card.querySelector('.prs-pick').setAttribute('aria-pressed', p === set)
    }
    if (!naming) says(it)
  }
  function says(it) {
    const from = all.mine.find((p) => p.id === on),
      edited = from && it !== from,
      text = el('span')
    if (from ?? it) text.append(el('b', '', (from ?? it).name), edited ? ' · changed' : '')
    else text.textContent = 'Not a preset yet'
    text.title = text.textContent
    foot.replaceChildren(
      text,
      ...(edited
        ? [small('Save as new', ask), small('Save', save, 'primary')]
        : it
          ? [small('Save as new', ask)]
          : [small('Save as preset', ask)]),
    )
  }
  /** a field to type a name in: Enter or the button takes it, Escape or leaving it empty does not */
  function named(value, done, cancel) {
    const i = el('input', 'prs-name')
    i.type = 'text'
    i.value = value
    i.maxLength = 60
    i.placeholder = 'Name of the preset'
    i.spellcheck = false
    i.setAttribute('aria-label', 'name of the preset')
    i.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') {
        e.preventDefault()
        done(i.value)
      } else if (e.key === 'Escape') cancel()
    })
    return i
  }
  const complain = (box, why) => {
    box.querySelector('.prs-why')?.remove()
    const p = el('p', 'prs-why', why)
    p.setAttribute('role', 'alert')
    box.append(p)
  }
  function ask() {
    naming = true
    tab('configure')
    const done = () => {
        naming = false
        mark()
      },
      go = async () => {
        const mine = view,
          r = await store.create({ viz: view.id, name: i.value, ...read() })
        if (mine !== view) return
        if (r.why) {
          complain(foot, r.why)
          return i.focus()
        }
        stale = true
        naming = false
        pick(r.got.id)
        if (split) draw()
        else mark()
      },
      i = named('', go, done)
    foot.replaceChildren(i, small('Cancel', done), small('Save', go, 'primary'))
    i.focus()
  }
  async function save() {
    const mine = view,
      r = await store.change(on, read())
    if (mine !== view) return
    if (r.why) return complain(foot, r.why)
    put()
  }
  const put = () => {
    stale = true
    if (split || at === 'presets') draw()
    else mark()
  }
  /**
   * one more of the person's own, set up as `of` is: it is the one being worked on, and its name is ready to be typed
   * over
   */
  async function add(name, of, box) {
    const mine = view,
      has = new Set(all.mine.map((p) => p.name.toLowerCase()))
    let n = 1,
      says = name.slice(0, 54)
    while (has.has(says.toLowerCase())) says = `${name.slice(0, 54)} ${++n}`
    const { config, look = read().look, memory = null } = of,
      r = await store.create({ viz: view.id, name: says, config, look, memory })
    if (mine !== view) return
    if (r.why) return complain(box, r.why)
    naming = false
    renaming = r.got.id
    pick(r.got.id)
    use(r.got)
    draw()
  }

  function cardOf(p, mine) {
    const box = el('span', 'prs-shot'),
      name = el('b', '', p.name),
      go = own('prs-pick', '', () => {
        go.focus({ preventScroll: true })
        naming = false
        pick(mine ? p.id : null)
        use(p)
        mark()
      }),
      card = el('div', 'prs-card', go)
    go.append(box, name)
    if (p.about) go.append(el('small', '', p.about))
    go.title = p.about ? `${p.name}: ${p.about}` : p.name
    const acts = []
    if (mine) {
      const rename = () => {
        // left, it keeps the name typed; Escape puts the old one back
        let over = false
        const back = () => {
          if (over) return
          over = true
          i.remove()
          name.hidden = false
          card.querySelector(':scope > .prs-why')?.remove()
        }
        const take = async (to) => {
          if (over) return
          if (!to.trim() || to.trim() === p.name) return back()
          over = true
          const r = await store.change(p.id, { name: to })
          if (r.why) {
            over = false
            complain(card, r.why)
          } else put()
        }
        const i = named(p.name, take, back)
        name.hidden = true
        card.append(i)
        i.focus()
        i.select()
        i.addEventListener('blur', () => {
          if (document.hasFocus()) take(i.value)
        })
      }
      const drop = () => {
        const over = el(
          'div',
          'prs-ask',
          el('p', '', `Delete “${p.name}”?`),
          el(
            'div',
            '',
            small('Keep', () => over.remove()),
            small(
              'Delete',
              async () => {
                const r = await store.remove(p.id)
                if (r.why) return complain(card, r.why)
                if (on === p.id) pick(null)
                draw()
              },
              'danger',
            ),
          ),
        )
        card.append(over)
        over.querySelector('button').focus()
      }
      if (!split)
        acts.push([
          'Edit',
          () => {
            go.click()
            tab('configure')
          },
        ])
      acts.push(['Rename', rename], ['Duplicate', () => add(`${p.name} copy`, p, card)], ['Delete', drop])
      if (renaming === p.id) {
        renaming = null
        queueMicrotask(rename)
      }
    } else if (p !== was) acts.push(['Duplicate', () => add(`${p.name} copy`, p, card)])
    if (acts.length) {
      const dots = own('prs-dots', DOTS, () => menu(dots, acts), `${p.name}: more`)
      dots.setAttribute('aria-haspopup', 'menu')
      card.append(dots)
    }
    cards.push({ card, p, box })
    return card
  }
  function draw() {
    stale = false
    cards = []
    const part = (title, items, more = null, none = '', cls = '') => {
      const h = el('h4', '', title, more)
      return el('section', cls, h, items.length ? el('div', 'prs-cards', ...items) : el('p', '', none))
    }
    const lost = was && !match(view, all, was) // set up like no preset there is: it can be gone back to
    list.content.replaceChildren(
      ...(lost ? [part('This panel', [cardOf(was, false)])] : []),
      part(
        'Yours',
        all.mine.map((p) => cardOf(p, true)),
        own(
          'prs-new',
          `${PLUS}<span>New</span>`,
          () => add('New preset', read(), list.content.querySelector('.mine')),
          'make a preset of what is set now',
        ),
        'Set the view up as you like it, then press New to keep it.',
        'mine',
      ),
      part(
        'Built in',
        all.builtin.map((p) => cardOf(p, false)),
      ),
    )
    for (const { p, box } of cards) shot(box, p)
    mark()
  }
  // the arrow keys, on a preset that was just picked, pick the one that way of it: down the list, or across the cards
  list.content.addEventListener('keydown', (e) => {
    const from = e.target.closest?.('.prs-pick'),
      by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (!from || !by || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation() // not the catalog's own list of views
    const all = [...list.content.querySelectorAll('.prs-pick')],
      at = from.getBoundingClientRect()
    const next = by[0]
      ? all[all.indexOf(from) + by[0]]
      : all
          .map((b) => ({ b, r: b.getBoundingClientRect() }))
          .filter(({ r }) => (r.top - at.top) * by[1] > 4)
          .sort((p, n) => (p.r.top - n.r.top) * by[1] || Math.abs(p.r.left - at.left) - Math.abs(n.r.left - at.left))[0]
          ?.b
    if (next) {
      next.focus()
      next.click()
    }
  })
  tab('configure')
  return {
    el: root,
    list: side,
    form: sv.content,
    tab,
    get at() {
      return at
    },
    get on() {
      return on
    },
    async open(v, { on: id = null, was: panel = null, fresh = false } = {}) {
      const other = view !== v
      view = v
      on = id
      was = panel && { ...panel, name: 'As it is now' }
      naming = false
      stale = true
      if (other) {
        all = { builtin: [], mine: [] }
        list.content.replaceChildren()
        cards = []
      }
      const got = await presetsOf(v, fresh)
      if (view !== v) return
      all = got
      if (on && !all.mine.some((p) => p.id === on)) pick(null)
      if (split || at === 'presets') draw()
      else mark()
    },
    changed: mark,
    /** is there anything to choose from in the Data tab? */
    offer(has) {
      tabs.set({ items: TABS.filter(([id]) => id !== 'data' || has), value: at })
      if (!has && at === 'data') tab('configure')
    },
  }
}
