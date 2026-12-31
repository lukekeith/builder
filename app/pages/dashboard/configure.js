// Configure mode (a tab's menu → Configure): every panel under a dark cover with its tools on it — settings, and
// delete, which asks
// first. It is how a panel with nothing to press is reached: one with no title bar, a thin strip. It lasts until it is
// left (the
// floating button, Escape, or a press on a cover) — over a reload too, which a change of size or a delete brings.
//
//   configure(root, { board, grid, settings, remove, gone })     settings(cell) · remove(cell) · gone()   it was left
//   wasOn(id)     it was on for this dashboard when the page was loaded again
import { LISTED } from '../../lib/views.js'
import { h } from '../../ui/el.js'
import { GEAR } from '../../ui/icons.js'
import { floatbar } from '../../ui/layout/floatbar/floatbar.js'
import { button } from '../../ui/primitive/button/button.js'
import { arrive } from './passage.js'

const TRASH =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/></svg>'
const KEY = 'builder.configure'
export const wasOn = (id) => {
  try {
    return sessionStorage.getItem(KEY) === id
  } catch {
    return false
  }
}

export function configure(root, { board, grid, settings, remove, gone }) {
  try {
    sessionStorage.setItem(KEY, board.id)
  } catch {
    /* no storage: the mode ends with the page */
  }
  const bar = floatbar(root, {
    key: 'builder.configure.bar',
    items: [
      {
        act: 'done',
        icon: GEAR,
        text: 'Configure',
        on: true,
        title: 'configure mode — press to leave it (Esc)',
        onPress: () => done(),
      },
    ],
  })
  arrive(root, bar.el)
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
  const click = (e) => {
    if (e.target.isConnected && e.target.closest('.cfgo') && !e.target.closest('.cfgt')) done()
  } // a press on the cover itself, off the tools: out of configure mode
  const key = (e) => {
    if (e.key === 'Escape' && !document.querySelector('.dialog, .menu, .troubles, .select-menu')) done()
  }
  const seen = new MutationObserver(cover) // a panel drawn again (its settings applied) is covered again
  const done = () => {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      /* nothing kept */
    }
    seen.disconnect()
    root.removeEventListener('click', click)
    removeEventListener('keydown', key)
    bar.dispose()
    for (const o of root.querySelectorAll('.cfgo')) o.remove()
    gone()
  }
  root.addEventListener('click', click)
  addEventListener('keydown', key)
  seen.observe(root, { childList: true, subtree: true })
  cover()
}
