// A component, in each of its states: what the stage shows of the Components tab.
//   states() → { el, show(id), leave() }      id: as ui/showcase.js has it · leave(): what was made is disposed
import { h } from '../../ui/el.js'
import { scrollView } from '../../ui/layout/scrollview/scrollview.js'
import { SHOWCASE } from '../../ui/showcase.js'

export function states() {
  const sv = scrollView(),
    all = h('div', { class: 'states' })
  sv.content.append(all)
  const made = []
  /** as much of a panel as a component asks for: the page it is on, and what to do when it goes */
  const panel = {
    page: { doc: document, win: window, at: () => ({ left: 0, top: 0 }) },
    cleanup: (fn) => made.push({ dispose: fn }),
  }
  function leave() {
    for (const c of made.splice(0)) c.dispose()
    all.replaceChildren()
  }
  return {
    el: sv.el,
    leave,
    show(id) {
      leave()
      for (const s of SHOWCASE[id].states) {
        const box = h('div', { class: s.high ? 'high' : null })
        all.append(
          h(
            'section',
            { class: s.wide ? 'wide' : null, 'aria-label': s.name },
            h('h3', {}, s.name, s.note ? h('span', {}, s.note) : null),
            box,
          ),
        ) // on the page first: some are measured as they are made
        made.push(...[s.draw(box, panel)].flat())
      }
    },
  }
}
