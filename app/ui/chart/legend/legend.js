// Legend: what the colors of a chart mean.
//   legend(into, { items }) → { el, set({ items }), dispose() }      items: [{ c: its color, label (HTML), shape }…]
//   shape: '' (a dot) · sq · bar · ring · tri · dia · soft, or more than one: 'sq soft'
import { h } from '../../el.js'

/** @param {any} into @param {{ items?: { c: string, label: string, shape?: string }[] }} [props] */
export function legend(into, { items = [] } = {}) {
  const el = h('ul', { class: 'legend' })
  const set = (v) => {
    el.innerHTML = v.items.map((l) => `<li><i class="${l.shape ?? ''}" style="--c:${l.c}"></i>${l.label}</li>`).join('')
  }
  set({ items })
  into?.append(el)
  return { el, set, dispose: () => el.remove() }
}
