// A layer over everything, for what must not be cut off by the view that opens it: a modal, a menu.
//
// On a page of its own a view draws over itself. In a grid cell the view is a frame, and a frame cuts off whatever
// reaches its edge — a 320px panel could never open a 520px modal. So there the layer is put in the page that holds
// the grid, over every cell (as the hover tips are: lib/flat.js). Its styles go with it, in a shadow root, so they
// touch nothing else on that page and nothing there touches them.
//
//   const layer = floatLayer(css)     css: the styles of what will be drawn in it
//   layer.root                        where to put it (a shadow root)
//   layer.rect(el)                    where an element of the view is, in the layer's own coordinates
//   layer.size()                      { w, h } of the window the layer covers
//   layer.show(on)                    the layer takes the pointer while shown, and lets it through when not
export function floatLayer(css) {
  let frame = null
  try { frame = window.frameElement?.ownerDocument?.body ? window.frameElement : null } catch { /* a frame from elsewhere: no reaching out */ }
  const doc = frame ? frame.ownerDocument : document, win = doc.defaultView, host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' })
  host.className = 'float-layer'
  host.style.cssText = 'position:fixed;inset:0;z-index:950;pointer-events:none;display:none;font:12px/1.3 ui-sans-serif,-apple-system,"SF Pro Text","Inter",system-ui,sans-serif;color:#e8ecf2'
  root.innerHTML = `<style>${css}</style>`
  doc.body.append(host)
  addEventListener('pagehide', () => host.remove())
  return {
    root, host, doc,
    rect(el) { const r = el.getBoundingClientRect(), f = frame ? frame.getBoundingClientRect() : { left: 0, top: 0 }; return { left: f.left + r.left, top: f.top + r.top, right: f.left + r.right, bottom: f.top + r.bottom, width: r.width, height: r.height } },
    size: () => ({ w: win.innerWidth, h: win.innerHeight }),
    show(on) { host.style.display = on ? 'block' : 'none'; host.style.pointerEvents = on ? 'auto' : 'none' },
  }
}
