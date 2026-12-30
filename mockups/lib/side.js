// Side: which side of a box something goes on, chosen on a small drawing of the box, as Figma's alignment is: the side
// it is on is lit, and pressing another moves it there. With the keyboard, an arrow is that side.
//
//   side({ value, title, onPick }) → { el, set(value) }     value: 'top' | 'right' | 'bottom' | 'left'
export const SIDES = ['top', 'right', 'bottom', 'left']
const CSS = `
.side { position: relative; flex: none; box-sizing: border-box; width: 44px; height: 30px; border: 1px solid var(--rule, rgba(255, 255, 255, .1)); border-radius: 6px; background: var(--panel, rgba(10, 14, 22, .72)); outline: 0; }
.side:focus-visible { outline: 2px solid #338ced; outline-offset: 1px; }
.side i { position: absolute; inset: 0; cursor: pointer; } /* a quarter of the box each: its own side, and in to the middle */
.side i::after { content: ''; position: absolute; border-radius: 2px; background: rgba(255, 255, 255, .2); }
.side i:hover::after { background: rgba(255, 255, 255, .55); } .side i[aria-checked=true]::after { background: #338ced; }
.side [data-side=top] { clip-path: polygon(0 0, 100% 0, 50% 50%); } .side [data-side=bottom] { clip-path: polygon(0 100%, 100% 100%, 50% 50%); }
.side [data-side=left] { clip-path: polygon(0 0, 50% 50%, 0 100%); } .side [data-side=right] { clip-path: polygon(100% 0, 50% 50%, 100% 100%); }
.side [data-side=top]::after, .side [data-side=bottom]::after { left: 10px; right: 10px; height: 3px; } .side [data-side=left]::after, .side [data-side=right]::after { top: 8px; bottom: 8px; width: 3px; }
.side [data-side=top]::after { top: 3px; } .side [data-side=bottom]::after { bottom: 3px; } .side [data-side=left]::after { left: 3px; } .side [data-side=right]::after { right: 3px; }
`
export function side({ value = 'bottom', title = '', onPick = () => {} } = {}) {
  if (!document.getElementById('side-css')) document.head.insertAdjacentHTML('beforeend', `<style id="side-css">${CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'side'; el.tabIndex = 0; el.setAttribute('role', 'radiogroup'); el.setAttribute('aria-label', title)
  el.innerHTML = SIDES.map((s) => `<i role=radio data-side=${s} aria-label=${s} title=${s}></i>`).join('')
  const set = (v) => { value = v; for (const i of el.children) i.setAttribute('aria-checked', i.dataset.side === v) }
  const pick = (v) => { if (v === value) return; set(v); onPick(v) }
  el.addEventListener('click', (e) => { const s = e.target.dataset?.side; if (s) pick(s) })
  el.addEventListener('keydown', (e) => { const s = { ArrowUp: 'top', ArrowRight: 'right', ArrowDown: 'bottom', ArrowLeft: 'left' }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); pick(s) } })
  set(value)
  return { el, set }
}
