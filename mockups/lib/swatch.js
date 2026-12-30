// Swatch: a colour, chosen from the palette (lib/palette.js). The button is the colour; pressing it opens the palette.
//   swatch({ value, title, onPick }) → { el }     value: a colour's name, as the palette has it: 'blue', 'amber-500'
import { colorOf, palette, steer } from './palette.js'
const CSS = `
.sw { box-sizing: border-box; display: inline-flex; align-items: center; gap: 7px; flex: none; height: 28px; padding: 0 10px 0 7px; border: 1px solid var(--rule, rgba(255, 255, 255, .14)); border-radius: 8px; color: #c3cad6; font-size: 12px; cursor: pointer; justify-self: start; }
.sw:hover { border-color: rgba(255, 255, 255, .3); } .sw:focus-visible { outline: 2px solid #338ced; outline-offset: 1px; } .sw i { width: 14px; height: 14px; border-radius: 3px; background: var(--c); }
.sw-pop { position: fixed; z-index: 9100; box-sizing: border-box; width: 420px; max-width: calc(100vw - 16px); padding: 10px; border: 1px solid #454d5c; border-radius: 8px; background: #11151c; }
.sw-pop .pal { display: grid; grid-template-columns: 40px repeat(18, minmax(0, 1fr)); gap: 2px; align-items: center; } .sw-pop small { color: #8d97a8; font: 10px/1 system-ui, sans-serif; }
.sw-pop button { all: unset; aspect-ratio: 1; border-radius: 3px; background: var(--c); cursor: pointer; } .sw-pop button:hover { box-shadow: 0 0 0 1px #11151c, 0 0 0 2px #8d97a8; }
.sw-pop button.on, .sw-pop button:focus-visible { box-shadow: 0 0 0 1px #11151c, 0 0 0 3px #fff; }
`
export function swatch({ value, title = '', onPick = () => {} } = {}) {
  if (!document.getElementById('sw-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sw-css">${CSS}</style>`)
  const el = document.createElement('div') // not a <button>: a label round it would press it for a click on its words
  let pop = null
  el.className = 'sw'; el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', title)
  const draw = () => { el.style.setProperty('--c', colorOf(value) ?? '#8d97a8'); el.innerHTML = `<i></i>${value}` }
  const away = (e) => { if (!pop?.contains(e.target) && !el.contains(e.target)) shut() }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); shut(); el.focus() } }
  const shut = () => { pop?.remove(); pop = null; removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', shut) }
  const open = () => {
    pop = document.createElement('div'); pop.className = 'sw-pop'; pop.innerHTML = palette('sw', value); document.body.append(pop)
    const r = el.getBoundingClientRect(), h = pop.offsetHeight
    pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left))}px`; pop.style.top = `${r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`
    pop.addEventListener('keydown', (e) => { steer(e); if (e.key.startsWith('Arrow')) e.stopPropagation() })
    pop.addEventListener('click', (e) => { const n = e.target.closest('[data-col]')?.dataset.col; if (!n) return; shut(); if (n !== value) { value = n; draw(); onPick(n) } })
    addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', shut) // a press in a view
    ;(pop.querySelector('.on') ?? pop.querySelector('button')).focus()
  }
  const press = () => (pop ? shut() : open())
  el.addEventListener('click', (e) => { e.preventDefault(); press() }); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press() } })
  draw()
  return { el }
}
