// A layer over everything, for what must not be cut off by the view that opens it: a modal, a menu.
//
// On a page of its own a view draws over itself. In a grid cell it is cut off at the cell's edge — a 320px
// panel could never open a 520px modal. So the layer is put on the page the panel is on, over every cell (lib/onpage.js),
// and goes with the panel. Its styles go with it, in a shadow root, so they
// touch nothing else on that page and nothing there touches them.
//
//   const layer = floatLayer(panel, css)     css: the styles of what will be drawn in it
//   layer.root                        where to put it (a shadow root)
//   layer.rect(el)                    where an element of the view is, in the layer's own coordinates
//   layer.size()                      { w, h } of the window the layer covers
//   layer.show(on)                    the layer takes the pointer while shown, and lets it through when not
export function floatLayer({ page: { doc, rect, size }, cleanup }, css) {
  const host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' })
  host.className = 'float-layer'
  host.style.cssText = 'position:fixed;inset:0;z-index:950;pointer-events:none;display:none;font:12px/1.3 ui-sans-serif,-apple-system,"SF Pro Text","Inter",system-ui,sans-serif;color:#e8ecf2'
  root.innerHTML = `<style>${css}</style>`
  doc.body.append(host)
  cleanup(() => host.remove())
  return {
    root, host, doc, rect, size,
    show(on) { host.style.display = on ? 'block' : 'none'; host.style.pointerEvents = on ? 'auto' : 'none' },
  }
}
