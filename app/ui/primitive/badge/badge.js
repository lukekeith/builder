// Badge: a word or two about the thing it is on. Not to be pressed.
//   badge(into, { text, icon, title, look }) → { el, set(props), dispose() } look: one of LOOKS · icon: its svg, before
//   the text
import { h, names } from '../../el.js'

export const LOOKS = { topic: '', live: 'badge-live' }
/** @param {any} into @param {{ text?: string, look?: string, icon?: string, title?: string }} [props] */
export function badge(into, props = {}) {
  let p = { text: '', look: 'topic', ...props }
  const el = h('span'),
    draw = () => {
      el.className = names('badge', LOOKS, p.look)
      el.innerHTML = p.icon ?? ''
      el.append(p.text)
      if (p.title) el.title = p.title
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
