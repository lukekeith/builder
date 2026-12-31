// Outline: what is being edited, marked on the page it is on: a blue line round it, and everything else dark. A press
// on the dark leaves. The dark is a thing of its own with a hole where that is, so a press on it is caught there even
// where something that would take it is underneath.
//   outline(into, { around, onLeave, look, actions }) → { el, set(props), dispose() }
//     around   the element the line goes round, followed as it changes size
//     look     one of LOOKS: a panel, over everything on the page; or the page's own (page), under its dialogs
//     actions  buttons hung in the middle of an edge, on the outside of the line: under it, over it when there is no
//              room there, inside it when there is none at all. Each { text, icon, title, act, quiet, onPress }
import { h, names } from '../../el.js'

export const LOOKS = { panel: '', page: 'outline-page' }
/** @typedef {{ text: string, icon?: string, title?: string, act?: string, quiet?: boolean,
 *   onPress?: (e: any) => void }} Action */
/**
 * @param {any} into
 * @param {{ around?: any, look?: string, onLeave?: () => void, actions?: Action[] }} [props]
 */
export function outline(into, props = {}) {
  let p = { look: 'panel', ...props }
  const doc = into.ownerDocument,
    win = doc.defaultView
  const el = h('div', { class: names('outline', LOOKS, p.look) }),
    off = h('div', { class: `outline-off${p.look === 'page' ? ' outline-page-off' : ''}` })
  const hung = h('div', { class: `outline-hung${p.look === 'page' ? ' outline-page-hung' : ''}` })
  into.append(off, el, hung)
  // each button stays the one it is as its words change: they may, between the press on it and the letting go
  const draw = () => {
    const all = p.actions ?? []
    while (hung.children.length > all.length) hung.lastChild.remove()
    all.forEach((a, i) => {
      const b = hung.children[i] ?? hung.appendChild(h('button', { type: 'button' }))
      b.className = `outline-act${a.quiet ? ' outline-act-quiet' : ''}`
      b.title = a.title ?? ''
      if (a.act) b.dataset.do = a.act
      b.innerHTML = a.icon ?? ''
      b.append(a.text)
      b.onclick = (e) => a.onPress?.(e)
    })
    hung.hidden = !all.length
  }
  const place = () => {
    const r = p.around.getBoundingClientRect(),
      o = off.getBoundingClientRect(), // the page, or a box on it that holds what is fixed
      x = r.left - o.left,
      y = r.top - o.top,
      X = x + r.width,
      Y = y + r.height
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${r.width}px`, height: `${r.height}px` })
    off.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x}px ${y}px, ${X}px ${y}px, ${X}px ${Y}px, ${x}px ${Y}px, ${x}px ${y}px)`
    const tall = hung.offsetHeight,
      under = r.bottom + tall + 4 <= win.innerHeight,
      over = !under && r.top - tall >= 0
    hung.classList.toggle('outline-hung-up', !under)
    Object.assign(hung.style, {
      left: `${x + r.width / 2}px`,
      top: `${under ? Y : over ? y - tall : Y - tall - 2}px`,
    })
  }
  draw()
  place()
  void el.offsetWidth
  el.classList.add('in')
  hung.classList.add('in')
  const watch = new win.ResizeObserver(place)
  watch.observe(p.around)
  watch.observe(doc.documentElement)
  // once the press is over: gone any sooner, the letting go would be for what is under it
  off.addEventListener('click', () => p.onLeave?.())
  return {
    el,
    set(more) {
      p = { ...p, ...more }
      draw()
      place()
    },
    dispose() {
      watch.disconnect()
      off.remove()
      hung.remove()
      el.classList.remove('in')
      win.setTimeout(() => el.remove(), 180)
    },
  }
}
