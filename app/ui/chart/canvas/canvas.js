// Canvas: what a chart is drawn on. It is as big as the box it is in, in the screen's own pixels, and is drawn on in
// the page's.
//
//   const c = canvas(into, { el, look, cap, exact, onSize, observe })
//     el one that is on the page already, in place of a new one put into `into` · look: 'fill', or 'over' what is in
//     the box
//     cap       the most pixels drawn to one of the page's: 2 (more is not seen, and costs), or Infinity
//     exact     its box as it is drawn, parts of a pixel and all, not in whole ones
//     onSize (w, h) => … told how big it is, at once and each time that changes. Without it nothing is watched: it is
//     sized by clear()
//     observe   (element, fn) → off    who watches its box: a panel's, so it ends with the panel
//   c.el · c.g                    the element and its context
//   c.box()                       { w, h } of the box it is in
//   c.clear()                     as big as its box, with nothing on it and nothing left set: { g, w, h }
//   c.set() · c.dispose()         sized again · no longer watched, and gone
import { names, sizeOf } from '../../el.js'

export const LOOKS = { fill: '', over: 'canvas-over' }
/** how many of the screen's pixels are drawn to one of the page's */
export const ratio = (cap = 2) => Math.min(devicePixelRatio || 1, cap)
const watch = (box, fn) => {
  const o = new ResizeObserver(fn)
  o.observe(box)
  return () => o.disconnect()
}

export function canvas(
  into,
  { el = document.createElement('canvas'), look = 'fill', cap = 2, exact = false, onSize = null, observe = watch } = {},
) {
  const g = el.getContext('2d')
  el.className = `${el.className} ${names('canvas', LOOKS, look)}`.trim()
  into?.append(el)
  const box = () => {
    const b = el.parentElement
    return exact ? sizeOf(b) : { w: b.clientWidth, h: b.clientHeight }
  }
  const pixels = ({ w, h }) => [w, h].map((v) => Math.max(1, Math.round(v * ratio(cap))))
  const scale = () => g.setTransform(ratio(cap), 0, 0, ratio(cap), 0, 0)
  function fit() {
    const at = box()
    ;[el.width, el.height] = pixels(at) // which wipes it
    scale()
    onSize?.(at.w, at.h)
  }
  const off = onSize && observe(el.parentElement, fit)
  if (onSize) fit()
  return {
    el,
    g,
    box,
    set: fit,
    clear() {
      const at = box(),
        [w, h] = pixels(at)
      if (g.reset && el.width === w && el.height === h) g.reset()
      else {
        el.width = w
        el.height = h
      }
      scale()
      return { g, ...at }
    },
    dispose() {
      off?.()
      el.remove()
    },
  }
}
