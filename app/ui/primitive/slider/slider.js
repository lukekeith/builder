// Slider: a number between two ends, dragged to, with what it comes to said beside it. With the keyboard, the arrows.
//
//   slider(into, { value, min, max, step, title, look, said, onInput, onPick }) → { el, set({ value }), dispose() }
//     said(n)      it in words, in place of the number · onInput(n)  as it is dragged · onPick(n)  once let go of
import { names, nothing } from '../../el.js'

export const LOOKS = { page: '', form: 'slider-form' }
export function slider(
  into,
  {
    value = 0,
    min = 0,
    max = 100,
    step = 1,
    title = '',
    look = 'page',
    said = (n) => String(n),
    onInput = nothing,
    onPick = nothing,
  } = {},
) {
  const el = document.createElement('div'),
    range = document.createElement('input'),
    says = document.createElement('output')
  el.className = names('slider', LOOKS, look)
  for (const [k, v] of Object.entries({ type: 'range', min, max, step, 'aria-label': title }))
    range.setAttribute(k, String(v))
  const show = (n) => {
    range.value = String(n)
    says.textContent = said(+range.value)
    range.setAttribute('aria-valuetext', says.textContent)
    // how much of the track is behind the handle
    el.style.setProperty('--at', `${((+range.value - min) / (max - min)) * 100}%`)
  }
  range.addEventListener('input', () => {
    show(range.value)
    onInput(+range.value)
  })
  range.addEventListener('change', () => onPick(+range.value))
  el.append(range, says)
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
