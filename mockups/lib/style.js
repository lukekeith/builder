// The styles of a view: scenes/<id>/view.css, held to the panels that show it by their class.

/** the class of a view's element, by its id */
export const classOf = (id) => `v-${id}`

/** they are on the page, once however many panels show the view; again: they were saved, and are read anew (lib/hot.js) */
export function sheetOf(id, again = '', doc = document) {
  const there = (doc.builderSheets ??= new Map()), old = there.get(id)
  if (old && !again) return old.ready
  const el = doc.createElement('link')
  el.rel = 'stylesheet'
  el.href = new URL(`../scenes/${id}/view.css${again}`, import.meta.url)
  // one that is not to be had is said in the console, and the view is drawn without it
  const ready = new Promise((resolve) => { el.onload = el.onerror = () => { old?.el.remove(); resolve() } })
  there.set(id, { el, ready })
  doc.head.append(el)
  return ready
}
