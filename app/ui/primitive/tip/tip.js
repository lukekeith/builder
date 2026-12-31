// A tooltip that goes with the pointer, one for a whole view: it waits before it shows, comes in and goes out with a
// short transition, and — once it is showing — stays as the pointer travels from one thing to the next, only its
// words changing.
//
//   const tip = hoverTip(panel, { delay = 500 })
//   tip.over(html, e) the pointer is on something that has this to say (e: the pointer event; or { clientX, clientY })
//   tip.move(e)         the pointer moved
//   tip.out()           the pointer is on nothing that has anything to say
//   tip.off()           away now, with no transition out to wait for (the view is doing something else)
//
// It is put on the page the panel is on — its body — not inside the panel, so it is
// never cut off by the edge of a small panel and is above everything on the page.
const GAP = 14 // from the pointer to the tooltip's corner
export function hoverTip({ page: { doc, win }, cleanup }, { delay = 500 } = {}) {
  let el = doc.querySelector('body > .tip-hover') // the one tooltip of the page, whichever view is speaking
  if (!el) {
    el = doc.createElement('div')
    el.className = 'tip-hover'
    el.setAttribute('role', 'tooltip')
    doc.body.append(el)
  }
  let wait = 0,
    leave = 0,
    on = false,
    html = '',
    at = { x: 0, y: 0 }
  const place = () => {
    const { x, y } = at,
      w = el.offsetWidth,
      h = el.offsetHeight
    const left = x + GAP + w <= win.innerWidth - 4 ? x + GAP : Math.max(4, x - GAP - w),
      top = y + GAP + 4 + h <= win.innerHeight - 4 ? y + GAP + 4 : Math.max(4, y - GAP - h)
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  }
  const show = () => {
    wait = 0
    on = true
    el.innerHTML = html
    place()
    el.classList.add('on')
  }
  const spot = (e) => {
    if (e) at = { x: e.clientX, y: e.clientY }
  }
  const api = {
    over(to, e) {
      spot(e)
      win.clearTimeout(leave)
      leave = 0
      if (on) {
        if (to !== html) {
          html = to
          el.innerHTML = html
        }
        place()
        return
      }
      html = to
      // the wait is for the pointer coming to rest on the view, not on each thing in it
      if (!wait) wait = win.setTimeout(show, delay)
    },
    move(e) {
      spot(e)
      if (on) place()
    },
    out() {
      win.clearTimeout(wait)
      wait = 0
      if (on && !leave)
        leave = win.setTimeout(() => {
          leave = 0
          on = false
          el.classList.remove('on')
        }, 90) // a moment's grace: the line between two things is not leaving
    },
    off() {
      win.clearTimeout(wait)
      win.clearTimeout(leave)
      wait = leave = 0
      on = false
      el.classList.remove('on')
    },
  }
  cleanup(api.off)
  return api
}

/**
 * an "i" that says something while it is pointed at or has the focus: tipNote(into, { text }) → { el, set({ text }),
 * dispose() }
 */
export function tipNote(into, { text = '' } = {}) {
  const el = document.createElement('span')
  let tip = null
  el.className = 'tip-i'
  el.tabIndex = 0
  el.setAttribute('role', 'note')
  el.setAttribute('aria-label', text)
  el.innerHTML =
    '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="6" r="5"/><path d="M6 5.600v2.800M6 3.500v.1"/></svg>'
  const off = () => {
      tip?.remove()
      tip = null
    },
    on = () => {
      if (tip) return
      tip = document.createElement('div')
      tip.className = 'tip-note'
      tip.textContent = text
      document.body.append(tip)
      const r = el.getBoundingClientRect(),
        x = r.left + r.width / 2 - tip.offsetWidth / 2,
        y = r.top - tip.offsetHeight - 6
      tip.style.left = `${Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, x))}px`
      tip.style.top = `${y < 6 ? r.bottom + 6 : y}px`
      const gone = () => {
        if (!tip) return
        if (el.isConnected) requestAnimationFrame(gone)
        else off()
      }
      gone() // what it is in was drawn again under it
    }
  el.addEventListener('pointerenter', on)
  el.addEventListener('focus', on)
  el.addEventListener('pointerleave', off)
  el.addEventListener('blur', off)
  el.addEventListener('click', (e) => e.preventDefault()) // not a press on the field it is in
  into?.append(el)
  return {
    el,
    set: (/** @type {{ text?: string }} */ p = {}) => {
      if ('text' in p) {
        text = p.text
        el.setAttribute('aria-label', text)
        if (tip) tip.textContent = text
      }
    },
    dispose() {
      off()
      el.remove()
    },
  }
}
