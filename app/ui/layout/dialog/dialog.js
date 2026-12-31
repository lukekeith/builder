// Dialog: a box over the page, what is under it dimmed. A press beside it asks for it to be closed.
//
//   const d = dialog(into, { label, name, onClose }) not on show until it is opened. name: a class of its user's own,
//   for its place and size
//   d.el · d.open() · d.shut()     it fades both ways; as soon as it is shut the page under it can be used
//   d.moved(bar) it is taken by its bar: it can go partly off the screen, to see what is under it, but never so far
//   that
//                                  the bar is out of reach; a double-click puts it back
//   d.set({ label }) · d.dispose()
import { h } from '../../el.js'

export const FADE = 200 // ms: it is out of sight by then

export function dialog(into, { label = '', name = '', onClose = () => {} } = {}) {
  const scrim = h('div', { class: 'dialog-scrim', onpointerdown: () => onClose() }),
    el = h('div', { class: `dialog ${name}`.trim(), role: 'dialog', 'aria-label': label }),
    both = [scrim, el]
  let unhook = null
  into?.append(...both)
  const show = (on) => {
    for (const x of both) {
      x.classList.toggle('dialog-in', on)
      x.style.pointerEvents = on ? '' : 'none'
    }
  }
  return {
    el,
    scrim,
    open() {
      el.getBoundingClientRect()
      show(true)
    }, // the start of the transition is drawn before its end is asked for
    shut() {
      show(false)
    },
    moved(bar) {
      unhook?.()
      unhook = movable(el, bar)
    },
    set(v) {
      if ('label' in v) el.setAttribute('aria-label', v.label)
    },
    dispose() {
      unhook?.()
      for (const x of both) x.remove()
    },
  }
}
function movable(el, bar) {
  let at = null,
    from = null
  const place = () => {
    if (!at) {
      el.style.left = el.style.top = el.style.margin = ''
      return
    }
    const IN = 160,
      x = Math.max(IN - el.offsetWidth, Math.min(innerWidth - IN, at.x)),
      y = Math.max(0, Math.min(innerHeight - bar.offsetHeight, at.y))
    el.style.margin = '0'
    el.style.left = `${Math.round(x)}px`
    el.style.top = `${Math.round(y)}px`
  }
  const drop = () => {
    if (!from) return
    from = null
    el.classList.remove('dialog-held')
    if (at) at = { x: el.offsetLeft, y: el.offsetTop }
  }
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, input')) return
    from = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop }
    bar.setPointerCapture(e.pointerId)
    el.classList.add('dialog-held')
  })
  bar.addEventListener('pointermove', (e) => {
    if (!from) return
    at = { x: from.left + e.clientX - from.x, y: from.top + e.clientY - from.y }
    place()
  })
  bar.addEventListener('pointerup', drop)
  bar.addEventListener('lostpointercapture', drop)
  bar.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, input')) return
    at = null
    place()
  })
  addEventListener('resize', place)
  return () => removeEventListener('resize', place)
}
