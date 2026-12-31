// A panel in a frame of its own: view.html, on its own page or in a cell of a grid, where the cell hands the frame what the
// panel is given (lib/gridview.js). This is the one place that knows it is a frame.
import { store } from './store.js'
import { dataFor } from './api.js'
import { given, withQuery } from './address.js'
import { onPage } from './onpage.js'

const frame = (() => { try { return window.frameElement ?? null } catch { return null } })() // a frame from elsewhere: no reaching out
const all = given(), form = 'widget' in all ? 'widget' : 'embed' in all ? 'embed' : 'page'

/** what may pass the panel's edge is drawn in the page that holds the frame, over every cell, with the view's styles beside it (in a shadow root, so they touch nothing there) */
function layer(panel) {
  if (form !== 'widget' || !frame?.ownerDocument?.body) return { el: panel.el, at: (e) => ({ x: e.clientX, y: e.clientY }), size: () => ({ w: innerWidth, h: innerHeight }) }
  const doc = frame.ownerDocument, host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' }), css = doc.createElement('style'), el = doc.createElement('div')
  host.className = 'tip-layer'; host.style.cssText = 'position:fixed;inset:0;z-index:900;pointer-events:none'
  el.className = panel.el.className; root.append(css, el); doc.body.append(host)
  panel.cleanup(() => host.remove())
  let seen = -1
  const styles = () => { // taken again when the view has added to them
    const n = [...document.styleSheets].reduce((k, s) => k + s.cssRules.length, 0)
    if (n === seen) return
    seen = n
    css.textContent = [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n').replaceAll(':root', ':host') + '\n.panel { position: fixed; background: none; pointer-events: none; }'
  }
  return { el, at: (e) => { styles(); const r = frame.getBoundingClientRect(); return { x: r.left + e.clientX, y: r.top + e.clientY } }, size: () => ({ w: doc.defaultView.innerWidth, h: doc.defaultView.innerHeight }) }
}

export const values = Object.fromEntries(Object.entries(all).filter(([k]) => !['m', 'embed', 'widget', 'sample'].includes(k)))
export const frameHost = (app) => ({
  named: (view) => { document.title = `${view.n} ${view.title} — Builder viz` },
  form, id: frame?.panel ?? null, title: frame?.panelTitle ?? null, preview: !!frame?.preview, pin: frame?.pin ?? null,
  session: store, data: (panel) => dataFor(panel, { pin: frame?.pin ?? null }),
  element(name) { const el = document.createElement('div'); el.className = `panel ${name}${form === 'widget' ? ' widget' : ''}`; app.append(el); return el },
  keys: window, bar: (form === 'widget' && frame?.titlebar) || null, live: !frame?.noLive, memory: frame?.memory ?? null, waiting: frame?.waiting ?? null,
  settings: frame?.settings ?? null, layer,
  page: onPage(frame?.ownerDocument?.body ? frame : null), linked: store.shared && frame ? new URLSearchParams(parent.location.search).getAll('run') : [], actions: (list) => frame?.host?.actions?.(list),
  /** a choice made on a page of its own is kept in its address */
  choose(key, value) { const q = new URLSearchParams(location.search); if (value == null) q.delete(key); else q.set(key, value); history.replaceState(null, '', withQuery(q)) },
})
