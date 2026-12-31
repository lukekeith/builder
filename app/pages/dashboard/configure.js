// Configure mode (a tab's menu → Configure): every panel under a dark cover with its tools on it — settings, and
// delete, which asks first. It is how a panel with nothing to press is reached: one with no title bar, a thin strip. It
// lasts until it is left — over a reload too, which a change of size or a delete brings.
// Nothing changed in it is written until it is left (stores/ui/held.js): Save, Escape or a press on the dark outside
// the line round the dashboard keeps it, Cancel has the dashboard as it was.
//
//   configure(root, { board, grid, settings, remove, gone, again })     settings(cell) · remove(cell)
//     gone() it was left · again() the page is to be loaded again
//   wasOn(id)     it was on for this dashboard when the page was loaded again · keptOf(id)   the changes there were
import { LISTED } from '../../lib/views.js'
import { h } from '../../ui/el.js'
import { GEAR } from '../../ui/icons.js'
import { outline } from '../../ui/layout/outline/outline.js'
import { button } from '../../ui/primitive/button/button.js'

const TRASH =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>'
const KEY = 'builder.configure'
const HELD = 'builder.configure.held'
export const wasOn = (id) => {
  try {
    return sessionStorage.getItem(KEY) === id
  } catch {
    return false
  }
}

export const keptOf = (id) => {
  try {
    return wasOn(id) ? JSON.parse(sessionStorage.getItem(HELD)) : null
  } catch {
    return null
  }
}
const keep = (held) => {
  try {
    sessionStorage.setItem(HELD, JSON.stringify(held))
  } catch {
    /* no storage: they end with the page */
  }
}

export function configure(root, { board, grid, settings, remove, gone, again }) {
  if (!wasOn(board.id)) keep(null)
  try {
    sessionStorage.setItem(KEY, board.id)
  } catch {
    /* no storage: the mode ends with the page */
  }
  let saving = false,
    failed = null
  const actions = () => [
    { text: 'Cancel', act: 'cancel', quiet: true, title: 'leave the dashboard as it was', onPress: () => cancel() },
    {
      text: failed ? 'Not saved · try again' : board.unsaved ? 'Save' : 'Done',
      act: 'save',
      title: failed ?? (board.unsaved ? 'keep the changes' : 'nothing was changed'),
      onPress: () => done(),
    },
  ]
  board.hold((held) => {
    keep(held)
    failed = null
    line.set({ actions: actions() })
  })
  const line = outline(document.body, { around: root, look: 'page', onLeave: () => done(), actions: actions() })
  const name = (c) => c.title || LISTED.find((x) => x.id === c.m)?.title || (c.m === 'empty' ? 'Empty panel' : c.m)
  const cfgt = (...buttons) =>
    h('div', { class: 'cfgt', role: 'toolbar' }, ...buttons.map((b) => button(null, { look: 'tool', ...b }).el))
  const tools = (o) => {
    const only = board.cells.length < 2
    o.replaceChildren(
      h('b', {}, name(o.c)),
      cfgt(
        { icon: GEAR, title: 'Settings', label: `settings for ${name(o.c)}`, onPress: () => settings(o.c) },
        {
          icon: TRASH,
          tone: 'danger',
          title: only ? 'the last panel is kept' : 'Delete this panel',
          label: `delete ${name(o.c)}`,
          disabled: only,
          onPress: () => ask(o),
        },
      ),
    )
  }
  const ask = (o) =>
    o.replaceChildren(
      h('b', {}, `Delete “${name(o.c)}”?`),
      h('span', {}, 'Its settings go with it.'),
      cfgt({ text: 'Keep', onPress: () => tools(o) }, { text: 'Delete', tone: 'danger', onPress: () => remove(o.c) }),
    )
  const cover = () => {
    for (const c of board.cells) {
      const el = grid.el(c)
      if (!el || el.querySelector(':scope > .cfgo')) continue
      const o = document.createElement('div')
      o.className = 'cfgo' + (el.clientHeight < 88 ? ' thin' : '')
      o.c = c
      tools(o)
      el.append(o)
    }
  }
  const key = (e) => {
    if (e.key === 'Escape' && !document.querySelector('.dialog, .menu, .troubles, .select-menu')) done()
  }
  const seen = new MutationObserver(cover) // a panel drawn again (its settings applied) is covered again
  const done = async () => {
    if (saving) return
    saving = true
    const r = await board.save()
    saving = false
    if (r.ok) return left()
    failed = r.body?.error ?? 'the monitor did not answer'
    line.set({ actions: actions() })
  }
  const cancel = () => {
    if (saving) return
    const { unsaved } = board
    board.drop()
    left()
    if (unsaved) again() // the panels are drawn as they were changed
  }
  const left = () => {
    try {
      sessionStorage.removeItem(KEY)
      sessionStorage.removeItem(HELD)
    } catch {
      /* nothing kept */
    }
    seen.disconnect()
    removeEventListener('keydown', key)
    line.dispose()
    for (const o of root.querySelectorAll('.cfgo')) o.remove()
    gone()
  }
  addEventListener('keydown', key)
  seen.observe(root, { childList: true, subtree: true })
  cover()
}
