// Menu: what can be done with a thing, under the button that opens it.
//   menu(into, { items, at, look, onPick }) → { el, set({ items }), dispose() }
//     items { id, name, title, on, danger, disabled } · 'line': a line between two · { ask, items }: a question, with
//     its answers in a row
//     look    one of LOOKS: 'bar', flush under what opens it, or 'card', a small one that floats
//     at      { left, top } of the window, in px · onPick(id)
// What opens it closes it: it listens for nothing outside itself.
import { h, names } from '../../el.js'

export const LOOKS = { bar: '', card: 'menu-card' }
const states = (it) => ['menu-item', it.danger && 'menu-danger', it.on && 'menu-on'].filter(Boolean).join(' ')
/** @param {any} into @param {{ items?: any[], at?: any, look?: string, onPick?: (id: string) => void }} [props] */
export function menu(into, props = {}) {
  let p = { items: [], at: null, look: 'bar', ...props }
  const el = h('div', { class: names('menu', LOOKS, p.look), role: 'menu' })
  el.addEventListener('click', (e) => {
    const id = e.target.closest('.menu-item')?.dataset.id
    if (id != null) p.onPick?.(id)
  })
  const item = (it) =>
    h(
      'button',
      { type: 'button', role: 'menuitem', class: states(it), 'data-id': it.id, disabled: it.disabled, title: it.title },
      it.name,
    )
  const drawn = (it) =>
    it === 'line'
      ? [h('hr')]
      : it.ask
        ? [h('div', { class: 'menu-ask' }, it.ask), h('div', { class: 'menu-row' }, ...it.items.map(item))]
        : [item(it)]
  const draw = () => {
    el.replaceChildren(...p.items.flatMap(drawn))
    if (p.at) {
      el.style.left = `${p.at.left}px`
      el.style.top = `${p.at.top}px`
    }
  }
  draw()
  into?.append(el)
  return {
    el,
    set(more) {
      p = { ...p, ...more }
      draw()
    },
    dispose: () => el.remove(),
  }
}
