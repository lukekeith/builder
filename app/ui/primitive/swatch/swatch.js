// Swatch: a colour, chosen from the palette (lib/palette.js). The button is the colour; pressing it opens the palette.
//   swatch(into, { value, title, look, onPick }) → { el, set({ value }), dispose() } value: a colour's name, as the
//   palette has it: 'blue', 'amber-500'
import { INK, colorOf, palette, steer } from '../../../lib/palette.js'
import { names, nothing } from '../../el.js'

export const LOOKS = { page: '', form: 'swatch-form' }
/**
 * @param {any} into
 * @param {{ value?: string, title?: string, look?: string, onPick?: (name: string) => void }} [props]
 */
export function swatch(into, { value, title = '', look = 'page', onPick = nothing } = {}) {
  const el = document.createElement('div') // not a <button>: a label round it would press it for a click on its words
  let pop = null
  el.className = names('swatch', LOOKS, look)
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  el.setAttribute('aria-label', title)
  const draw = () => {
    el.style.setProperty('--c', colorOf(value) ?? INK.dim)
    el.innerHTML = `<i></i>${value}`
  }
  const away = (e) => {
      if (!pop?.contains(e.target) && !el.contains(e.target)) shut()
    },
    key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        shut()
        el.focus()
      }
    }
  const shut = () => {
    pop?.remove()
    pop = null
    removeEventListener('pointerdown', away, true)
    removeEventListener('keydown', key, true)
    removeEventListener('blur', shut)
    removeEventListener('scroll', shut, true)
  }
  const open = () => {
    pop = document.createElement('div')
    pop.className = 'swatch-pop'
    pop.innerHTML = `<header style="--c:${colorOf(value) ?? INK.dim}"><i></i>${title || 'Color'}<span>${value}</span><button aria-label=close><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></header>${palette('sw', value)}`
    pop.querySelector('header button').addEventListener('click', () => {
      shut()
      el.focus()
    })
    document.body.append(pop)
    const r = el.getBoundingClientRect(),
      h = pop.offsetHeight
    pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left))}px`
    pop.style.top = `${r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`
    pop.addEventListener('keydown', (e) => {
      steer(e)
      if (e.key.startsWith('Arrow')) e.stopPropagation()
    })
    pop.addEventListener('click', (e) => {
      const n = e.target.closest('[data-col]')?.dataset.col
      if (!n) return
      shut()
      if (n !== value) {
        value = n
        draw()
        onPick(n)
      }
    })
    addEventListener('pointerdown', away, true)
    addEventListener('keydown', key, true)
    addEventListener('blur', shut) // a press in a view
    addEventListener('scroll', shut, true) // it is placed by the button, which has moved
    ;(pop.querySelector('.pal .on') ?? pop.querySelector('.pal button')).focus({ preventScroll: true })
  }
  const press = () => (pop ? shut() : open())
  el.addEventListener('click', (e) => {
    e.preventDefault()
    press()
  })
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      press()
    }
  })
  draw()
  into?.append(el)
  return {
    el,
    set: (/** @type {{ value?: string }} */ p = {}) => {
      if ('value' in p) {
        value = p.value
        draw()
      }
    },
    dispose() {
      shut()
      el.remove()
    },
  }
}
