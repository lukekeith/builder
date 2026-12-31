// Side: which side of a box something goes on, chosen on a small drawing of the box, as Figma's alignment is: the side
// it is on is lit, and pressing another moves it there. With the keyboard, an arrow is that side.
//
//   side(into, { value, title, look, onPick }) → { el, set({ value }), dispose() } value: 'top' | 'right' | 'bottom' |
//   'left'
import { names, nothing } from '../../el.js'

export const SIDES = ['top', 'right', 'bottom', 'left']
export const LOOKS = { page: '', form: 'side-form' }
export function side(into, { value = 'bottom', title = '', look = 'page', onPick = nothing } = {}) {
  const el = document.createElement('div')
  el.className = names('side', LOOKS, look)
  el.tabIndex = 0
  el.setAttribute('role', 'radiogroup')
  el.setAttribute('aria-label', title)
  el.innerHTML = SIDES.map((s) => `<i role=radio data-side=${s} aria-label=${s} title=${s}></i>`).join('')
  const show = (v) => {
    value = v
    for (const i of el.children) i.setAttribute('aria-checked', String(i.dataset.side === v))
  }
  const pick = (v) => {
    if (v === value) return
    show(v)
    onPick(v)
  }
  el.addEventListener('click', (e) => {
    const s = e.target.dataset?.side
    if (s) pick(s)
  })
  el.addEventListener('keydown', (e) => {
    const s = { ArrowUp: 'top', ArrowRight: 'right', ArrowDown: 'bottom', ArrowLeft: 'left' }[e.key]
    if (s) {
      e.preventDefault()
      e.stopPropagation()
      pick(s)
    }
  })
  show(value)
  into?.append(el)
  return {
    el,
    set: (p = {}) => {
      if ('value' in p) show(p.value)
    },
    dispose: () => el.remove(),
  }
}
