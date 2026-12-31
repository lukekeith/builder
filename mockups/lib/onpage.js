// The page a panel is on, for what must not be cut off at the panel's edge: a menu, an editor, a tooltip, a modal. Such a
// thing is put in `doc`, over every panel, and placed by where things are on that page. A panel in a frame of its own is a
// page inside that one, and `at()` is what its places are off by; anywhere else it is the same page, and off by nothing.
//
//   doc · win        that page
//   at()             { left, top } of the panel's own page on it
//   rect(el)         where an element of the panel is on it
//   size()           { w, h } of it
//                    (snapped() → { left, top }: how far the panel was moved to sit on whole pixels, which a place on the page does not have in it)
//   cell             what holds the panel there, or null: there is nothing round it
export function onPage({ frame = null, cell = frame?.parentElement ?? null, snapped = null } = {}) {
  const doc = frame?.ownerDocument ?? document, win = doc.defaultView
  const at = () => frame?.getBoundingClientRect() ?? { left: 0, top: 0 }
  return {
    doc, win, at, cell,
    rect(el) { const r = el.getBoundingClientRect(), f = el.ownerDocument !== doc ? at() : snapped?.() ?? { left: 0, top: 0 }; return { left: f.left + r.left, top: f.top + r.top, right: f.left + r.right, bottom: f.top + r.bottom, width: r.width, height: r.height } },
    size: () => ({ w: win.innerWidth, h: win.innerHeight }),
  }
}
