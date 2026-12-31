// A scroll area with the browser's own scrolling and our own scrollbar.
//
// The native bar is hidden and never takes room. Over the content, 2px in from the edge, is a 6px rail with a pill
// for a thumb: it shows while the pointer is over the view, while it scrolls (and for a moment after), and while it
// is held; it can be dragged, and a press on the rail beside it moves a page that way. With nothing to scroll there
// is no rail at all.
//
//   const sv = scrollView(into) sv.el goes in the page (it fills its parent, which must have a height — or, in a column
//                                flex box with a max-height, grows with its content up to that)
//   sv.content                   where the content goes
//   sv.viewport                  the scroller: scrollTop, the scroll event
//   sv.refresh()                 measure again, when the content's height has been set by hand · sv.dispose()
//   scrollBar(scroller) the same rail for an element that already scrolls and cannot be rebuilt around a scroll
//                                view (a chart that is its own scroller): its native bar is hidden and the rail is laid
//                                over its right edge, in its parent. Returns { refresh }.
// Every place that scrolls uses one or the other, so there is one scrollbar to style: this one.
import { scaleOf } from '../../el.js'

const IDLE = 900 // ms the thumb stays after the last scroll
const MIN = 24 // px: the shortest the thumb gets

/** the rail's working: it follows `viewport`, shows while the pointer is over `over` (or the rail), and is put in
 *  place by place() before each measure, when it has to be */
function rig(viewport, rail, over, place) {
  const thumb = rail.firstElementChild
  let size = 0,
    idle = 0
  /** the thumb's length and place, from where the scroller is */
  function refresh() {
    const vh = viewport.clientHeight,
      sh = viewport.scrollHeight,
      can = sh > vh + 1 && getComputedStyle(viewport).overflowY !== 'hidden'
    rail.classList.toggle('can', can)
    if (!can) return
    place?.()
    const track = rail.clientHeight
    size = Math.max(MIN, Math.round((track * vh) / sh))
    thumb.style.height = size + 'px'
    thumb.style.transform = `translateY(${((track - size) * viewport.scrollTop) / (sh - vh)}px)`
  }
  viewport.addEventListener(
    'scroll',
    () => {
      refresh()
      rail.classList.add('moving')
      clearTimeout(idle)
      idle = setTimeout(() => rail.classList.remove('moving'), IDLE)
    },
    { passive: true },
  )
  const under = new Set() // the pointer is over the view, or over the rail itself
  for (const x of [over, rail]) {
    x.addEventListener('pointerenter', () => {
      under.add(x)
      rail.classList.add('over')
    })
    x.addEventListener('pointerleave', () => {
      under.delete(x)
      rail.classList.toggle('over', under.size > 0)
    })
  }
  const seen = new ResizeObserver(refresh)
  seen.observe(viewport)
  // the thumb, held: the scroller follows the pointer, in the rail's own measure
  thumb.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    thumb.setPointerCapture(e.pointerId)
    rail.classList.add('held')
    const y0 = e.clientY,
      top0 = viewport.scrollTop,
      room = rail.clientHeight - size,
      far = (viewport.scrollHeight - viewport.clientHeight) / scaleOf(viewport)
    const move = (ev) => {
      viewport.scrollTop = top0 + ((ev.clientY - y0) / Math.max(1, room)) * far
    }
    const up = () => {
      rail.classList.remove('held')
      thumb.removeEventListener('pointermove', move)
    }
    thumb.addEventListener('pointermove', move)
    for (const ev of ['pointerup', 'pointercancel']) thumb.addEventListener(ev, up, { once: true })
  })
  // the rail beside the thumb: a page towards the pointer
  rail.addEventListener('pointerdown', (e) => {
    if (e.target !== rail || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const below = e.clientY > thumb.getBoundingClientRect().bottom
    viewport.scrollBy({ top: (below ? 1 : -1) * viewport.clientHeight * 0.9, behavior: 'smooth' })
  })
  return {
    refresh,
    dispose() {
      seen.disconnect()
      clearTimeout(idle)
    },
  }
}

export function scrollView(into = null) {
  const el = document.createElement('div')
  el.className = 'scrollview'
  el.innerHTML =
    '<div class=scrollview-view tabindex=-1><div class=scrollview-content></div></div><div class=scrollview-rail aria-hidden=true><div class=scrollview-thumb></div></div>'
  const viewport = el.querySelector('.scrollview-view'),
    content = el.querySelector('.scrollview-content'),
    { refresh, dispose } = rig(viewport, el.querySelector('.scrollview-rail'), el, null),
    grows = new ResizeObserver(refresh)
  grows.observe(content)
  into?.append(el)
  return {
    el,
    viewport,
    content,
    refresh,
    set: refresh,
    dispose() {
      dispose()
      grows.disconnect()
      el.remove()
    },
  }
}

export function scrollBar(viewport) {
  const host = viewport.parentElement,
    rail = document.createElement('div')
  rail.className = 'scrollview-rail'
  rail.setAttribute('aria-hidden', 'true')
  rail.innerHTML = '<div class=scrollview-thumb></div>'
  viewport.classList.add('scrollview-bare')
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative' // the rail is placed in it
  host.append(rail)
  const { refresh, dispose } = rig(viewport, rail, viewport, () => {
    rail.style.cssText = `top:${viewport.offsetTop + 2}px;left:${viewport.offsetLeft + viewport.clientWidth - 8}px;right:auto;bottom:auto;height:${Math.max(0, viewport.clientHeight - 4)}px`
  })
  const drawn = new MutationObserver(refresh)
  drawn.observe(viewport, { childList: true, subtree: true }) // its content is drawn again: measure again
  return {
    refresh,
    dispose() {
      dispose()
      drawn.disconnect()
      rail.remove()
    },
  }
}
