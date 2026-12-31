// Badge: a word or two about the thing it is on. Not to be pressed.
//   badge(into, { text, look }) → { el, set(props), dispose() }     look: one of LOOKS
import { h, names } from '../../el.js'

export const LOOKS = { topic: '', live: 'badge-live' }
export function badge(into, props = {}) {
  let p = { text: '', look: 'topic', ...props }
  const el = h('span'), draw = () => { el.className = names('badge', LOOKS, p.look); el.textContent = p.text }
  draw()
  into?.append(el)
  return { el, set(more) { p = { ...p, ...more }; draw() }, dispose: () => el.remove() }
}
