// The pointer on Running now: the wheel zooms, a drag moves the list, a card tells what is under it, a click picks.
//
//   const on = pointer(panel, el, see, { under, words, picks, pick })
//     see     { span, scroll, over, dirty }: what is on show — ms left of now, px of the list out of sight above, and
//             of all of it out of sight. Changed here, and dirty set
//     under(y)   the row drawn at that height, or null · words(row)   its card, HTML
//     picks(row)   can a click pick it · pick(row)   one has
//   on.look()    after each drawing: what is under a pointer that is still may be another thing now
import { SPAN, zoomed } from '../../lib/running-now.js'

const DRAG = 4 // px: moved this far it is a drag, and no click
const TWICE = 250 // ms a click waits for a second one
const LINE = 16 // px a wheel that counts in lines turns for each
const GAP = 14 // px from the pointer to its card

export function pointer(panel, el, see, { under, words, picks, pick }) {
  const tip = el.parentElement.querySelector('.rn-card')
  let at = null, // where the pointer is
    held = null, // where it was pressed, and where the list was: { x, y, scroll }
    dragged = false, // it was moved since: letting go is no click
    waiting = null, // takes back the click that waits for a second
    said = ''
  const row = () => (at && !(held && dragged) ? under(at.y) : null)

  panel.on(
    el,
    'wheel',
    (e) => {
      e.preventDefault()
      const span = zoomed(see.span, e.deltaMode ? e.deltaY * LINE : e.deltaY)
      if (span === see.span) return
      see.span = span
      see.dirty = true
    },
    { passive: false },
  )
  panel.on(el, 'pointerdown', (e) => {
    if (e.button) return
    held = { ...panel.point(e, el), scroll: see.scroll }
    dragged = false
    el.setPointerCapture(e.pointerId)
  })
  panel.on(el, 'pointermove', (e) => {
    at = panel.point(e, el)
    if (held && Math.hypot(at.x - held.x, at.y - held.y) >= DRAG) dragged = true
    if (held && dragged) see.scroll = Math.max(0, Math.min(see.over, held.scroll + held.y - at.y))
    see.dirty = true
  })
  const release = () => {
    held = null
    see.dirty = true
  }
  panel.on(el, 'pointerup', release)
  panel.on(el, 'pointercancel', release)
  panel.on(el, 'pointerleave', () => {
    at = null
    see.dirty = true
  })
  panel.on(el, 'click', (e) => {
    waiting?.()
    waiting = null
    const on = under(panel.point(e, el).y)
    if (dragged || e.detail > 1 || !on || !picks(on)) return
    waiting = panel.after(TWICE, () => pick(on))
  })
  panel.on(el, 'dblclick', () => {
    waiting?.()
    waiting = null
    if (panel.settings) return // no title bar: it opens the panel's settings (lib/gridview.js)
    see.span = SPAN
    see.dirty = true
  })

  function place() {
    const box = el.parentElement,
      fits = (v, size, room) =>
        Math.max(4, Math.min(v + GAP + size <= room - 4 ? v + GAP : v - GAP - size, room - size - 4))
    const x = fits(at.x, tip.offsetWidth, box.clientWidth),
      y = fits(at.y, tip.offsetHeight, box.clientHeight)
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }
  return {
    row,
    look() {
      const on = row()
      tip.hidden = !on
      const cursor = held && dragged ? 'grabbing' : on && picks(on) ? 'pointer' : see.over ? 'grab' : ''
      if (el.style.cursor !== cursor) el.style.cursor = cursor
      if (!on) return
      const now = words(on)
      if (now !== said) tip.innerHTML = said = now
      place()
    },
  }
}
