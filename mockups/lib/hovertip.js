// A tooltip that goes with the pointer, one for a whole view: it waits before it shows, comes in and goes out with a
// short transition, and — once it is showing — stays as the pointer travels from one thing to the next, only its
// words changing.
//
//   const tip = hoverTip({ delay = 500 })
//   tip.over(html, e)   the pointer is on something that has this to say (e: the pointer event; or { clientX, clientY })
//   tip.move(e)         the pointer moved
//   tip.out()           the pointer is on nothing that has anything to say
//   tip.off()           away now, with no transition out to wait for (the view is doing something else)
//
// It is put on the page the panel is on — the body of the top document — not inside the view's own frame, so it is
// never cut off by the edge of a small panel and is above everything on the page.
const CSS = `
#hover-tip { position: fixed; z-index: 9500; left: 0; top: 0; box-sizing: border-box; max-width: 300px; padding: 6px 9px; border: 1px solid #454d5c; border-radius: 5px; background: #11151c; color: #e8ecf2; font: 12px/16px system-ui, sans-serif; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .14s ease, visibility 0s .14s; will-change: transform; }
#hover-tip.on { opacity: 1; visibility: visible; transition: opacity .14s ease; }
#hover-tip span { display: block; color: #8d97a8; }
/* a point of a chart: when it is, then a row for each thing known of it — a name and its figure */
#hover-tip .kc-tip { min-width: 190px; } #hover-tip .kc-tip b { display: block; margin-bottom: 4px; font-weight: 600; }
#hover-tip .kc-tip p { display: flex; justify-content: space-between; align-items: baseline; gap: 18px; margin: 2px 0 0; }
#hover-tip .kc-tip p span { display: inline-flex; align-items: center; gap: 6px; } #hover-tip .kc-tip p em { font-style: normal; color: #e8ecf2; font-variant-numeric: tabular-nums; white-space: nowrap; }
#hover-tip .kc-tip p i { flex: none; width: 7px; height: 7px; border-radius: 50%; } #hover-tip .kc-tip p i.dot { box-sizing: border-box; border: 1px solid rgba(255, 255, 255, .8); }
@media (prefers-reduced-motion: reduce) { #hover-tip, #hover-tip.on { transition: none; } }
`
const GAP = 14 // from the pointer to the tooltip's corner
export function hoverTip({ delay = 500 } = {}) {
  const frame = (() => { try { return window.frameElement } catch { return null } })()
  const doc = frame?.ownerDocument ?? document, win = doc.defaultView
  if (!doc.getElementById('hover-tip-css')) doc.head.insertAdjacentHTML('beforeend', `<style id="hover-tip-css">${CSS}</style>`)
  let el = doc.getElementById('hover-tip') // the one tooltip of the page, whichever view is speaking
  if (!el) { el = doc.createElement('div'); el.id = 'hover-tip'; el.setAttribute('role', 'tooltip'); doc.body.append(el) }
  let wait = 0, leave = 0, on = false, html = '', at = { x: 0, y: 0 }
  const place = () => {
    const f = frame?.getBoundingClientRect() ?? { left: 0, top: 0 }, x = f.left + at.x, y = f.top + at.y, w = el.offsetWidth, h = el.offsetHeight
    const left = x + GAP + w <= win.innerWidth - 4 ? x + GAP : Math.max(4, x - GAP - w), top = y + GAP + 4 + h <= win.innerHeight - 4 ? y + GAP + 4 : Math.max(4, y - GAP - h)
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  }
  const show = () => { wait = 0; on = true; el.innerHTML = html; place(); el.classList.add('on') }
  const spot = (e) => { if (e) at = { x: e.clientX, y: e.clientY } }
  return {
    over(to, e) {
      spot(e); win.clearTimeout(leave); leave = 0
      if (on) { if (to !== html) { html = to; el.innerHTML = html } place(); return }
      html = to
      if (!wait) wait = win.setTimeout(show, delay) // the wait is for the pointer coming to rest on the view, not on each thing in it
    },
    move(e) { spot(e); if (on) place() },
    out() {
      win.clearTimeout(wait); wait = 0
      if (on && !leave) leave = win.setTimeout(() => { leave = 0; on = false; el.classList.remove('on') }, 90) // a moment's grace: the line between two things is not leaving
    },
    off() { win.clearTimeout(wait); win.clearTimeout(leave); wait = leave = 0; on = false; el.classList.remove('on') },
  }
}
