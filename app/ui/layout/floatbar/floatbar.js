// Floating toolbar: a row of tools over something, dragged anywhere on it by its grip, or by any bare part of it. Where
// it was left is
// remembered on this machine, as a share of what it floats over, so it is there next time.
//   floatbar(into, { items, key }) → { el, set({ off }), tool(act), says(text), dispose() }
//     items   { act, … }, a button (ui/primitive/button) · 'line', a line between two · 'says', where says(text) writes
//     key     what its place is kept under
//     off     it is put away: out of sight, its place kept · tool(act)   the button of that name, to set
import { h } from '../../el.js'
import { button } from '../../primitive/button/button.js'

const GRIP =
  '<svg viewBox="0 0 8 14"><circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/><circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/><circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/></svg>'
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function floatbar(host, { items = [], key = 'builder.bar' } = {}) {
  const tools = new Map(),
    says = h('span', { class: 'floatbar-says' })
  const bar = h(
    'div',
    { class: 'floatbar', role: 'toolbar' },
    h('span', { class: 'floatbar-grip', title: 'drag to move this toolbar', html: GRIP }),
    ...items.map((it) => {
      if (it === 'line') return h('i', { class: 'floatbar-line' })
      if (it === 'says') return says
      const b = button(null, { look: 'bar', ...it })
      tools.set(it.act, b)
      return b.el
    }),
  )
  const put = (away) => bar.classList.toggle('floatbar-off', away)
  host.append(bar)
  const place = (x, y) => {
    bar.style.left = `${clamp(x, 4, Math.max(4, host.clientWidth - bar.offsetWidth - 4))}px`
    bar.style.top = `${clamp(y, 4, Math.max(4, host.clientHeight - bar.offsetHeight - 4))}px`
  }
  const home = () => {
    // where it was left; the first time, low in the middle
    let at = null
    try {
      at = JSON.parse(localStorage.getItem(key))
    } catch {
      /* nothing kept */
    }
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) place(at.x * host.clientWidth, at.y * host.clientHeight)
    else place((host.clientWidth - bar.offsetWidth) / 2, host.clientHeight - bar.offsetHeight - 44)
  }
  let from = null
  bar.addEventListener('pointerdown', (e) => {
    e.stopPropagation() // a press on the bar is the bar's: nothing under it is drawn on
    if (e.button !== 0 || e.target.closest('button, input')) return
    from = { x: e.clientX - bar.offsetLeft, y: e.clientY - bar.offsetTop }
    try {
      bar.setPointerCapture(e.pointerId)
    } catch {
      /* it still moves while the pointer stays over it */
    }
    e.preventDefault()
  })
  bar.addEventListener('pointermove', (e) => {
    if (from) place(e.clientX - from.x, e.clientY - from.y)
  })
  const drop = () => {
    if (!from) return
    from = null
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ x: bar.offsetLeft / (host.clientWidth || 1), y: bar.offsetTop / (host.clientHeight || 1) }),
      )
    } catch {
      /* not kept */
    }
  }
  bar.addEventListener('pointerup', drop)
  bar.addEventListener('pointercancel', drop)
  const seen = new ResizeObserver(home)
  seen.observe(host)
  seen.observe(bar)
  home()
  return {
    el: bar,
    set(v) {
      if ('off' in v) put(v.off)
    },
    tool: (act) => tools.get(act),
    says: (text) => {
      says.textContent = text
    },
    dispose() {
      seen.disconnect()
      bar.remove()
    },
  }
}
