// The page a panel is on, for what must not be cut off at the panel's edge: a menu, an editor, a tooltip, a modal. Such
// a thing is put in `doc`, over every panel, and placed by where things are on that page.
//
//   doc · win        that page
//   rect(el)         where an element of the panel is on it
//   size()           { w, h } of it
//   keptAt           { x, y }: where what a panel opens over it was last dragged to, or null
//   cell             what holds the panel there, or null: there is nothing round it
//   (snapped() → { left, top }: how far the panel was moved to sit on whole pixels, which a place on the page does not
//   have in it)
export function onPage({ cell = null, snapped = null } = {}) {
  return {
    doc: document,
    win: document.defaultView,
    cell,
    keptAt: null,
    rect(el) {
      const r = el.getBoundingClientRect(),
        f = snapped?.() ?? { left: 0, top: 0 }
      return {
        left: f.left + r.left,
        top: f.top + r.top,
        right: f.left + r.right,
        bottom: f.top + r.bottom,
        width: r.width,
        height: r.height,
      }
    },
    size: () => ({ w: innerWidth, h: innerHeight }),
  }
}
