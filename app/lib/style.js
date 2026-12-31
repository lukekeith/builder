// The styles of a view: views/<name>/view.css, held to the panels that show it by their class. A view that puts
// something of its own over the page (an editor) has the looks of that in another file, by its name: view.sheets.

/** the class of a view's element, by its name */
export const classOf = (name) => `v-${name}`

/**
 * they are on the page, once however many panels show the view; again: they were saved, and are read anew (lib/hot.js)
 */
export function sheetOf(name, again = '', file = 'view', doc = document) {
  const key = `${name}/${file}`
  const there = (doc.builderSheets ??= new Map()),
    old = there.get(key)
  if (old && !again) return old.ready
  const el = doc.createElement('link')
  el.rel = 'stylesheet'
  el.href = new URL(`../views/${key}.css${again}`, import.meta.url).href
  // one that is not to be had is said in the console, and the view is drawn without it
  const ready = new Promise((/** @type {(v?: any) => void} */ resolve) => {
    el.onload = el.onerror = () => {
      old?.el.remove()
      resolve()
    }
  })
  there.set(key, { el, ready })
  doc.head.append(el)
  return ready
}
