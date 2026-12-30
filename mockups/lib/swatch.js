// Swatch: a colour, chosen from the palette (lib/palette.js). The button is the colour; pressing it opens the palette.
//   swatch({ value, title, onPick }) → { el }     value: a colour's name, as the palette has it: 'blue', 'amber-500'
import { colorOf, palette, steer } from './palette.js'
const CSS = `
.sw { box-sizing: border-box; display: inline-flex; align-items: center; gap: 7px; flex: none; height: 28px; padding: 0 10px 0 7px; border: 1px solid var(--rule, rgba(255, 255, 255, .14)); border-radius: 8px; color: #c3cad6; font-size: 12px; cursor: pointer; justify-self: start; }
.sw:hover { border-color: rgba(255, 255, 255, .3); } .sw:focus-visible { outline: 2px solid #338ced; outline-offset: 1px; } .sw i { width: 14px; height: 14px; border-radius: 3px; background: var(--c); }
.sw-pop { position: fixed; z-index: 9100; box-sizing: border-box; width: 440px; max-width: calc(100vw - 16px); padding: 0 14px 14px; border: 1px solid #2f3642; border-radius: 12px; background: #161a21; box-shadow: 0 10px 28px rgba(0, 0, 0, .55); }
.sw-pop header { display: flex; align-items: center; gap: 8px; margin: 0 -14px 12px; padding: 10px 8px 10px 14px; border-bottom: 1px solid #2a303b; color: #e8ecf2; font: 600 12px/20px ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif; } .sw-pop header i { width: 16px; height: 16px; border-radius: 4px; background: var(--c); } .sw-pop header span { flex: 1; color: #8d97a8; font-weight: 400; }
.sw-pop .pal { display: grid; grid-template-columns: 40px repeat(18, minmax(0, 1fr)); gap: 2px; align-items: center; } .sw-pop small { color: #8d97a8; font: 10px/1 system-ui, sans-serif; }
.sw-pop header button { all: unset; display: grid; place-content: center; width: 24px; height: 24px; border-radius: 6px; color: #8d97a8; cursor: pointer; } .sw-pop header button:hover { background: rgba(255, 255, 255, .08); color: #fff; }
.sw-pop .pal button { all: unset; aspect-ratio: 1; border-radius: 4px; background: var(--c); cursor: pointer; } .sw-pop .pal button:hover { box-shadow: 0 0 0 1px #161a21, 0 0 0 2px #8d97a8; }
.sw-pop .pal button.on, .sw-pop .pal button:focus-visible { box-shadow: 0 0 0 1px #161a21, 0 0 0 3px #fff; }
`
export function swatch({ value, title = '', onPick = () => {} } = {}) {
  if (!document.getElementById('sw-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sw-css">${CSS}</style>`)
  const el = document.createElement('div') // not a <button>: a label round it would press it for a click on its words
  let pop = null
  el.className = 'sw'; el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', title)
  const draw = () => { el.style.setProperty('--c', colorOf(value) ?? '#8d97a8'); el.innerHTML = `<i></i>${value}` }
  const away = (e) => { if (!pop?.contains(e.target) && !el.contains(e.target)) shut() }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); shut(); el.focus() } }
  const shut = () => { pop?.remove(); pop = null; removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true); removeEventListener('blur', shut); removeEventListener('scroll', shut, true) }
  const open = () => {
    pop = document.createElement('div'); pop.className = 'sw-pop'; pop.innerHTML = `<header style="--c:${colorOf(value) ?? '#8d97a8'}"><i></i>${title || 'Color'}<span>${value}</span><button aria-label=close><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></header>${palette('sw', value)}`; pop.querySelector('header button').addEventListener('click', () => { shut(); el.focus() }); document.body.append(pop)
    const r = el.getBoundingClientRect(), h = pop.offsetHeight
    pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left))}px`; pop.style.top = `${r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`
    pop.addEventListener('keydown', (e) => { steer(e); if (e.key.startsWith('Arrow')) e.stopPropagation() })
    pop.addEventListener('click', (e) => { const n = e.target.closest('[data-col]')?.dataset.col; if (!n) return; shut(); if (n !== value) { value = n; draw(); onPick(n) } })
    addEventListener('pointerdown', away, true); addEventListener('keydown', key, true); addEventListener('blur', shut) // a press in a view
    addEventListener('scroll', shut, true) // it is placed by the button, which has moved
    ;(pop.querySelector('.pal .on') ?? pop.querySelector('.pal button')).focus({ preventScroll: true })
  }
  const press = () => (pop ? shut() : open())
  el.addEventListener('click', (e) => { e.preventDefault(); press() }); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press() } })
  draw()
  return { el }
}
