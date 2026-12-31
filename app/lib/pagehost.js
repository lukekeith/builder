// A view on a page of its own (view.html): what the page gives it. Everywhere else one sits in a seat (lib/seat.js).
import { address, domain, session } from './here.js'
import { dataFor } from './api.js'
import { inside } from './cell.js'
import { onPage } from './onpage.js'

const all = address.given(),
  form = 'widget' in all ? 'widget' : 'embed' in all ? 'embed' : 'page'

/** the view's settings, from the address */
export const values = Object.fromEntries(
  Object.entries(all).filter(([k]) => !['m', 'embed', 'widget', 'sample'].includes(k)),
)
export const pageHost = (app) => ({
  named: (view) => {
    document.title = `${view.n} ${view.title} — Builder viz`
  },
  form,
  id: null,
  title: null,
  preview: false,
  pin: null,
  session,
  data: (panel) => dataFor(panel, { domain, session }),
  element(name) {
    const el = document.createElement('div')
    el.className = `panel ${name}${form === 'widget' ? ' widget' : ''}`
    app.append(el)
    return el
  },
  keys: window,
  bar: null,
  live: true,
  memory: null,
  waiting: null,
  settings: null,
  layer: inside,
  page: onPage(),
  linked: [],
  /** a choice made on a page of its own is kept in its address */
  choose: (key, value) => address.put(key, value),
})
