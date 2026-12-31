// What opens over the page a panel is on, not inside the panel: a panel one tile high still has room for it.
//   open(panel, anchor, el, closed, spot, floats, esc) → { close(), place() }      marked(panel, done, add) → off()
//   anchor: () → the element it is about, asked again whenever that may have moved
import { outline } from '../../ui/layout/outline/outline.js'

const PLUS =
  '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>'
/**
 * el, opened beside what anchor() gives (an element of this page), over the page the panel is on.
 * spot: everything but the anchor goes dark, so what is being edited is the one thing lit — and a press anywhere on
 * the dark puts el away; Esc does too, or whatever esc is. Without it el opens under the anchor.
 * → { close(), place() — again, when the anchor has moved }
 * What was dragged opens there again, not beside the next tile: panel.page.keptAt.
 */
export function open(panel, anchor, el, closed, spot = false, floats = false, esc = null) {
  const { page } = panel,
    { doc, win, rect } = page
  const dark = spot ? Object.assign(doc.createElement('div'), { className: 'ke-dark' }) : null,
    hole = spot ? Object.assign(doc.createElement('div'), { className: 'ke-hole' }) : null
  if (spot) doc.body.append(dark, hole)
  doc.body.append(el)
  let placed = false
  const place = () => {
    const at = anchor()
    if (!at) return
    const a = rect(at),
      x = a.left,
      y = a.top, // what it is about may be on the page itself
      w = el.offsetWidth,
      h = el.offsetHeight,
      W = win.innerWidth,
      H = win.innerHeight,
      clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
    if (spot)
      Object.assign(hole.style, { left: `${x}px`, top: `${y}px`, width: `${a.width}px`, height: `${a.height}px` })
    // floating: it is put beside the tile once (or where it was last dragged to) and then stays — the tile may change
    // size under it
    if (floats && placed) {
      el.style.left = `${clamp(el.offsetLeft, 6, Math.max(6, W - w - 6))}px`
      el.style.top = `${clamp(el.offsetTop, 6, Math.max(6, H - h - 6))}px`
      return
    }
    placed = true
    if (floats && page.keptAt) {
      el.style.left = `${clamp(page.keptAt.x, 6, Math.max(6, W - w - 6))}px`
      el.style.top = `${clamp(page.keptAt.y, 6, Math.max(6, H - h - 6))}px`
      return
    }
    const right = x + a.width + 8,
      left = x - w - 8,
      below = y + a.height + 6,
      above = y - h - 6
    if (spot && (right + w <= W - 6 || left >= 6)) {
      // beside it: right if there is room, else left
      el.style.left = `${right + w <= W - 6 ? right : left}px`
      el.style.top = `${clamp(y, 6, H - h - 6)}px`
      el.style.setProperty('--from-x', right + w <= W - 6 ? '-8px' : '8px')
      el.style.setProperty('--from-y', '0px')
    } else {
      el.style.left = `${clamp(x, 6, W - w - 6)}px`
      el.style.top = `${Math.max(6, below + h <= H - 6 ? below : above >= 6 ? above : H - h - 6)}px`
      el.style.setProperty('--from-x', '0px')
      el.style.setProperty('--from-y', below + h <= H - 6 ? '-6px' : '6px')
    }
  }
  place()
  void el.offsetWidth
  el.classList.add('in')
  hole?.classList.add('in') // from where it was placed, in
  // dragged by its heading, anywhere on the page
  let from = null
  const move = (e) => {
    if (!from) return
    el.style.left = `${Math.max(6, Math.min(e.clientX - from.x, win.innerWidth - el.offsetWidth - 6))}px`
    el.style.top = `${Math.max(6, Math.min(e.clientY - from.y, win.innerHeight - el.offsetHeight - 6))}px`
  }
  const let_ = () => {
    if (!from) return
    from = null
    page.keptAt = { x: el.offsetLeft, y: el.offsetTop }
    el.classList.remove('dragging')
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.removeEventListener(ev, let_)
    el.removeEventListener('pointermove', move)
  }
  // the pointer is held by el for the length of the drag: its moves are heard wherever it goes
  if (floats)
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.target.closest('.grab') || e.target.closest('button')) return
      e.preventDefault()
      from = { x: e.clientX - el.offsetLeft, y: e.clientY - el.offsetTop }
      el.classList.add('dragging')
      el.setPointerCapture(e.pointerId)
      el.addEventListener('pointermove', move)
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, let_)
    })
  let shut = false
  const close = () => {
    if (shut) return
    shut = true
    kept()
    let_()
    // what opens next opens where this was
    if (floats && el.isConnected) page.keptAt = { x: el.offsetLeft, y: el.offsetTop }
    el.classList.remove('in')
    hole?.classList.remove('in')
    dark?.remove()
    el.style.pointerEvents = 'none'
    win.setTimeout(() => {
      el.remove()
      hole?.remove()
    }, 180)
    for (const off of offs) off()
    closed?.()
  }
  const out = (e) => {
    if (!el.contains(e.target)) {
      if (e.target === dark) e.preventDefault()
      close()
    }
  }
  const key = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      ;(esc ?? close)()
    }
  }
  const offs = [panel.on(win, 'resize', place)],
    kept = panel.cleanup(() => close()) // it goes with the panel
  setTimeout(() => {
    if (!shut) offs.push(panel.on(doc, 'pointerdown', out, true), panel.on(doc, 'keydown', key, true))
  }) // not the press that opened it
  return { close, place }
}

/**
 * The panel being edited, marked on the page it is on (ui/layout/outline). A press on the dark is done(). → off(). On a
 * page of its own (no panel round the view) there is nothing to mark.
 */
export function marked(panel, done, add) {
  const { doc, win, cell } = panel.page
  if (!cell) return null
  // adding is a button hung on the outside of the blue line, over the dark: under the panel, or above it when the
  // panel is at the foot of the page
  const plus = Object.assign(doc.createElement('button'), {
    className: 'ke-add',
    title: 'add a KPI from the catalog',
    innerHTML: `${PLUS}Add a KPI`,
  })
  plus.addEventListener('click', () => add(plus))
  doc.body.append(plus)
  const onPlace = (r) => {
    const under = r.bottom + plus.offsetHeight + 4 <= win.innerHeight,
      over = r.top - plus.offsetHeight >= 0
    plus.classList.toggle('up', !under && over)
    Object.assign(plus.style, {
      left: `${r.left + r.width / 2}px`,
      top: `${under ? r.bottom : over ? r.top - plus.offsetHeight : r.bottom - plus.offsetHeight - 2}px`,
    })
  }
  const line = outline(doc.body, { around: cell, onLeave: done, onPlace })
  plus.classList.add('in')
  return panel.cleanup(() => {
    line.dispose()
    plus.remove()
  })
}
