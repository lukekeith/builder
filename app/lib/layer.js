// A layer over everything, for what must not be cut off by the view that opens it: a modal, a menu.
//
// On a page of its own a view draws over itself. In a grid cell it is cut off at the cell's edge — a 320px
// panel could never open a 520px modal. So the layer is put on the page the panel is on, over every cell
// (lib/onpage.js),
// and goes with the panel. Its styles go with it, in a shadow root, so they
// touch nothing else on that page and nothing there touches them.
//
//   const layer = floatLayer(panel, css, ['dialog']) css: the styles of what will be drawn in it, after those of the
//   components it uses, by name
//   layer.root                        where to put it (a shadow root)
//   layer.rect(el)                    where an element of the view is, in the layer's own coordinates
//   layer.size()                      { w, h } of the window the layer covers
//   layer.show(on)                    the layer takes the pointer while shown, and lets it through when not
/**
 * the styles of components, as text, from the stylesheets the page has linked: a page's own do not reach into a shadow
 * root
 */
import { INK } from './palette.js'

export const stylesOf = (doc, names) =>
  [...doc.styleSheets]
    .filter((s) => names.some((n) => s.href?.includes(`/${n}.css`)))
    .map((s) => [...s.cssRules].map((r) => r.cssText).join('\n'))
    .join('\n')

export function floatLayer({ page: { doc, rect, size }, cleanup }, css, uses = []) {
  const host = doc.createElement('div'),
    root = host.attachShadow({ mode: 'open' })
  host.className = 'float-layer'
  host.style.cssText = `position:fixed;inset:0;z-index:950;pointer-events:none;display:none;font:12px/1.3 ui-sans-serif,-apple-system,"SF Pro Text","Inter",system-ui,sans-serif;color:${INK.text}`
  root.innerHTML = `<style>${stylesOf(doc, uses)}${css}</style>`
  doc.body.append(host)
  cleanup(() => host.remove())
  return {
    root,
    host,
    doc,
    rect,
    size,
    show(on) {
      host.style.display = on ? 'block' : 'none'
      host.style.pointerEvents = on ? 'auto' : 'none'
    },
  }
}
