// A scroll area with the browser's own scrolling and our own scrollbar — after the ScrollView of js-ui.
//
// The native bar is hidden and never takes room. Over the content, 2px in from the edge, is a 6px rail with a pill
// for a thumb: it shows while the pointer is over the view, while it scrolls (and for a moment after), and while it
// is held; it can be dragged, and a press on the rail beside it moves a page that way. With nothing to scroll there
// is no rail at all.
//
//   const sv = scrollView()      sv.el goes in the page (it fills its parent, which must have a height — or, in a column
//                                flex box with a max-height, grows with its content up to that)
//   sv.content                   where the content goes
//   sv.viewport                  the scroller: scrollTop, the scroll event
//   sv.refresh()                 measure again, when the content's height has been set by hand
//   scrollBar(scroller)          the same rail for an element that already scrolls and cannot be rebuilt around a scroll
//                                view (a chart that is its own scroller): its native bar is hidden and the rail is laid
//                                over its right edge, in its parent. Returns { refresh }.
// Every place that scrolls uses one or the other, so there is one scrollbar to style: this one.
// SV_CSS is its styles, for a scroll view drawn somewhere this page's styles do not reach (a shadow root: lib/layer.js).
export const SV_CSS = `
.sv { position: relative; display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; min-height: 0; }
.sv-view { flex: 1 1 auto; min-height: 0; overflow-x: hidden; overflow-y: auto; scrollbar-width: none; overscroll-behavior: contain; outline: none; }
.sv-view::-webkit-scrollbar, .sv-bare::-webkit-scrollbar { display: none; }
.sv-bare { scrollbar-width: none; overscroll-behavior: contain; }
.sv-content { position: relative; box-sizing: border-box; width: 100%; }
.sv-rail { position: absolute; z-index: 1; top: 2px; right: 2px; bottom: 2px; width: 6px; visibility: hidden; opacity: 0; pointer-events: none; transition: opacity .32s ease; }
.sv-rail.can { visibility: visible; }
.sv-rail.can.over, .sv-rail.can.moving, .sv-rail.can.held { opacity: 1; pointer-events: auto; transition-duration: .12s; }
.sv-thumb { box-sizing: border-box; width: 100%; border-radius: 999px; background: rgba(255, 255, 255, .22); cursor: pointer; touch-action: none; will-change: transform; transition: background .12s ease; }
.sv-thumb:hover, .sv-rail.held .sv-thumb { background: rgba(255, 255, 255, .42); }
`
const IDLE = 900 // ms the thumb stays after the last scroll
const MIN = 24 // px: the shortest the thumb gets
const styles = () => { if (!document.getElementById('sv-css')) document.head.insertAdjacentHTML('beforeend', `<style id="sv-css">${SV_CSS}</style>`) }

/** the rail's working: it follows `viewport`, shows while the pointer is over `over` (or the rail), and is put in
 *  place by place() before each measure, when it has to be */
function rig(viewport, rail, over, place) {
  const thumb = rail.firstElementChild
  let size = 0, idle = 0
  /** the thumb's length and place, from where the scroller is */
  function refresh() {
    const vh = viewport.clientHeight, sh = viewport.scrollHeight, can = sh > vh + 1 && getComputedStyle(viewport).overflowY !== 'hidden'
    rail.classList.toggle('can', can)
    if (!can) return
    place?.()
    const track = rail.clientHeight
    size = Math.max(MIN, Math.round((track * vh) / sh))
    thumb.style.height = size + 'px'
    thumb.style.transform = `translateY(${((track - size) * viewport.scrollTop) / (sh - vh)}px)`
  }
  viewport.addEventListener('scroll', () => {
    refresh()
    rail.classList.add('moving'); clearTimeout(idle); idle = setTimeout(() => rail.classList.remove('moving'), IDLE)
  }, { passive: true })
  const under = new Set() // the pointer is over the view, or over the rail itself
  for (const x of [over, rail]) { x.addEventListener('pointerenter', () => { under.add(x); rail.classList.add('over') }); x.addEventListener('pointerleave', () => { under.delete(x); rail.classList.toggle('over', under.size > 0) }) }
  new ResizeObserver(refresh).observe(viewport)
  // the thumb, held: the scroller follows the pointer, in the rail's own measure
  thumb.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault(); e.stopPropagation(); thumb.setPointerCapture(e.pointerId); rail.classList.add('held')
    const y0 = e.clientY, top0 = viewport.scrollTop, room = rail.clientHeight - size, far = viewport.scrollHeight - viewport.clientHeight
    const move = (ev) => { viewport.scrollTop = top0 + ((ev.clientY - y0) / Math.max(1, room)) * far }
    const up = () => { rail.classList.remove('held'); thumb.removeEventListener('pointermove', move) }
    thumb.addEventListener('pointermove', move)
    for (const ev of ['pointerup', 'pointercancel']) thumb.addEventListener(ev, up, { once: true })
  })
  // the rail beside the thumb: a page towards the pointer
  rail.addEventListener('pointerdown', (e) => {
    if (e.target !== rail || e.button !== 0) return
    e.preventDefault(); e.stopPropagation()
    const below = e.clientY > thumb.getBoundingClientRect().bottom
    viewport.scrollBy({ top: (below ? 1 : -1) * viewport.clientHeight * 0.9, behavior: 'smooth' })
  })
  return refresh
}

export function scrollView() {
  styles()
  const el = document.createElement('div')
  el.className = 'sv'
  el.innerHTML = '<div class=sv-view tabindex=-1><div class=sv-content></div></div><div class=sv-rail aria-hidden=true><div class=sv-thumb></div></div>'
  const viewport = el.querySelector('.sv-view'), content = el.querySelector('.sv-content'), refresh = rig(viewport, el.querySelector('.sv-rail'), el, null)
  new ResizeObserver(refresh).observe(content)
  return { el, viewport, content, refresh }
}

export function scrollBar(viewport) {
  styles()
  const host = viewport.parentElement, rail = document.createElement('div')
  rail.className = 'sv-rail'; rail.setAttribute('aria-hidden', 'true'); rail.innerHTML = '<div class=sv-thumb></div>'
  viewport.classList.add('sv-bare')
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative' // the rail is placed in it
  host.append(rail)
  const refresh = rig(viewport, rail, viewport, () => { rail.style.cssText = `top:${viewport.offsetTop + 2}px;left:${viewport.offsetLeft + viewport.clientWidth - 8}px;right:auto;bottom:auto;height:${Math.max(0, viewport.clientHeight - 4)}px` })
  new MutationObserver(refresh).observe(viewport, { childList: true, subtree: true }) // its content is drawn again: measure again
  return { refresh }
}
