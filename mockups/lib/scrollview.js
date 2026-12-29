// A scroll area with the browser's own scrolling and our own scrollbar — after the ScrollView of js-ui.
//
// The native bar is hidden and never takes room. Over the content, 2px in from the edge, is a 6px rail with a pill
// for a thumb: it shows while the pointer is over the view, while it scrolls (and for a moment after), and while it
// is held; it can be dragged, and a press on the rail beside it moves a page that way. With nothing to scroll there
// is no rail at all.
//
//   const sv = scrollView()      sv.el goes in the page (it fills its parent, which must have a height)
//   sv.content                   where the content goes
//   sv.viewport                  the scroller: scrollTop, the scroll event
//   sv.refresh()                 measure again, when the content's height has been set by hand
// SV_CSS is its styles, for a scroll view drawn somewhere this page's styles do not reach (a shadow root: lib/layer.js).
export const SV_CSS = `
.sv { position: relative; display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; min-height: 0; }
.sv-view { flex: 1 1 auto; min-height: 0; overflow-x: hidden; overflow-y: auto; scrollbar-width: none; overscroll-behavior: contain; outline: none; }
.sv-view::-webkit-scrollbar { display: none; }
.sv-content { position: relative; box-sizing: border-box; width: 100%; }
.sv-rail { position: absolute; z-index: 1; top: 2px; right: 2px; bottom: 2px; width: 6px; visibility: hidden; opacity: 0; pointer-events: none; transition: opacity .32s ease; }
.sv.can > .sv-rail { visibility: visible; }
.sv.can:hover > .sv-rail, .sv.moving > .sv-rail, .sv.held > .sv-rail { opacity: 1; pointer-events: auto; transition-duration: .12s; }
.sv-thumb { box-sizing: border-box; width: 100%; border-radius: 999px; background: rgba(255, 255, 255, .22); cursor: pointer; touch-action: none; will-change: transform; transition: background .12s ease; }
.sv-thumb:hover, .sv.held .sv-thumb { background: rgba(255, 255, 255, .42); }
`
const IDLE = 900 // ms the thumb stays after the last scroll
const MIN = 24 // px: the shortest the thumb gets

export function scrollView() {
  if (!document.getElementById('sv-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sv-css">${SV_CSS}</style>`)
  const el = document.createElement('div')
  el.className = 'sv'
  el.innerHTML = '<div class=sv-view tabindex=-1><div class=sv-content></div></div><div class=sv-rail aria-hidden=true><div class=sv-thumb></div></div>'
  const viewport = el.querySelector('.sv-view'), content = el.querySelector('.sv-content'), rail = el.querySelector('.sv-rail'), thumb = el.querySelector('.sv-thumb')
  let size = 0, idle = 0
  /** the thumb's length and place, from where the scroller is */
  function refresh() {
    const vh = viewport.clientHeight, sh = viewport.scrollHeight, can = sh > vh + 1
    el.classList.toggle('can', can)
    if (!can) return
    const track = rail.clientHeight
    size = Math.max(MIN, Math.round((track * vh) / sh))
    thumb.style.height = size + 'px'
    thumb.style.transform = `translateY(${((track - size) * viewport.scrollTop) / (sh - vh)}px)`
  }
  viewport.addEventListener('scroll', () => {
    refresh()
    el.classList.add('moving'); clearTimeout(idle); idle = setTimeout(() => el.classList.remove('moving'), IDLE)
  }, { passive: true })
  new ResizeObserver(refresh).observe(viewport)
  new ResizeObserver(refresh).observe(content)
  // the thumb, held: the scroller follows the pointer, in the rail's own measure
  thumb.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault(); e.stopPropagation(); thumb.setPointerCapture(e.pointerId); el.classList.add('held')
    const y0 = e.clientY, top0 = viewport.scrollTop, room = rail.clientHeight - size, far = viewport.scrollHeight - viewport.clientHeight
    const move = (ev) => { viewport.scrollTop = top0 + ((ev.clientY - y0) / Math.max(1, room)) * far }
    const up = () => { el.classList.remove('held'); thumb.removeEventListener('pointermove', move) }
    thumb.addEventListener('pointermove', move)
    for (const ev of ['pointerup', 'pointercancel']) thumb.addEventListener(ev, up, { once: true })
  })
  // the rail beside the thumb: a page towards the pointer
  rail.addEventListener('pointerdown', (e) => {
    if (e.target !== rail || e.button !== 0) return
    e.preventDefault()
    const below = e.clientY > thumb.getBoundingClientRect().bottom
    viewport.scrollBy({ top: (below ? 1 : -1) * viewport.clientHeight * 0.9, behavior: 'smooth' })
  })
  return { el, viewport, content, refresh }
}
