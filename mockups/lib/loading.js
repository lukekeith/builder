// A panel says it is loading while what it shows comes from somewhere else than what was asked for — and only then.
//
// The panel draws it (lib/gridview.js) and hands it to the view on its frame: frameElement.waiting is { start(), done() } (an iframe has a `loading` of its own).
// A view that is loaded again for other data says start() before it goes; view.html says done() once the view has
// drawn. Nothing is said for new records of the same data, for the clock moving, or by a view that does not depend on
// what was chosen.
//
// What shows meanwhile is the same for every panel: a dark overlay and a white ring in its middle.

const frame = (() => { try { return window.frameElement?.waiting ?? null } catch { return null } })() // a frame from elsewhere: no reaching out
export const loading = { start: () => frame?.start(), done: () => frame?.done() }

/** once what was just changed is on the screen: the frame after the next one (or soon, in a page out of sight) */
export const painted = () => new Promise((resolve) => { const t = setTimeout(resolve, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); resolve() })) })
